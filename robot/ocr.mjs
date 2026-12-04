// Panier futé - reads the small print on the flyer photo when the size is not in the item's text.
// Example: "Gros oeufs Selection 8,77 $" with "calibre gros, 30 un." printed in small letters on the photo.
// No AI: Tesseract (free OCR) on the item picture, only for items whose size the robot can't read otherwise.
// The text found is kept in r.ocr ("30 un."); the app reads the size from it like from the name.
// Test without writing anything: node robot/ocr.mjs --test=<flyer week file.json>
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const Flipp = require(path.join(ROOT, "flipp.js"));

// sizes written on a package or in small print: "30 un.", "12 x 100 g", "1,36 kg", "500 ml", "sac de 3 lb"
const SIZE_RE = /\b[1-9]\d*\s*[x×]\s*\d+(?:[.,]\d+)?\s*(?:kg|g|ml|l)\b|\b[1-9]\d*(?:[.,]\d+)?\s*(?:kg|g|ml|l|lb|un\.?|unités?|unites?|oeufs|œufs|tranches)(?![a-zà-ÿ])/gi;

export function hasTesseract() { try { execFileSync("tesseract", ["--version"], { stdio: "ignore" }); return true; } catch { return false; } }

// the size can't be read from the text (no weight, no count, not sold by the pound)
export function needsOcr(r) {
  if (!r.img || r.ocr !== undefined) return false;
  const t = { ...r, ocr: undefined };
  return !Flipp.sizeOf(t, "g") && !Flipp.sizeOf(t, "ml") && !Flipp.sizeOf(t, "u");
}

export function sizesIn(text) {
  const found = String(text || "").replace(/\s+/g, " ").match(SIZE_RE) || [];
  return [...new Set(found.map((s) => s.trim()))].slice(0, 4).join(" ; ");
}

async function ocrOne(url, dir) {
  const res = await fetch(url);
  if (!res.ok) throw new Error("image " + res.status);
  const f = path.join(dir, "img.jpg");
  fs.writeFileSync(f, Buffer.from(await res.arrayBuffer()));
  // the picture is small: bigger letters read better (ImageMagick when it is there)
  // several readings (bigger, black and white, white on dark): small print is often light letters on a coloured band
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

// adds r.ocr ("" when nothing was found) to the items that need it; at most `max` pictures, politely, one at a time
export async function addOcr(raw, { max = 200, pause = 300, log = false } = {}) {
  if (!hasTesseract()) { console.log("OCR: tesseract is not installed, skipped"); return 0; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pfocr-"));
  const todo = raw.filter(needsOcr).slice(0, max);
  let n = 0, kept = 0;
  for (const r of todo) {
    try {
      const txt = await ocrOne(r.img, dir);
      r.ocr = sizesIn(txt);
      const usable = r.ocr && (Flipp.PACK[r.ing] ? ["u"] : ["u", "g", "ml"]).some((u) => { const z = Flipp.sizeOf({ ...r, name: r.name + " | " + r.ocr }, u); return z && (u !== "u" || z.unite === "u"); }); // eggs, bread: a count
      if (r.ocr) n++;
      if (usable) {}
      // still unreadable: keep the picture for the weekly check (someone reads it and writes the size in r.ocr)
      else if (process.env.OCR_KEEP_DIR) { fs.mkdirSync(process.env.OCR_KEEP_DIR, { recursive: true }); const nm = `${String(++kept).padStart(3, "0")}-${r.mag}-${r.ing}`.replace(/[^\w.-]+/g, "_"); fs.copyFileSync(path.join(dir, "img.jpg"), path.join(process.env.OCR_KEEP_DIR, nm + ".jpg")); fs.appendFileSync(path.join(process.env.OCR_KEEP_DIR, "liste.txt"), `${nm}\t${r.mag}\t${r.ing}\t${r.name}\t${r.prix}\n`); }
      if (log) console.log(`${r.mag} | ${r.name} | ${r.prix} $ -> ${r.ocr || "(rien)"}`);
    } catch (e) { if (log) console.log(`${r.mag} | ${r.name}: ${e.message}`); }
    await new Promise((res) => setTimeout(res, pause));
  }
  console.log(`OCR: ${n} sizes found on ${todo.length} pictures`);
  return n;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const t = process.argv.find((a) => a.startsWith("--test="));
  if (t) {
    const wk = JSON.parse(fs.readFileSync(t.slice(7), "utf8"));
    await addOcr(wk.raw, { max: Number((process.argv.find((a) => a.startsWith("--max=")) || "--max=80").slice(6)), log: true });
  }
}
