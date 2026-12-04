// Panier futé - the flyers themselves, page by page (for the flyer viewer in the app).
// For each store's weekly flyer: its cover, its pages and where each item sits on the page (with the item's picture).
// Saved in <out>/data/flyers/<region>/<thursday>-livres.json (only the current week is kept).
// Standalone: node robot/livres.mjs --out=../d [--region=mtl]
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const Flipp = require(path.join(ROOT, "flipp.js"));
const BASE = "https://backflipp.wishabi.com/flipp";
const HEAD = { accept: "application/json", "user-agent": "Mozilla/5.0 (PanierFute robot)" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const day = (s) => String(s || "").slice(0, 10);
const r1 = (v) => Math.round(Number(v) * 10) / 10;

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
      return [Number(it.id), r1(it.left), r1(-it.top), r1(it.right), r1(-it.bottom), m ? m[1] : String(it.cutout_image_url), String(it.name || "").slice(0, 80), it.price ? String(it.price) : ""];
    });
    books.push({ mag: Flipp.storeOf(f.merchant), id: f.id, nom: f.name || "", du: day(f.valid_from), au: day(f.valid_to), cover: f.thumbnail_url || "", w: f.width, h: f.height, hits, pages, items });
    console.log(`livre ${f.merchant} ${f.id}: ${pages.length} pages, ${items.length} articles, ${hits} de nos articles`);
  }
  // biggest match first; a store's food flyer before its other flyers
  books.sort((a, b) => Flipp.STORES.indexOf(a.mag) - Flipp.STORES.indexOf(b.mag) || b.hits - a.hits);
  return books;
}

export function saveBooks(OUT, dir, debut, books) {
  const d = path.join(OUT, dir);
  fs.mkdirSync(d, { recursive: true });
  for (const f of fs.readdirSync(d)) if (/-livres\.json$/.test(f) && f !== `${debut}-livres.json`) fs.unlinkSync(path.join(d, f));
  fs.writeFileSync(path.join(d, `${debut}-livres.json`), JSON.stringify({ debut, made: new Date().toISOString(), img: "https://f.wishabi.net/page_items/", books }));
}

// ---------- standalone ----------
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const args = process.argv.slice(2);
  const arg = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.split("=").slice(1).join("=") : d; };
  const OUT = path.resolve(arg("out", ROOT)), rid = arg("region", "mtl");
  const reg = Flipp.REGIONS.find((r) => r.id === rid);
  const dir = `data/flyers/${rid}/`;
  const idx = JSON.parse(fs.readFileSync(path.join(OUT, dir, "index.json"), "utf8")).sort();
  const debut = idx[idx.length - 1];
  const week = JSON.parse(fs.readFileSync(path.join(OUT, dir, `${debut}.json`), "utf8"));
  const books = await flyerBooks(reg.postal, debut, week.raw);
  if (books.length) saveBooks(OUT, dir, debut, books);
  console.log(`${books.length} circulaires gardées pour la semaine du ${debut}`);
}
