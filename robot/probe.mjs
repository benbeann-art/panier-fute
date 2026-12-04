// one-off: Flipp page tiles
const head = (u) => fetch(u, { headers: { "user-agent": "Mozilla/5.0" } }).then((r) => [r.status, r.headers.get("content-type"), r.headers.get("content-length")]).catch((e) => [e.message]);
const [, , d] = await fetch("https://backflipp.wishabi.com/flipp/data?locale=fr-ca&postal_code=H1E1A1").then(async (r) => [0, 0, await r.text()]);
const f = JSON.parse(d).flyers.find((x) => x.merchant === "IGA");
console.log(f.id, f.path, f.width, f.height, f.resolutions_csv, f.thumbnail_url);
const base = "https://f.wishabi.net/" + f.path;
const cands = [];
for (const r of [...f.resolutions_csv.split(","), ...f.resolutions.map(String), "1", "100", "0"]) for (const t of ["0_0.jpg", "0-0.jpg", "0/0.jpg", "1_1.jpg", "tile_0_0.jpg", "0_0_0.jpg", "x0y0.jpg", "0x0.jpg"]) cands.push(base + r + "/" + t);
for (const t of ["tiles/0/0_0.jpg", "tiles/1/0_0.jpg", "pages/1.jpg", "1.jpg", "page_1.jpg", "full.jpg"]) cands.push(base + t);
cands.push(base + "0_0.jpg", base + "thumb.jpg", base + "1/0_0_0.jpg", `https://f.wishabi.net/flyers/${f.id}/first_page_thumbnail_400w.jpg`, `https://f.wishabi.net/flyers/${f.id}/web_organic/0.jpg`);
for (const u of cands) { const h = await head(u); if (h[0] === 200) console.log("OK", u, h.join(" ")); }
console.log("done", cands.length);
