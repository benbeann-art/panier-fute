// Panier futé - reads the size printed on a flyer photo with Gemini (free API key), when the text and the OCR did not find it.
// The key is a GitHub secret (GEMINI_API_KEY) that Benoit adds himself; without it this step is skipped.
// The size found goes in r.ocr, like the OCR: the app checks that it gives a believable price before using it.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const Flipp = require(path.join(ROOT, "flipp.js"));

const MODELS = (process.env.GEMINI_MODEL || "gemini-2.5-flash,gemini-2.0-flash").split(",").map((s) => s.trim()).filter(Boolean);
const ASK = "Photo d'un article de circulaire d'épicerie du Québec. Écris SEULEMENT le format de l'article tel qu'il est imprimé sur la photo, même en petits caractères : nombre d'unités (ex. « 30 un. », « 18 œufs », « 6 x 355 ml »), poids ou volume (ex. « 375 g », « 1,36 kg », « 2 L »), ou « sac de 3 lb ». Si plusieurs formats sont écrits, donne-les tous séparés par « ; ». N'invente rien : si aucun format n'est écrit, réponds exactement « aucun ».";

// a count, a weight or a volume we can use for this item
function usable(r, txt) {
  return (Flipp.PACK[r.ing] ? ["u"] : ["u", "g", "ml"]).some((u) => { const z = Flipp.sizeOf({ ...r, name: r.name + " | " + txt }, u); return z && (u !== "u" || z.unite === "u"); });
}
const noSize = (r) => !Flipp.sizeOf(r, "g") && !Flipp.sizeOf(r, "ml") && !Flipp.sizeOf(r, "u");

async function ask(key, b64, mime) {
  let last = "";
  for (const model of MODELS) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ parts: [{ text: ASK }, { inline_data: { mime_type: mime, data: b64 } }] }], generationConfig: { temperature: 0, maxOutputTokens: 60 } }),
    });
    if (res.status === 404) { last = model + " introuvable"; continue; } // model name retired: try the next one
    if (res.status === 429) throw new Error("LIMIT");
    if (!res.ok) throw new Error("Gemini " + res.status);
    const j = await res.json();
    return ((j.candidates || [])[0]?.content?.parts || []).map((p) => p.text || "").join(" ").trim();
  }
  throw new Error(last || "aucun modèle");
}

// items still without a size after the text and the OCR: ask Gemini, at most `max` photos, slowly (free key: a few per minute)
export async function addVision(raw, { max = 80, pause = 7000, log = false } = {}) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) { console.log("Gemini: no GEMINI_API_KEY secret, skipped"); return 0; }
  const todo = raw.filter((r) => r.img && noSize(r) && !(r.ocr && usable(r, r.ocr))).slice(0, max);
  let n = 0;
  for (const r of todo) {
    try {
      const res = await fetch(r.img);
      if (!res.ok) continue;
      const b64 = Buffer.from(await res.arrayBuffer()).toString("base64");
      const txt = (await ask(key, b64, res.headers.get("content-type") || "image/jpeg")).replace(/\s+/g, " ");
      if (txt && !/^aucun/i.test(txt) && txt.length < 120 && usable(r, txt)) { r.ocr = txt; r.vu = "gemini"; n++; }
      if (log) console.log(`${r.mag} | ${r.name} | ${r.prix} $ -> ${txt}`);
    } catch (e) {
      if (e.message === "LIMIT") { console.log("Gemini: daily limit reached"); break; }
      if (log) console.log(`${r.mag} | ${r.name}: ${e.message}`);
    }
    await new Promise((ok) => setTimeout(ok, pause));
  }
  console.log(`Gemini: ${n} sizes read on ${todo.length} photos`);
  return n;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const t = process.argv.find((a) => a.startsWith("--test="));
  if (t) { const wk = JSON.parse(fs.readFileSync(t.slice(7), "utf8")); await addVision(wk.raw, { max: 15, log: true }); }
}
