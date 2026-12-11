// Panier futé - reads the small print on the flyer photo when the size is not in the item's text.
// Example: "Gros oeufs Selection 8,77 $" with "30 un." printed in small letters on the photo.
// No AI, no key, no one to check by hand: four free OCR programs read each picture and check each other:
//   - Tesseract (several readings: bigger, black and white, white on dark)
//   - RapidOCR (PaddleOCR models, python3 robot/ocr_rapid.py)
//   - EasyOCR (python3 robot/ocr_easy.py)
//   - docTR (python3 robot/ocr_doctr.py)
// The size read by the most programs comes first. What none of them could read goes to a fifth reader,
// Florence-2 (a small free vision model, python3 robot/ocr_florence.py), on enlarged pictures. The text found is kept in r.ocr ("30 un."); the app reads the size from it like
// from the name, and only if it gives a believable price. Photos still unreadable are copied to OCR_KEEP_DIR.
// Test without writing anything: node robot/ocr.mjs --test=<flyer week file.json>
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const Flipp = require(path.join(ROOT, "flipp.js"));

// sizes written on a package or in small print: "30 un.", "12 x 100 g", "1,36 kg", "500 ml", "sac de 3 lb"
const SIZE_RE = /\b[1-9]\d*\s*[x×]\s*\d+(?:[.,]\d+)?\s*(?:kg|g|ml|l)\b|\b[1-9]\d*(?:[.,]\d+)?\s*(?:kg|g|ml|l|lb|un\.?|unités?|unites?|oeufs|œufs|tranches)(?![a-zà-ÿ])/gi;
// a carton of eggs, a bag of bread: a count printed alone on its line ("12") is the count
const COUNTS = new Set(["4", "6", "8", "10", "12", "15", "18", "20", "24", "30"]);

export function hasTesseract() { try { execFileSync("tesseract", ["--version"], { stdio: "ignore" }); return true; } catch { return false; } }

// the size can't be read from the text (no weight, no count, not sold by the pound)
export function needsOcr(r) {
  if (!r.img || r.ocr !== undefined) return false;
  const t = { ...r, ocr: undefined };
  return !Flipp.sizeOf(t, "g") && !Flipp.sizeOf(t, "ml") && !Flipp.sizeOf(t, "u");
}

const sizeList = (text) => [...new Set((String(text || "").replace(/\s+/g, " ").match(SIZE_RE) || []).map((s) => s.trim()))];
export function sizesIn(text) { return sizeList(text).slice(0, 4).join(" ; "); }
const key = (s) => s.toLowerCase().replace(/\s+/g, "").replace(/\.$/, "").replace(/unités?|unites?/, "un").replace(/œufs|oeufs/, "un").replace(",", ".");

// a size we can use for this item (eggs, bread: a count)
export function usableSize(r, txt) {
  return !!txt && (Flipp.PACK[r.ing] ? ["u"] : ["u", "g", "ml"]).some((u) => { const z = Flipp.sizeOf({ ...r, name: r.name + " | " + txt }, u); return z && (u !== "u" || ["u", "lb", "kg"].includes(z.unite)); }); // a 3 lb bag of oranges counts too
}

function tesseract(f, dir) {
  const imgs = [f];
  const mk = (name, args) => { try { execFileSync("convert", [f, ...args, path.join(dir, name)], { stdio: "ignore" }); imgs.push(path.join(dir, name)); } catch {} };
  mk("big.png", ["-resize", "300%", "-colorspace", "Gray", "-sharpen", "0x1"]);
  mk("bw.png", ["-resize", "400%", "-colorspace", "Gray", "-normalize", "-threshold", "55%"]);
  mk("neg.png", ["-resize", "400%", "-colorspace", "Gray", "-negate", "-normalize", "-threshold", "55%"]);
  let out = "";
  for (const src of imgs) for (const psm of ["11", "6"]) {
    try { out += "\n" + execFileSync("tesseract", [src, "stdout", "-l", "fra+eng", "--psm", psm], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 60000 }); } catch {}
  }
  return out;
}

