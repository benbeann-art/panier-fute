// one-off: what Flipp gives for a whole flyer (pages, item positions)
const q = (u) => fetch(u, { headers: { accept: "application/json", "user-agent": "Mozilla/5.0" } }).then(async (r) => [r.status, await r.text()]);
const [, s] = await q("https://backflipp.wishabi.com/flipp/items/search?locale=fr-ca&postal_code=H1E1A1&q=poulet");
const items = JSON.parse(s).items || [];
console.log("search item keys:", Object.keys(items[0] || {}).join(","));
console.log(JSON.stringify(items[0]).slice(0, 800));
const fl = [...new Map(items.map((i) => [i.flyer_id, i.merchant_name])).entries()].slice(0, 3);
console.log("flyers:", JSON.stringify(fl));
for (const [fid] of fl.slice(0, 1)) {
  for (const u of [`https://backflipp.wishabi.com/flipp/flyers/${fid}`, `https://backflipp.wishabi.com/flipp/flyers/${fid}?locale=fr-ca`, `https://backflipp.wishabi.com/flipp/flyers/${fid}/flyer_items`]) {
    const [st, t] = await q(u);
    console.log("\n==", u, st, t.length);
    try { const j = JSON.parse(t); const o = Array.isArray(j) ? { array: j.length, first: j[0] } : j; console.log("keys:", Object.keys(o).join(",")); console.log(JSON.stringify(o).slice(0, 1500)); if (o.items) console.log("item0:", JSON.stringify(o.items[0]).slice(0, 700)); if (o.pages) console.log("pages:", JSON.stringify(o.pages).slice(0, 700)); } catch { console.log(t.slice(0, 300)); }
  }
}
