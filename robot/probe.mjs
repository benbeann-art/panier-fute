const get = (u) => fetch(u, { headers: { "user-agent": "Mozilla/5.0 (X11; Linux x86_64) Chrome/120 Safari/537.36" } }).then(async (r) => [r.status, await r.text()]).catch((e) => [0, e.message]);
for (const u of ["https://dam.flippenterprise.net/api/flipp/flyers/8253418?locale=fr-ca", "https://dam.flippenterprise.net/api/flipp/flyers/8253418/flyer_items?locale=fr-ca", "https://dam.flippenterprise.net/api/flipp/data?locale=fr-ca&postal_code=H1E1A1"]) {
  const [s, t] = await get(u); console.log("U:", u, s, t.length);
  try { const j = JSON.parse(t); const o = Array.isArray(j) ? j[0] : j; console.log("K:", Object.keys(o).join(",")); const fl = o.flyers?.find?.((x) => x.id == 8253418) || o; console.log("F:", JSON.stringify(fl, (k, v) => (k === "items" ? undefined : v)).slice(0, 1800)); } catch { console.log("T:", t.slice(0, 300)); }
}
