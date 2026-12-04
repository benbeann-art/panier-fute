const get = (u) => fetch(u, { headers: { "user-agent": "Mozilla/5.0 (X11; Linux x86_64) Chrome/120 Safari/537.36" } }).then(async (r) => [r.status, await r.text()]).catch((e) => [0, e.message]);
const [st, html] = await get("https://flipp.com/fr-ca/montreal-qc/flyer/8253418-iga");
for (const m of html.matchAll(/.{0,120}(wishabi|flippenterprise|tile|\.js").{0,120}/g)) console.log("H:", m[0].slice(0, 260));
const [s2, f] = await get("https://backflipp.wishabi.com/flipp/flyers/8253418?locale=fr-ca");
const j = JSON.parse(f); console.log("keys", Object.keys(j)); console.log("page0", JSON.stringify(j.pages?.[0])); console.log("item0", JSON.stringify(j.items?.[0]).slice(0, 900));
for (const k of Object.keys(j)) if (k !== "items" && k !== "pages") console.log(k, JSON.stringify(j[k]).slice(0, 400));
