const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const get = (u, j) => fetch(u, { headers: { "user-agent": UA, "accept-language": "fr-CA,fr;q=0.9", accept: j ? "application/json" : "text/html" } }).then(async (r) => [r.status, await r.text()]).catch((e) => [0, e.message]);
for (const id of [1057909970]) { const [s, t] = await get(`https://backflipp.wishabi.com/flipp/items/${id}?locale=fr-ca`, 1); const o = JSON.parse(t); const d = o.item || o; console.log("DET keys", Object.keys(d).join(",")); for (const k of Object.keys(d)) if (/cat|_l|L1|L2|depart/i.test(k)) console.log("  ", k, JSON.stringify(d[k]).slice(0, 200)); }
const urls = [
  "https://www.metro.ca/epicerie-en-ligne/recherche?filter=jus%20de%20tomate",
  "https://www.superc.ca/epicerie-en-ligne/recherche?filter=jus%20de%20tomate",
  "https://www.iga.net/fr/search?k=jus%20de%20tomate",
  "https://www.walmart.ca/fr/search?q=jus%20de%20tomate",
  "https://www.adonis.ca/",
];
for (const u of urls) { const [s, t] = await get(u); console.log("U", u, s, t.length, /captcha|Access Denied|blocked|robot/i.test(t) ? "BLOCK?" : "", (t.match(/\d+,\d{2}\s*\$/g) || []).slice(0, 6).join(" ")); const m = t.match(/.{0,200}(jus de tomate|Jus de tomate).{0,300}/); if (m) console.log("   ", m[0].replace(/\s+/g, " ").slice(0, 400)); }
