// one-off: where Flipp keeps the page images of a flyer
const q = (u) => fetch(u, { headers: { accept: "application/json,*/*", "user-agent": "Mozilla/5.0" } }).then(async (r) => [r.status, r.headers.get("content-type"), await r.text()]);
const [, , d] = await q("https://backflipp.wishabi.com/flipp/data?locale=fr-ca&postal_code=H1E1A1");
const j = JSON.parse(d);
console.log("data keys:", Object.keys(j).join(","));
const fl = (j.flyers || []).filter((f) => /metro|super c|iga|maxi/i.test(f.merchant || f.merchant_name || ""));
console.log("flyer keys:", Object.keys(fl[0] || {}).join(","));
for (const f of fl.slice(0, 3)) console.log(JSON.stringify(f).slice(0, 1200));
const fid = (fl[0] || {}).id || 8249653;
for (const u of [`https://backflipp.wishabi.com/flipp/flyers/${fid}/pages`, `https://backflipp.wishabi.com/flipp/flyers/${fid}?locale=fr-ca&include=pages`]) {
  const [st, ct, t] = await q(u); console.log("\n==", u, st, ct, t.slice(0, 400));
}
const [, , t2] = await q(`https://backflipp.wishabi.com/flipp/flyers/${fid}`);
const p = JSON.parse(t2).pages || []; console.log("pages0:", JSON.stringify(p[0]));
