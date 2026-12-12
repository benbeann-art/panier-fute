// Panier futé on my own computer: serves the app (port 8080) and runs the weekly robot itself, like GitHub did.
// Started hidden at Windows logon (PanierFute.vbs). Log: robot.log in this folder. Status: http://localhost:8080/api/robot
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PF_PORT) || 8080;
const LOG = path.join(ROOT, "robot.log");
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json", ".txt": "text/plain; charset=utf-8", ".pdf": "application/pdf", ".mp4": "video/mp4" };

const log = (...a) => {
  const line = `[${new Date().toLocaleString("fr-CA", { timeZone: "America/Toronto" })}] ${a.join(" ")}\n`;
  try { fs.appendFileSync(LOG, line); const st = fs.statSync(LOG); if (st.size > 2e6) fs.writeFileSync(LOG, fs.readFileSync(LOG, "utf8").slice(-1e6)); } catch {}
};

// ---------- who is asking: me, or a friend I shared the computer with in Tailscale ----------
// Tailscale Serve (https://ben.tail18a98f.ts.net) proxies from this computer and adds the visitor's Tailscale login.
// Me (or this computer, or my phone at home on the Wi-Fi): my own copy in journal/. A friend: their own copy in journal/invites/<login>/,
// so nobody sees or changes the data of someone else. A shared device reaching port 8080 directly (no login header) gets no data.
// The owner's Tailscale login is kept in journal/proprietaire.txt: the first login seen (my phone, before I share with anyone).
const OWNER_FILE = path.join(ROOT, "journal", "proprietaire.txt");
let OWNER = ""; try { OWNER = fs.readFileSync(OWNER_FILE, "utf8").trim().toLowerCase(); } catch {}
const OWNER_IPS = new Set((process.env.PF_OWNER_IPS || "100.75.144.105,100.90.193.16").split(","));
function who(req) {
  const ip = String(req.socket.remoteAddress || "").replace(/^::ffff:/, ""), login = String(req.headers["tailscale-user-login"] || "").toLowerCase().trim();
  const local = ip === "127.0.0.1" || ip === "::1";
  if (local && login && !OWNER) { OWNER = login; try { fs.mkdirSync(path.dirname(OWNER_FILE), { recursive: true }); fs.writeFileSync(OWNER_FILE, login + "\n"); log("Propriétaire Tailscale noté"); } catch {} }
  if (local) return login && login !== OWNER ? { guest: login.replace(/[^a-z0-9@._-]/g, "_").slice(0, 80) } : { owner: true };
  const m = /^100\.(\d+)\./.exec(ip);
  if (m && Number(m[1]) >= 64 && Number(m[1]) <= 127 && !OWNER_IPS.has(ip)) return { denied: true }; // another Tailscale device, without Serve
  return { owner: true }; // my home network
}
const dataDir = (w) => (w.guest ? path.join(ROOT, "journal", "invites", w.guest) : path.join(ROOT, "journal"));

