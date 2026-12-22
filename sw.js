// Offline cache for the installed app (same-origin files only; AI and photo requests to other sites always go to the network)
// The app is served by Benoit's computer: when it is off or asleep, the phone gets no answer at all, so a request that takes
// more than a few seconds falls back to the saved copy instead of leaving the app hanging.
// Two caches: the app itself (renewed with each version) and the files it reads (specials, photos, videos: kept between versions).
const CACHE = "panierfute-v3.26.56", FILES_CACHE = "panierfute-files";
const FILES = ["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "fond-haut.webp", "icons/tab-speciaux.webp", "icons/tab-menu.webp", "icons/tab-epicerie.webp", "icons/tab-recettes.webp", "icons/tab-minceur.webp", "icons/tab-suivi.webp", "icons/tab-collations.webp", "icons/tab-maison.webp"];
const WAIT_MS = 3000;
let downAt = 0; // last time the computer did not answer: for a while, answer from the copy right away (the network still updates it)
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(FILES.map((f) => c.add(new Request(f, { cache: "reload" })).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== FILES_CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// one saved copy per file: "data/x.json?t=123" and "data/x.json" are the same file
const keyOf = (req) => { const u = new URL(req.url); return u.origin + decodeURIComponent(u.pathname); };
const isFile = (u) => /\/(data|photos|videos)\//.test(u.pathname);
function saved(req) { return caches.match(keyOf(req)).then((r) => r || caches.match(req, { ignoreSearch: true })); }
function fromCache(req) {
  return saved(req).then((r) => r || (req.mode === "navigate" ? caches.match("index.html") : undefined))
    .then((r) => r || new Response("", { status: 504, statusText: "Ordinateur éteint et pas de copie" }));
}
// a video read in pieces (Range) from the saved whole file
async function rangeFromCache(req) {
  const r = await saved(req); if (!r) return new Response("", { status: 504 });
  const buf = await r.arrayBuffer(), m = /bytes=(\d*)-(\d*)/.exec(req.headers.get("range") || ""), size = buf.byteLength;
  const a = m && m[1] ? Number(m[1]) : 0, b = m && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  return new Response(buf.slice(a, b + 1), { status: 206, headers: { "content-type": r.headers.get("content-type") || "video/mp4", "content-range": `bytes ${a}-${b}/${size}`, "content-length": String(b - a + 1), "accept-ranges": "bytes" } });
}
// A slow answer (5G, Tailscale relay, a big file) is not a computer that is off: when there is no saved copy of the file
// (this week's new flyers), keep waiting for the computer instead of answering "no copy".
function race(req, net, fallback) {
  return new Promise((resolve) => {
    let done = false;
    const fb = () => { if (done) return; saved(req).then((c) => {
      if (done) return;
      if (c || req.mode === "navigate") { done = true; downAt = Date.now(); resolve(fallback()); return; }
      net.then((r) => { if (!done) { done = true; resolve(r); } }).catch(() => { if (!done) { done = true; downAt = Date.now(); resolve(fallback()); } });
    }); };
    if (Date.now() - downAt < 30000) { net.then((r) => { if (r && r.ok) downAt = 0; }).catch(() => {}); return fb(); }
    const timer = setTimeout(fb, WAIT_MS); // computer off: don't wait for the network to give up (that can take a minute)
    net.then((r) => { downAt = 0; if (!done) { done = true; clearTimeout(timer); resolve(r); } }).catch(() => { clearTimeout(timer); fb(); });
  });
}
self.addEventListener("fetch", (e) => {
  const req = e.request, u = new URL(req.url);
  if (req.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api/")) return;
  if (req.headers.get("range")) { e.respondWith(race(req, fetch(req), () => rangeFromCache(req))); return; }
  // opening the app: the saved copy right away (a new version comes with a new sw.js, and the app then offers a reload);
  // the copy is refreshed in the background for next time
  if (req.mode === "navigate") {
    const net = fetch(req, { cache: "no-cache" }).then((r) => { if (r.ok && r.status === 200) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(keyOf(req), copy)); } return r; });
    e.respondWith(saved(req).then((c) => c || caches.match("index.html")).then((c) => { if (c) { e.waitUntil(net.catch(() => {})); return c; } return race(req, net, () => fromCache(req)); }));
    return;
  }
  // network first (no-cache: always ask if the file changed) so new versions arrive right away
  e.respondWith(race(req, fetch(req, { cache: "no-cache" }).then((r) => {
    if (r.ok && r.status === 200) { const copy = r.clone(); caches.open(isFile(u) ? FILES_CACHE : CACHE).then((c) => c.put(keyOf(req), copy)); }
    return r.ok || r.status === 404 ? r : fromCache(req);
  }), () => fromCache(req)));
});
// timer notification: touching it brings the app back
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => (cs.length ? cs[0].focus() : self.clients.openWindow("./"))));
});
