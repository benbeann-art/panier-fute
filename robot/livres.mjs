// Panier futé - the flyers themselves, page by page (for the flyer viewer in the app).
// For each store's weekly flyer: its cover, its pages and where each item sits on the page (with the item's picture).
// Saved in <out>/data/flyers/<region>/<thursday>-livres.json (only the current week is kept).
// Standalone: node robot/livres.mjs --out=../d [--region=mtl]
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const Flipp = require(path.join(ROOT, "flipp.js"));
const BASE = "https://backflipp.wishabi.com/flipp";
const BOOKIMG = "https://f.wishabi.net/page_items/";
const HEAD = { accept: "application/json", "user-agent": "Mozilla/5.0 (PanierFute robot)" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const day = (s) => String(s || "").slice(0, 10);
const r1 = (v) => Math.round(Number(v) * 10) / 10;

const DET = new Map(); // flyer item id -> its own page (read once)
async function itemPage(id) {
  if (DET.has(id)) return DET.get(id);
  const j = await getJson(`${BASE}/items/${id}?locale=fr-ca`);
  const d = j && (j.item || j);
  DET.set(id, d || null);
  return d || null;
}
async function getJson(url) {
  for (let k = 0; k < 3; k++) {
    try { const r = await fetch(url, { headers: HEAD }); if (r.ok) return await r.json(); } catch (e) {}
    await sleep(2000 * (k + 1));
  }
  return null;
}

// raw = this week's robot items (their fid tells which flyers are the grocery ones)
export async function flyerBooks(postal, debut, raw) {
  const friday = new Date(new Date(debut + "T12:00:00Z").getTime() + 864e5).toISOString().slice(0, 10);
  const list = await getJson(`${BASE}/data?locale=fr-ca&postal_code=${encodeURIComponent(postal)}`);
  const fids = new Set((raw || []).map((r) => Number(r.fid)).filter(Boolean));
  const cands = ((list && list.flyers) || []).filter((f) => Flipp.storeOf(f.merchant) && day(f.valid_from) <= friday && day(f.valid_to) >= friday);
  const books = [];
  for (const f of cands) {
    const j = await getJson(`${BASE}/flyers/${f.id}?locale=fr-ca`);
    await sleep(1500 + Math.random() * 2500);
    if (!j || !Array.isArray(j.items) || !Array.isArray(j.pages) || !j.pages.length) continue;
    const hits = j.items.filter((it) => fids.has(Number(it.id))).length;
    // a grocery flyer: some of our recipe items are in it (or it is a store's food flyer we could not match yet)
    if (!hits && !(f.categories || []).includes("Groceries")) continue;
    const pages = j.pages.slice().sort((a, b) => a.page - b.page).map((p) => [r1(p.left), r1(p.right), r1(-p.bottom)]);
    const items = j.items.filter((it) => it.cutout_image_url && it.right > it.left).map((it) => {
      const m = String(it.cutout_image_url).match(/page_items\/(\d+\/\d+)\//);
      return [Number(it.id), r1(it.left), r1(-it.top), r1(it.right), r1(-it.bottom), m ? m[1] : String(it.cutout_image_url), String(it.name || "").slice(0, 80), it.price ? String(it.price) : "", Math.round(Number(it.discount) || 0)];
    });
    books.push({ mag: Flipp.storeOf(f.merchant), id: f.id, nom: f.name || "", du: day(f.valid_from), au: day(f.valid_to), cover: f.thumbnail_url || "", w: f.width, h: f.height, hits, pages, items });
    console.log(`livre ${f.merchant} ${f.id}: ${pages.length} pages, ${items.length} articles, ${hits} de nos articles`);
  }
  // biggest match first; a store's food flyer before its other flyers
  books.sort((a, b) => Flipp.STORES.indexOf(a.mag) - Flipp.STORES.indexOf(b.mag) || b.hits - a.hits);
  return books;
}

// A flyer item is one of our products when its name STARTS one of the offers with the product word
// ("Pâtes Primo", "… ou mozzarellissima Saputo"), as a whole word: "tire-lait", "Fritz Kaiser" or "tamarillo" are not
export function bookMatch(id, name) {
  const fr = String(name || "").split("|")[0];
  if (!Flipp.matches(id, fr)) return false;
  const alts = Flipp.TERMS[id][1][0].split("|").map((w) => w.replace(/^=/, ""));
  for (const seg of fr.split(/\bou\b|,|\bet\b|\//i)) {
    const tk = Flipp.norm(seg).split(" ").filter(Boolean).slice(0, 3), s = " " + tk.join(" ") + " ";
    for (const w of alts) {
      if (w.includes(" ")) { if (s.includes(" " + w + " ") || s.includes(" " + w + "s ")) return true; continue; }
      if (tk.some((t) => t === w || t === w + "s" || t === w + "x" || (w.length >= 6 && t.startsWith(w)))) return true;
    }
  }
  return false;
}

// The weekly search by product name misses some flyer items ("Pâtes Primo 1,48 $" is not found by "pâtes alimentaires"):
// every item of the flyers is checked, and the missing ones of our products are read from their own page (price, "/lb", size)
export async function addFromBooks(raw, books) {
  const have = new Set(raw.map((r) => r.ing + "|" + r.fid)), ids = Object.keys(Flipp.TERMS), added = [];
  let shown = false;
  for (const b of books) for (const it of b.items) {
    const want = ids.filter((id) => !have.has(id + "|" + it[0]) && bookMatch(id, it[6]));
    if (!want.length) continue;
    const d = await itemPage(it[0]);
    await sleep(800 + Math.random() * 1200);
    if (!d) continue;
    if (!shown) { shown = true; console.log("item page fields: " + Object.keys(d).join(",")); }
    const cat = String(d._L1 || d.category || "");
    if (cat && !/food|beverage|aliment|boisson|epicerie|épicerie|grocery/i.test(cat)) continue; // not food (a breast pump, a bread oven)
    const prix = Number(d.current_price) || Number(it[7]) || 0;
    if (!(prix > 0)) continue;
    const name = String(d.name || it[6]).slice(0, 140);
    for (const id of want) {
      if (!bookMatch(id, name)) continue;
      const x = { ing: id, mag: b.mag, fid: it[0], name, pre: d.pre_price_text || "", prix, post: d.post_price_text || "", orig: Number(d.original_price) || 0,
        story: String(d.sale_story || "").slice(0, 60), img: d.clean_image_url || d.cutout_image_url || (BOOKIMG + it[5] + "/extra_large.jpg"), du: day(d.valid_from) || b.du, au: day(d.valid_to) || b.au, livre: 1 };
      const desc = String(d.description || "") + " " + String(d.post_price_text || "");
      if (desc.trim() && !/\d\s*(lb|kg|g|ml|l|un\.?)\b/i.test(name)) { Flipp.applyDetail(x, desc); x.det = 1; }
      raw.push(x); added.push(x); have.add(id + "|" + it[0]);
    }
  }
  console.log(`livres: ${added.length} articles de plus trouvés dans les circulaires (${added.slice(0, 40).map((x) => x.mag + " " + x.name.slice(0, 30)).join(" ; ")})`);
  return added;
}

// The rebate written in the flyer ("prix rég. 3,99 $"): Flipp gives it as a % for some items; for the others it is in the
// item's own page ("Rég. 19,99 $ à 20,99 $", or its regular price). Only real numbers of the flyer, never a guess.
export function regPct(price, d) {
  if (!d || !(price > 0)) return 0;
  const po = Number(String(d.percent_off || "").replace(/[^\d.]/g, "")) || 0;
  if (po >= 3 && po <= 80) return Math.round(po);
  let reg = Number(d.original_price) || Number(String(d.original_price_range || "").replace(",", ".").match(/\d+(?:\.\d+)?/)?.[0]) || 0;
  const off = Number(String(d.dollars_off || "").replace(",", ".").replace(/[^\d.]/g, "")) || 0;
  if (!reg && off > 0 && off < price * 4) reg = price + off;
  if (!reg) {
    const t = String(d.description || "") + " " + String(d.post_price_text || "") + " " + String(d.sale_story || "");
    const m = t.match(/r[ée]g(?:ulier|\.)?\s*:?\s*(\d+[.,]\d{2})/i);
    if (m) reg = Number(m[1].replace(",", "."));
  }
  const pct = reg > price ? Math.round((1 - price / reg) * 100) : 0;
  return pct >= 3 && pct <= 80 ? pct : 0;
}
export async function addDiscounts(books, opts = {}) {
  const todo = [];
  // items without a rebate, or without a size in their name (the size is in their page: "340 g")
  for (const b of books) for (const it of b.items) if (Number(it[7]) > 0 && (!it[8] || !cmpSize(it[6]))) todo.push(it);
  const max = opts.max || 4000, list = todo.slice(0, max);
  let i = 0, found = 0;
  const worker = async () => { while (i < list.length) { const it = list[i++]; const d = await itemPage(it[0]); if (!it[8]) { const p = regPct(Number(it[7]), d); if (p) { it[8] = p; found++; } }
    if (d && !cmpSize(it[6])) { const z = String(d.description || "").match(/(\d+\s*[x×]\s*)?\d+(?:[.,]\d+)?\s*(?:[-–\/]\s*\d+(?:[.,]\d+)?\s*)?(kg|g|ml|l)\b/i); if (z) it[9] = z[0].slice(0, 24); } await sleep(250 + Math.random() * 400); } };
  await Promise.all([worker(), worker()]);
  console.log(`livres: prix régulier trouvé pour ${found} articles de plus (${list.length} pages lues)`);
}

// ---------- Maxi and Provigo: the regular price of a flyer item, from the store's own website ----------
// The item's name is searched on maxi.ca / provigo.ca. A product of the site is the flyer item when
//  - it has the flyer price now and the site shows its regular price ("was 2,49 $"), or
//  - its brand and size are those of the flyer item (then its price on the site is its regular price).
// Nothing found or not sure = no rebate (never a guess).
const SITES = { Maxi: "https://www.maxi.ca/fr/search?search-bar=", Provigo: "https://www.provigo.ca/fr/search?search-bar=" };
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const NUMS = (v) => Number(String(v || "").replace(/[^\d,.]/g, "").replace(",", ".")) || 0;
function tilesOf(html) {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return [];
  const out = [], seen = new Set();
  try {
    (function walk(o) {
      if (Array.isArray(o)) { for (const v of o) walk(v); return; }
      if (!o || typeof o !== "object") return;
      if (o.title && o.pricing && typeof o.pricing === "object" && !seen.has(o.articleNumber)) { seen.add(o.articleNumber); out.push(o); }
      for (const v of Object.values(o)) walk(v);
    })(JSON.parse(m[1]));
  } catch {}
  return out;
}
const STOPQ = /\b(certaines?|vari[ée]t[ée]s?|produit|du|de|des|cat[ée]gorie|canada|no|format|surgel[ée]e?s?|ou)\b/gi;
export function siteQuery(name) {
  const fr = String(name).split("|")[0].split(/\bou\b|,/i)[0];
  return fr.replace(/\d+(?:[.,]\d+)?\s*(?:[-–\/]\s*\d+(?:[.,]\d+)?\s*)?(kg|g|ml|l|lb|un\.?)\b/gi, " ").replace(/[®™*]/g, " ").replace(STOPQ, " ").replace(/\s+/g, " ").trim().slice(0, 60);
}
const words = (t) => new Set(Flipp.norm(t).split(" ").filter((w) => w.length > 2 && !/\d/.test(w)));
export async function siteRebates(books, { max = 600 } = {}) {
  let asked = 0, found = 0;
  for (const b of books) {
    const base = SITES[b.mag];
    if (!base) continue;
    let fails = 0;
    for (const it of b.items) {
      if (asked >= max * 2 || fails >= 8) break;
      const price = Number(it[7]);
      if (it[8] || !(price > 0)) continue;
      const q = siteQuery(it[6]);
      if (!q || q.length < 3) continue;
      asked++;
      let tiles = [];
      try {
        const r = await fetch(base + encodeURIComponent(q), { headers: { "user-agent": UA, "accept-language": "fr-CA,fr;q=0.9" } });
        if (!r.ok) { fails++; continue; }
        fails = 0;
        tiles = tilesOf(await r.text()).filter((t) => !t.isSponsored);
      } catch { fails++; continue; }
      await sleep(1100 + Math.random() * 700);
      const want = words(q), z = cmpSize(it[6]) || (it[9] ? cmpSize(it[9]) : null);
      let reg = 0;
      for (const t of tiles) {
        const tw = words(`${t.brand || ""} ${t.title}`), common = [...want].filter((w) => tw.has(w)).length;
        if (common < Math.min(2, want.size)) continue;
        const now = NUMS(t.pricing.price), was = NUMS(t.pricing.wasPrice);
        if (now && Math.abs(now - price) <= 0.011 && was > now) { reg = was; break; } // on special on the site too, at the flyer price
        // same brand and same size: the site's price (or its "was" price) is the everyday price
        const ts = cmpSize(String(t.packageSizing || "").split(",")[0]);
        const sameSize = z && ts && z.f === ts.f && Math.abs(z.q - ts.q) / z.q < 0.02;
        if (sameSize && want.size >= 2 && common >= Math.min(3, want.size) && (was || now) > price) { reg = was || now; break; }
      }
      const pct = reg > price ? Math.round((1 - price / reg) * 100) : 0;
      if (pct >= 3 && pct <= 80) { it[8] = pct; found++; }
    }
  }
  console.log(`sites Maxi/Provigo: prix régulier trouvé pour ${found} articles (${asked} recherches)`);
  return found;
}

// ---------- price history of every flyer product (also those not in my recipes), one year ----------
// Same rules as the app (index.html cmpKey / cmpSize): the first 2 words of the name, the size written in it.
const CMP_STOP = new Set(["de", "du", "des", "d", "la", "le", "les", "l", "ou", "et", "en", "a", "au", "aux", "avec", "certaines", "certains", "varietes", "variete", "format", "produit", "sac", "paquet", "pqt", "boite", "un", "une", "ch", "frais", "fraiche", "fraiches", "surgele", "surgeles", "surgelee", "surgelees", "assortis", "assorties", "the"]);
export function cmpKey(name) {
  const w = Flipp.norm(String(name || "").split("|")[0]).split(" ").filter((t) => t && !/\d/.test(t) && !CMP_STOP.has(t) && !/^(g|kg|ml|l|lb|x|mm)$/.test(t));
  return w.length >= 2 ? w.slice(0, 2).map((t) => (t.length > 3 ? t.replace(/(s|x)$/, "") : t)).join(" ") : "";
}
export function cmpSize(name) {
  const t = String(name || "").split("|")[0].toLowerCase().replace(/,/g, ".");
  const mx = t.match(/(\d+)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(kg|g|ml|l)\b/);
  const m = mx || t.match(/(\d+(?:\.\d+)?)\s*(?:[-–\/]\s*\d+(?:\.\d+)?\s*)?(kg|g|ml|l)\b/);
  if (!m) return null;
  const q = mx ? Number(mx[1]) * Number(mx[2]) : Number(m[1]), u = mx ? mx[3] : m[2];
  return { q: q * (u === "kg" || u === "l" ? 1000 : 1), f: u === "ml" || u === "l" ? "ml" : "g" };
}
function saveProducts(d, debut, books) {
  const f = path.join(d, "produits.json");
  let h = {};
  try { h = JSON.parse(fs.readFileSync(f, "utf8")); } catch {}
  const cut = new Date(new Date(debut + "T12:00:00Z").getTime() - 371 * 864e5).toISOString().slice(0, 10);
  const best = {};
  for (const b of books) for (const it of b.items) {
    const p = Number(it[7]), k = cmpKey(it[6]), z = cmpSize(it[6]) || (it[9] ? cmpSize(it[9]) : null);
    if (!(p > 0) || !k || !z || !(z.q > 0)) continue;
    const key = k + "|" + z.f + "|" + b.mag, pu = Math.round((p / z.q) * 1e6) / 1e6;
    if (!best[key] || pu < best[key]) best[key] = pu;
  }
  for (const [key, pu] of Object.entries(best)) { const [k, fm, mag] = key.split("|"); const kk = k + "|" + fm; (h[kk] = (h[kk] || []).filter((e) => !(e[0] === debut && e[1] === mag))).push([debut, mag, pu]); }
  for (const kk of Object.keys(h)) { h[kk] = h[kk].filter((e) => e[0] >= cut); if (!h[kk].length) delete h[kk]; }
  fs.writeFileSync(f, JSON.stringify(h));
}

export function saveBooks(OUT, dir, debut, books) {
  const d = path.join(OUT, dir);
  fs.mkdirSync(d, { recursive: true });
  try { saveProducts(d, debut, books); } catch (e) { console.log("produits: " + e.message); }
  for (const f of fs.readdirSync(d)) if (/-livres\.json$/.test(f) && f !== `${debut}-livres.json`) fs.unlinkSync(path.join(d, f));
  fs.writeFileSync(path.join(d, `${debut}-livres.json`), JSON.stringify({ debut, made: new Date().toISOString(), img: BOOKIMG, books }));
}

// ---------- standalone ----------
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  const arg = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.split("=").slice(1).join("=") : d; };
  const OUT = path.resolve(arg("out", ROOT)), rid = arg("region", "mtl");
  const reg = Flipp.REGIONS.find((r) => r.id === rid);
  const dir = `data/flyers/${rid}/`;
  const idx = JSON.parse(fs.readFileSync(path.join(OUT, dir, "index.json"), "utf8")).sort();
  const debut = idx[idx.length - 1];
  const week = JSON.parse(fs.readFileSync(path.join(OUT, dir, `${debut}.json`), "utf8"));
  const books = await flyerBooks(reg.postal, debut, week.raw);
  if (books.length) {
    saveBooks(OUT, dir, debut, books);
    if (args.includes("--complete")) { // add the flyer items the search missed to this week's file
      week.raw = week.raw.filter((r) => !r.livre);
      const added = await addFromBooks(week.raw, books);
      await addDiscounts(books);
      try { await siteRebates(books); } catch (e) { console.log("sites: " + e.message); }
      try { const { ocrRebates } = await import("./ocr.mjs"); await ocrRebates(books); } catch (e) { console.log("OCR rabais: " + e.message); }
      saveBooks(OUT, dir, debut, books);
      try { await Flipp.addDetails(added.filter((r) => String(r.ing).startsWith("k_")), { maxDetails: 200 }); } catch (e) {}
      fs.writeFileSync(path.join(OUT, dir, `${debut}.json`), JSON.stringify(week));
    }
  }
  console.log(`${books.length} circulaires gardées pour la semaine du ${debut}`);
}