// ---------- the app ----------
const server = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  if (u.pathname === "/api/quit" && /^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(req.socket.remoteAddress || "")) { res.end("bye"); setTimeout(() => process.exit(0), 200); return; }
  const W = /^\/api\//.test(u.pathname) ? who(req) : null;
  if (W && W.denied && u.pathname !== "/api/manifest") { res.writeHead(403); res.end(); return; }
  if (W && W.guest && /^\/api\/robot/.test(u.pathname)) { res.writeHead(403); res.end(); return; } // the robot is mine
  if (u.pathname === "/api/state") { // the shared copy of the app (phone <-> computer): GET to read, POST to replace
    const dir = dataDir(W); fs.mkdirSync(dir, { recursive: true });
    if (W.guest && !fs.existsSync(path.join(dir, "qui.txt"))) { try { fs.writeFileSync(path.join(dir, "qui.txt"), String(req.headers["tailscale-user-name"] || W.guest) + "\n"); log("Nouvel invité : " + W.guest); } catch {} }
    const f = path.join(dir, u.searchParams.get("f") === "photos" ? "state-photos.json" : "state.json");
    if (req.method === "GET") { if (!fs.existsSync(f)) { res.writeHead(204); res.end(); return; } res.writeHead(200, { "content-type": MIME[".json"], "cache-control": "no-store" }); fs.createReadStream(f).pipe(res); return; }
    if (req.method === "POST") { let body = ""; req.on("data", (c) => { body += c; if (body.length > 30e6) req.destroy(); });
      req.on("end", () => { try { JSON.parse(body); fs.writeFileSync(f + ".tmp", body); fs.renameSync(f + ".tmp", f); res.writeHead(200, { "content-type": MIME[".json"] }); res.end('{"ok":true}'); } catch (e) { res.writeHead(400); res.end(); } });
      return; }
  }
  if (u.pathname === "/api/journal" && req.method === "POST") { // the phone's follow-up (meals, weight, exercise), saved here
    let body = ""; req.on("data", (c) => { body += c; if (body.length > 5e6) req.destroy(); });
    req.on("end", () => { try { const j = JSON.parse(body), dir = dataDir(W); fs.mkdirSync(dir, { recursive: true });
      const f = path.join(dir, "journal.json"); fs.writeFileSync(f + ".tmp", JSON.stringify(j, null, 1)); fs.renameSync(f + ".tmp", f);
      res.writeHead(200, { "content-type": MIME[".json"] }); res.end('{"ok":true}'); } catch (e) { res.writeHead(400); res.end(); } });
    return;
  }
  if (u.pathname === "/api/manifest") { // every file the phone keeps for when this computer is off: [path, size, mtime]
    const out = [];
    const walk = (rel) => { let ents = []; try { ents = fs.readdirSync(path.join(ROOT, rel), { withFileTypes: true }); } catch { return; }
      for (const e of ents) { const r = rel + "/" + e.name; if (e.isDirectory()) walk(r); else if (/\.(json|txt|jpg|jpeg|png|webp|mp4)$/i.test(e.name)) { try { const st = fs.statSync(path.join(ROOT, r)); out.push([r, st.size, Math.round(st.mtimeMs)]); } catch {} } } };
    for (const d of ["data", "photos", "videos"]) walk(d);
    res.writeHead(200, { "content-type": MIME[".json"], "cache-control": "no-store" }); res.end(JSON.stringify(out)); return;
  }
  if (u.pathname === "/api/robot") { res.writeHead(200, { "content-type": MIME[".json"] }); res.end(JSON.stringify(state)); return; }
  if (u.pathname === "/api/robot/run") { const ok = !state.running; if (ok) runWeek(true); res.writeHead(200, { "content-type": MIME[".json"] }); res.end(JSON.stringify({ started: ok, state })); return; }
  let rel = decodeURIComponent(u.pathname).replace(/^\/+/, "");
  if (!rel || rel.endsWith("/")) rel += "index.html";
  const file = path.normalize(path.join(ROOT, rel));
  // only the app and its data: never the program files around it
  if (!file.startsWith(ROOT + path.sep) || /(^|[\\/])(node|node_modules|robot|local|hf|venv|python|journal)([\\/]|$)/.test(path.relative(ROOT, file)) || /\.(log|vbs|bat|mjs)$/.test(file) && !/^sw\.js$/.test(rel)) { res.writeHead(404); res.end(); return; }
  fs.stat(file, (e, st) => {
    if (e || !st.isFile()) { res.writeHead(404); res.end("not found"); return; }
    const ext = path.extname(file).toLowerCase();
    const head = { "content-type": MIME[ext] || "application/octet-stream", "cache-control": /\.(jpg|jpeg|png|webp)$/.test(ext) ? "max-age=86400" : "no-cache", "accept-ranges": "bytes" };
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || ""); // videos are read in pieces by the phone
    if (m && (m[1] || m[2])) {
      const a = m[1] ? Number(m[1]) : Math.max(0, st.size - Number(m[2])), b = m[1] && m[2] ? Math.min(Number(m[2]), st.size - 1) : st.size - 1;
      if (a > b || a >= st.size) { res.writeHead(416, { "content-range": `bytes */${st.size}` }); res.end(); return; }
      res.writeHead(206, { ...head, "content-range": `bytes ${a}-${b}/${st.size}`, "content-length": b - a + 1 });
      if (req.method === "HEAD") return res.end();
      fs.createReadStream(file, { start: a, end: b }).pipe(res); return;
    }
    // the phone asks "did it change?": same file -> 304, nothing to download (the app opens much faster on 5G)
    const etag = `"${st.size.toString(36)}-${Math.round(st.mtimeMs).toString(36)}"`;
    head.etag = etag;
    if (req.headers["if-none-match"] === etag) { res.writeHead(304, head); res.end(); return; }
    // text files are sent compressed: index.html goes from 2.7 MB to about 0.4 MB
    if (/\.(html|js|json|webmanifest|txt|css|svg)$/.test(ext) && /\bgzip\b/.test(req.headers["accept-encoding"] || "")) {
      gzipOf(file, st, (z) => {
        if (!z) { res.writeHead(200, { ...head, "content-length": st.size }); if (req.method === "HEAD") return res.end(); fs.createReadStream(file).pipe(res); return; }
        res.writeHead(200, { ...head, "content-encoding": "gzip", vary: "Accept-Encoding", "content-length": z.length });
        res.end(req.method === "HEAD" ? undefined : z);
      });
      return;
    }
    res.writeHead(200, { ...head, "content-length": st.size });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(file).pipe(res);
  });
});
function listen(tries = 0) {
  server.once("error", async (e) => {
    if (e.code === "EADDRINUSE" && tries < 3) { // an older copy is running: ask it to stop, then take its place
      try { await fetch(`http://127.0.0.1:${PORT}/api/quit`); } catch {}
      setTimeout(() => listen(tries + 1), 1500);
    } else { log("serveur: " + e.message); process.exit(1); }
  });
  server.listen(PORT, "0.0.0.0", () => log(`Panier futé : http://localhost:${PORT}`));
}
listen();