// one quick reading (the regular price is printed in plain small letters): enlarged, gray, 1 layout
function tessQuick(f, dir) {
  const big = path.join(dir, "q.png");
  try { execFileSync("convert", [f, "-resize", "300%", "-colorspace", "Gray", "-sharpen", "0x1", big], { stdio: "ignore" }); } catch { return ""; }
  try { return execFileSync("tesseract", [big, "stdout", "-l", "fra+eng", "--psm", "6"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 30000 }); } catch { return ""; }
}

function py(script, folder, label) {
  try { return JSON.parse(execFileSync("python3", [path.join(ROOT, "robot", script), folder], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 3600000, maxBuffer: 64e6 })); }
  catch (e) { console.log(`OCR: ${label} not available: ${String(e.stderr || e.message).trim().split("\n").slice(-3).join(" | ")}`); return null; }
}

// adds r.ocr ("" when nothing was found) to the items that need it; at most `max` pictures
export async function addOcr(raw, { max = 250, log = false } = {}) {
  const tess = hasTesseract();
  const todo = raw.filter(needsOcr).slice(0, max);
  if (!todo.length) return 0;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pfocr-")), pics = path.join(dir, "pics");
  fs.mkdirSync(pics);
  // 1) download the pictures, politely
  const file = new Map();
  for (const [i, r] of todo.entries()) {
    try { const res = await fetch(r.img); if (res.ok) { const f = path.join(pics, String(i).padStart(4, "0") + ".jpg"); fs.writeFileSync(f, Buffer.from(await res.arrayBuffer())); file.set(r, f); } } catch {}
    await new Promise((ok) => setTimeout(ok, 150));
  }
  // 2) RapidOCR and EasyOCR on all of them at once, then Tesseract one by one; a size counts once per program
  const rap = py("ocr_rapid.py", pics, "RapidOCR") || {}, easy = py("ocr_easy.py", pics, "EasyOCR") || {}, dtr = py("ocr_doctr.py", pics, "docTR") || {};
  let n = 0, both = 0, kept = 0;
  const late = [];
  const fromLines = (r, lines) => sizeList(lines.join(" \n ")).concat(Flipp.PACK[r.ing] ? lines.filter((l) => COUNTS.has(l.trim())).map((l) => l.trim() + " un.") : []);
  for (const r of todo) {
    const f = file.get(r); if (!f) continue;
    const reads = [fromLines(r, rap[path.basename(f)] || []), fromLines(r, easy[path.basename(f)] || []), fromLines(r, dtr[path.basename(f)] || []), tess ? sizeList(tesseract(f, dir)) : []];
    const votes = new Map(), shown = new Map();
    for (const list of reads) for (const k of new Set(list.map(key))) votes.set(k, (votes.get(k) || 0) + 1);
    for (const list of reads) for (const s of list) if (!shown.has(key(s))) shown.set(key(s), s);
    const order = [...votes.entries()].sort((x, y) => y[1] - x[1]);
    const agreed = order.filter(([, v]) => v >= 2);
    r.ocr = order.slice(0, 4).map(([k]) => shown.get(k)).join(" ; ");
    if (agreed.length) { r.ocrOk = agreed[0][1]; both++; }
    const ok = usableSize(r, r.ocr);
    if (log) console.log(`${r.mag} | ${r.name} | ${r.prix} $ -> ${r.ocr || "(rien)"}${agreed.length ? ` [${agreed[0][1]} lecteurs d'accord]` : ""}${ok ? "" : " [pas utilisable]"}`);
    if (ok) n++;
    else late.push([r, f]);
  }
  // 3) the small print nobody could read: Florence-2, only on those pictures
  if (late.length) {
    const lp = path.join(dir, "late"); fs.mkdirSync(lp);
    for (const [, f] of late) fs.copyFileSync(f, path.join(lp, path.basename(f)));
    const flo = py("ocr_florence.py", lp, "Florence-2") || {};
    for (const [r, f] of late) {
      const found = fromLines(r, flo[path.basename(f)] || []);
      if (found.length && usableSize(r, found.join(" ; "))) { r.ocr = found.slice(0, 4).join(" ; ") + (r.ocr ? " ; " + r.ocr : ""); r.ocrBy = "florence"; n++; if (log) console.log(`${r.mag} | ${r.name} | ${r.prix} $ -> ${r.ocr} [Florence-2]`); continue; }
      if (!process.env.OCR_KEEP_DIR) continue; // still unreadable: kept for the weekly check
      fs.mkdirSync(process.env.OCR_KEEP_DIR, { recursive: true });
      const nm = `${String(++kept).padStart(3, "0")}-${r.mag}-${r.ing}`.replace(/[^\w.-]+/g, "_");
      fs.copyFileSync(f, path.join(process.env.OCR_KEEP_DIR, nm + ".jpg"));
      fs.appendFileSync(path.join(process.env.OCR_KEEP_DIR, "liste.txt"), `${nm}\t${r.mag}\t${r.ing}\t${r.name}\t${r.prix}\n`);
    }
  }
  console.log(`OCR: ${n} usable sizes on ${todo.length} pictures (${both} read the same by at least 2 programs)`);
  return n;
}

// Maxi and Provigo print the regular price only on the picture ("prix rég.: 3,99 $"): read it on the item's cutout.
// Two programs must read the same regular price, else nothing (never a guess). it[8] = % off.
const REG_RE = /r[ée]g(?:ulier)?\s*\.?\s*:?\s*(\d{1,3})\s*[,.]\s*(\d{2})/gi;
const regsIn = (t) => [...String(t || "").replace(/\n/g, " ").matchAll(REG_RE)].map((m) => Number(m[1] + "." + m[2]));
export async function ocrRebates(books, { stores = ["Maxi", "Provigo"], max = 700, img = "https://f.wishabi.net/page_items/" } = {}) {
  const todo = [];
  for (const b of books) if (stores.includes(b.mag)) for (const it of b.items) if (!it[8] && Number(it[7]) > 0) todo.push(it);
  const list = todo.slice(0, max);
  if (!list.length) return 0;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pfreg-")), pics = path.join(dir, "pics");
  fs.mkdirSync(pics);
  const file = new Map();
  for (const [i, it] of list.entries()) {
    const u = /^https?:/.test(it[5]) ? it[5].replace(/^http:/, "https:") : img + it[5] + "/extra_large.jpg";
    try { const res = await fetch(u); if (res.ok) { const f = path.join(pics, String(i).padStart(4, "0") + ".jpg"); fs.writeFileSync(f, Buffer.from(await res.arrayBuffer())); file.set(it, f); } } catch {}
    await new Promise((ok) => setTimeout(ok, 120));
  }
  const rap = py("ocr_rapid.py", pics, "RapidOCR") || {}, tess = hasTesseract();
  let n = 0;
  for (const it of list) {
    const f = file.get(it); if (!f) continue;
    const a = new Set(regsIn((rap[path.basename(f)] || []).join(" \n "))), b = new Set(tess ? regsIn(tessQuick(f, dir)) : []);
    const both = [...a].filter((v) => b.has(v)).sort((x, y) => x - y);
    const price = Number(it[7]), reg = both.find((v) => v > price); // the lowest regular price above the sale price
    if (!reg) continue;
    const pct = Math.round((1 - price / reg) * 100);
    if (pct >= 3 && pct <= 80) { it[8] = pct; n++; }
  }
  console.log(`OCR: prix régulier lu sur ${n} photos de ${list.length} (${stores.join(", ")})`);
  return n;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const t = process.argv.find((a) => a.startsWith("--test="));
  if (t) {
    const wk = JSON.parse(fs.readFileSync(t.slice(7), "utf8"));
    for (const r of wk.raw) { delete r.ocr; delete r.ocrOk; }
    await addOcr(wk.raw, { max: Number((process.argv.find((a) => a.startsWith("--max=")) || "--max=80").slice(6)), log: true });
  }
}
