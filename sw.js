// Offline cache for the installed app (same-origin files only; AI and photo requests to other sites always go to the network)
// The app is served by Benoit's computer: when it is off or asleep, the phone gets no answer at all, so a request that takes
// more than a few seconds falls back to the saved copy instead of leaving the app hanging.
const CACHE = "panierfute-v3.24.82";
const FILES = ["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "photos/index.json", "videos/index.json"];
const WAIT_MS = 4000;
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(FILES.map((f) => c.add(new Request(f, { cache: "reload" })).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// one saved copy per file: "data/x.json?t=123" and "data/x.json" are the same file
const keyOf = (req) => { const u = new URL(req.url); return u.origin + u.pathname; };
function fromCache(req) {
  return caches.open(CACHE).then((c) => c.match(keyOf(req)).then((r) => r || c.match(req, { ignoreSearch: true })).then((r) => r || (req.mode === "navigate" ? c.match("index.html") : undefined)))
    .then((r) => r || new Response("", { status: 504, statusText: "Ordinateur éteint et pas de copie" }));
}
self.addEventListener("fetch", (e) => {
  const req = e.request, u = new URL(req.url);
  if (req.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api/")) return;
  if (req.headers.get("range")) return; // videos read in pieces: leave them to the network
  e.respondWith(new Promise((resolve) => {
    let done = false;
    const fallback = () => { if (!done) { done = true; resolve(fromCache(req)); } };
    const timer = setTimeout(fallback, WAIT_MS); // computer off: don't wait for the network to give up (that can take a minute)
    // network first (no-cache: always ask if the file changed) so new versions arrive right away
    fetch(req, { cache: "no-cache" }).then((r) => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(keyOf(req), copy)); }
      if (!done) { done = true; clearTimeout(timer); resolve(r.ok || r.status === 404 ? r : fromCache(req)); }
    }).catch(() => { clearTimeout(timer); fallback(); });
  }));
});
// timer notification: touching it brings the app back
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => (cs.length ? cs[0].focus() : self.clients.openWindow("./"))));
});
