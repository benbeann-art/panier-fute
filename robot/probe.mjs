const get = (u) => fetch(u, { headers: { accept: "application/json" } }).then((r) => r.json());
for (const id of [8251663, 8250367, 8253412]) {
  const j = await get(`https://backflipp.wishabi.com/flipp/flyers/${id}?locale=fr-ca`);
  const it = j.items; const d = it.filter((x) => x.discount != null && x.discount !== "");
  console.log("F", id, it.length, "discount:", d.length, "keys:", Object.keys(it[0]).join(","));
  for (const x of it.filter((x) => /FRAMBOISE|PÂTES PRIMO|BROCOLI|POULET/i.test(x.name)).slice(0, 6)) console.log("  I", JSON.stringify(x).replace(/"text_areas":\[.*?\]/, "").slice(0, 600));
  for (const x of d.slice(0, 4)) console.log("  D", x.name, x.price, x.discount);
}
const one = await get("https://backflipp.wishabi.com/flipp/items/1057909970?locale=fr-ca");
const o = one.item || one; console.log("DETAIL", JSON.stringify({ c: o.current_price, orig: o.original_price, pre: o.pre_price_text, post: o.post_price_text, desc: o.description, sale: o.sale_story, dol: o.dollars_off, pct: o.percent_off, cat: o.category }));
