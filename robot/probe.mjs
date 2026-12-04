const get = (u) => fetch(u, { headers: { "user-agent": "Mozilla/5.0 (X11; Linux x86_64) Chrome/120 Safari/537.36" } }).then(async (r) => [r.status, await r.text()]).catch((e) => [0, e.message]);
const sid = "1234567890123456";
for (const u of [`https://dam.flippenterprise.net/api/flipp/flyers/8253418?locale=fr-ca&postal_code=H1E1A1&sid=${sid}`]) {
  const [s, t] = await get(u); console.log("U:", s, t.length);
  try { const j = JSON.parse(t); console.log("F:", JSON.stringify(j, (k, v) => (k === "items" ? undefined : v)).slice(0, 3000)); } catch { console.log("T:", t.slice(0, 300)); }
}