// ---------- the weekly robot (same steps as the GitHub workflow) ----------
// compressed copies kept in memory until the file changes
const GZ = new Map();
function gzipOf(file, st, done) {
  const k = file, c = GZ.get(k);
  if (c && c.m === st.mtimeMs && c.s === st.size) return done(c.z);
  fs.readFile(file, (e, b) => { if (e) return done(null); zlib.gzip(b, { level: 6 }, (e2, z) => { if (e2) return done(null); if (GZ.size > 300) GZ.clear(); GZ.set(k, { m: st.mtimeMs, s: st.size, z }); done(z); }); });
}
const state = { running: false, last: null, lastOk: null, step: "", next: "" };
const torontoNow = () => new Date(new Date().toLocaleString("en-US", { timeZone: "America/Toronto" }));
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
function thisWeek() { const d = torontoNow(); d.setDate(d.getDate() - ((d.getDay() + 3) % 7)); return ymd(d); } // the Thursday the flyers start
const readJson = (p) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8")); } catch { return null; } };
const fresh = (p, wk) => { const j = readJson(p); return !!j && String(j.date || j.made || "").slice(0, 10) >= wk; };

function run(args, env = {}) {
  return new Promise((ok) => {
    state.step = args.join(" ");
    log("→ node " + state.step);
    const p = spawn(process.execPath, args, { cwd: ROOT, env: { ...process.env, ...env }, windowsHide: true });
    p.stdout.on("data", (b) => { try { fs.appendFileSync(LOG, b); } catch {} });
    p.stderr.on("data", (b) => { try { fs.appendFileSync(LOG, b); } catch {} });
    p.on("close", (code) => { log(`← fin (${code})`); ok(code === 0); });
  });
}
async function runWeek(force) {
  if (state.running) return;
  state.running = true; state.last = new Date().toISOString();
  const wk = thisWeek();
  try {
    let ok = await run(["robot/circulaires.mjs", `--out=${ROOT}`, "--backfill=2", ...(force ? ["--force"] : [])], { OCR_KEEP_DIR: path.join(ROOT, "data", "sans-format") });
    if (force || !fresh("data/reg/latest.json", wk)) await run(["robot/historique.mjs", `--out=${ROOT}`]);
    if (force || !fresh("data/costco/latest.json", wk)) {
      try {
        const r = await fetch("https://www.costco.ca/coupons.html?langId=-25", { headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", "accept-language": "fr-CA,fr;q=0.9" } });
        const page = path.join(ROOT, "data", "costco-page.html");
        fs.writeFileSync(page, r.ok ? await r.text() : "");
        await run(["robot/costco.mjs", `--out=${ROOT}`, `--page=${page}`]);
      } catch (e) { log("costco: " + e.message); }
    }
    const reg = readJson("data/regions.json");
    ok = !!(reg && reg.week === wk && reg.mtl); // this week's Montreal flyers really read, not last week's file
    if (ok) state.lastOk = new Date().toISOString();
    log(ok ? `Semaine du ${wk} : circulaires prêtes` : "Circulaires pas prêtes : nouvel essai dans 3 heures");
  } catch (e) { log("robot: " + e.message); }
  state.running = false; state.step = "";
}
// every 30 minutes: is this week's flyer read? (new flyers come out Thursday; first try Thursday 8 h)
let lastTry = 0;
setInterval(check, 30 * 60 * 1000);
setTimeout(check, 60 * 1000);
function check() {
  const reg = readJson("data/regions.json"), wk = thisWeek(), now = torontoNow();
  const done = reg && reg.week === wk && reg.complete;
  state.next = done ? "semaine prête" : "à faire";
  if (done || state.running) return;
  if (now.getDay() === 4 && now.getHours() < 8) return;
  if (Date.now() - lastTry < 3 * 3600 * 1000) return;
  lastTry = Date.now();
  runWeek(false);
}
