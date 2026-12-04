// one-off: how flipp.com builds page image URLs
const get = (u) => fetch(u, { headers: { "user-agent": "Mozilla/5.0 (X11; Linux x86_64) Chrome/120 Safari/537.36" } }).then(async (r) => [r.status, await r.text()]).catch((e) => [0, e.message]);
const [st, html] = await get("https://flipp.com/fr-ca/montreal-qc/flyer/8253418-iga");
console.log("html", st, html.length);
const js = [...new Set([...html.matchAll(/(?:src|href)="([^"]+\.js[^"]*)"/g)].map((m) => new URL(m[1], "https://flipp.com/").href))];
console.log(js.slice(0, 40).join("\n"));
const seen = new Set();
for (const u of js) {
  const [s, t] = await get(u); if (s !== 200) continue;
  for (const m of t.matchAll(/.{0,160}(wishabi|tile|resolution|\.path).{0,160}/g)) { const k = m[0]; if (/wishabi|tile_|tiles|\/tile|resolutions/.test(k) && !seen.has(k) && seen.size < 40) { seen.add(k); console.log("\n@", u.split("/").pop(), ":", k); } }
}
