// Writes a size read by hand on a flyer photo into this week's flyer file (data branch), as if the robot had read it.
// Usage (in a checkout of the data branch): node robot/setsize.mjs <week file.json> "<store>" "<start of the item name>" "<size, e.g. 18 un.>"
import fs from "node:fs";
const [file, mag, name, size] = process.argv.slice(2);
const wk = JSON.parse(fs.readFileSync(file, "utf8"));
const hits = wk.raw.filter((r) => r.mag === mag && r.name.toLowerCase().startsWith(name.toLowerCase()));
if (!hits.length) { console.log("not found"); process.exit(1); }
for (const r of hits) r.ocr = size;
fs.writeFileSync(file, JSON.stringify(wk));
console.log(`${hits.length} item(s): ${hits.map((r) => r.name).join(" / ")} -> ${size}`);
