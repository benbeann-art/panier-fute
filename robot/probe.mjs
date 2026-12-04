// one-off: Flipp page tiles
const head = (u) => fetch(u, { headers: { "user-agent": "Mozilla/5.0" } }).then((r) => [r.status, r.headers.get("content-type"), r.headers.get("content-length")]).catch((e) => [e.message]);
const [, , d] = await fetch("https://backflipp.wishabi.com/flipp/data?locale=fr-ca&postal_code=H1E1A1").then(async (r) => [0, 0, await r.text()]);
const f = JSON.parse(d).flyers.find((x) => x.merchant === "IGA");
console.log(f.id, f.path, f.width, f.height, f.resolutions_csv, f.thumbnail_url);
const base = "https://f.wishabi.net/" + f.path;
const cands = [];
for (const r of ["0", "1", "2", "3", "4", "5", "1.0", "8.0"]) for (const t of ["0_0.jpg", "0-0.jpg", "0/0.jpg", "0_0.png", "0_0.webp"]) cands.push(base + r + "/" + t);
cands.push(base + "0_0.jpg", base + "thumb.jpg", base + "1/0_0_0.jpg", `https://f.wishabi.net/flyers/${f.id}/first_page_thumbnail_400w.jpg`, `https://f.wishabi.net/flyers/${f.id}/web_organic/0.jpg`);
for (const u of cands) { const h = await head(u); if (h[0] === 200) console.log("OK", u, h.join(" ")); }
console.log("done", cands.length);
