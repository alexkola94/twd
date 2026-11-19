'use strict';
/*
 * TWD watch log — auth gate + static file server (zero dependencies).
 * Session: stateless HMAC-signed cookie, 30 days.
 * Unauthenticated GETs (except public assets) receive the themed login page
 * as a 401. POST /login validates the password (async scrypt) and sets the cookie.
 * Failed logins are limited per client IP (429 + Retry-After).
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const net = require('net');

const ROOT = path.join(__dirname, 'site');
const PORT = Number(process.env.PORT) || 80;
const USER = (process.env.TWD_USER || 'alex').trim();
const SALT = Buffer.from(process.env.TWD_SALT || '', 'hex');
const PW_HASH = Buffer.from(process.env.TWD_PW_HASH || '', 'hex');
const SECRET = (process.env.TWD_COOKIE_SECRET || '').trim();
const SESSION_MS = 30 * 24 * 3600 * 1000;

if (!SALT.length || !PW_HASH.length || !SECRET) {
  console.error('twd: missing auth config (TWD_SALT / TWD_PW_HASH / TWD_COOKIE_SECRET)');
  process.exit(1);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

/* assets the login page + PWA install need without a session */
const PUBLIC = ['/fonts/', '/icon-', '/manifest.webmanifest'];

/* Failed-login limits per client IP. Only failures count. */
const FAIL_LIMITS = [
  { windowMs: 15 * 60 * 1000, max: 5 },
  { windowMs: 60 * 1000, max: 3 },
];
const MAX_TRACKED_IPS = 10000;
const failures = new Map(); // ip -> timestamps of failed logins
const inFlight = new Map(); // ip -> password checks running now (stops parallel bursts)
const MAX_IN_FLIGHT = 2;

/* Caddy on the Docker bridge (or a local curl) is the only trusted proxy; it
   replaces any client X-Forwarded-For, so the rightmost entry is the client. */
function trustedHop(address) {
  const ip = String(address || '').replace(/^::ffff:/, '');
  return ip === '127.0.0.1' || ip === '::1' || /^172\.18\.\d{1,3}\.\d{1,3}$/.test(ip);
}
function clientIp(req) {
  const socket = String((req.socket && req.socket.remoteAddress) || '');
  if (trustedHop(socket)) {
    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',').pop().trim();
    if (net.isIP(forwarded)) return forwarded;
  }
  return socket.replace(/^::ffff:/, '') || 'unknown';
}

/* Seconds until this IP may try again, or 0 when it is not limited. */
function retryAfter(ip, now = Date.now()) {
  const list = (failures.get(ip) || []).filter(t => now - t < FAIL_LIMITS[0].windowMs);
  if (list.length) failures.set(ip, list); else failures.delete(ip);
  let wait = 0;
  for (const { windowMs, max } of FAIL_LIMITS) {
    const recent = list.filter(t => now - t < windowMs);
    if (recent.length >= max) wait = Math.max(wait, recent[recent.length - max] + windowMs - now);
  }
  return wait > 0 ? Math.ceil(wait / 1000) : 0;
}
function recordFailure(ip, now = Date.now()) {
  const list = failures.get(ip) || [];
  failures.delete(ip);
  while (failures.size >= MAX_TRACKED_IPS) failures.delete(failures.keys().next().value);
  list.push(now);
  failures.set(ip, list);
}

/* Decode and normalise the request path BEFORE any access decision.
   Returns null for anything ambiguous: encoded slashes, backslashes, NUL,
   dot segments or bad percent-encoding. */
function safePath(rawUrl) {
  const raw = String(rawUrl || '').split(/[?#]/)[0];
  if (!raw.startsWith('/') || /%2f|%5c|%00/i.test(raw)) return null;
  let p;
  try { p = decodeURIComponent(raw); } catch { return null; }
  if (/[\\\0]/.test(p)) return null;
  if (p.split('/').some(seg => seg === '..' || seg === '.')) return null;
  return path.posix.normalize(p);
}

function sign(token) {
  return crypto.createHmac('sha256', SECRET).update(token).digest('hex');
}

function makeCookie() {
  const exp = Date.now() + SESSION_MS;
  const token = USER + '|' + exp;
  return token + '.' + sign(token);
}

function validCookie(c) {
  if (!c) return false;
  const i = c.lastIndexOf('.');
  if (i < 1) return false;
  const token = c.slice(0, i), sig = c.slice(i + 1);
  const good = sign(token);
  if (sig.length !== good.length) return false;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return false;
  const parts = token.split('|');
  return parts[0] === USER && Number(parts[1]) > Date.now();
}

function checkPassword(pw) {
  return new Promise((resolve) => {
    crypto.scrypt(String(pw), SALT, 64, (err, h) => {
      resolve(!err && h.length === PW_HASH.length && crypto.timingSafeEqual(h, PW_HASH));
    });
  });
}

function serve(res, code, body, type, headers) {
  const h = Object.assign({ 'Content-Type': type }, headers || {});
  res.writeHead(code, h);
  res.end(body);
}

function sendFile(p, res) {
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(ROOT, p));
  if (!file.startsWith(ROOT + path.sep)) {
    serve(res, 404, 'not found', 'text/plain');
    return;
  }
  fs.readFile(file, (err, buf) => {
    if (err) { serve(res, 404, 'not found', 'text/plain'); return; }
    const ext = path.extname(file).toLowerCase();
    const fresh = ext === '.html' || ext === '.webmanifest' || p === '/version.json';
    const cc = fresh ? 'no-store' : 'public, max-age=86400';
    serve(res, 200, buf, MIME[ext] || 'application/octet-stream', { 'Cache-Control': cc });
  });
}

function handleLogin(req, res) {
  const ip = clientIp(req);
  const wait = retryAfter(ip) || ((inFlight.get(ip) || 0) >= MAX_IN_FLIGHT ? 1 : 0);
  if (wait) {
    req.resume();
    serve(res, 429, '{"ok":false}', 'application/json', { 'Retry-After': String(wait), 'Cache-Control': 'no-store' });
    return;
  }
  inFlight.set(ip, (inFlight.get(ip) || 0) + 1);
  res.on('close', () => {
    const n = (inFlight.get(ip) || 1) - 1;
    if (n > 0) inFlight.set(ip, n); else inFlight.delete(ip);
  });
  let body = '';
  req.on('data', c => { body += c; if (body.length > 1024) req.destroy(); });
  req.on('end', async () => {
    let pw = '';
    try { pw = String(JSON.parse(body || '{}').password || ''); } catch (e) { /* ignore */ }
    if (await checkPassword(pw)) {
      const cookie = makeCookie();
      serve(res, 200, '{"ok":true}', 'application/json', {
        'Set-Cookie': 'twd_session=' + cookie + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + (SESSION_MS / 1000) + '; Secure',
        'Cache-Control': 'no-store',
      });
    } else {
      recordFailure(ip);
      console.log('twd login-failed ip=' + ip);
      serve(res, 401, '{"ok":false}', 'application/json', { 'Cache-Control': 'no-store' });
    }
  });
}

const LOGIN_PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#16120e">
<title>Log in · TWD Watch Log</title>
<link rel="icon" href="/icon-192.png">
<style>
@font-face{font-family:'Staatliches';src:url('/fonts/staatliches-latin-400-normal.woff2') format('woff2');font-weight:400;font-style:normal;font-display:swap}
@font-face{font-family:'Public Sans';src:url('/fonts/public-sans-latin-400-normal.woff2') format('woff2');font-weight:400;font-style:normal;font-display:swap}
@font-face{font-family:'Public Sans';src:url('/fonts/public-sans-latin-600-normal.woff2') format('woff2');font-weight:600;font-style:normal;font-display:swap}
:root{--bg:#16120e;--paper:#1c1712;--ink:#e8e1d5;--ink-dim:#a69b8c;--ink-faint:#83786a;--rule:#332a21;--rule-strong:#4b4033;--accent:#a84a31;--accent-deep:#7e3a28;--on-accent:#f7f0e6}
*{box-sizing:border-box}
html,body{height:100%}
body{margin:0;background:var(--bg);color:var(--ink);font-family:'Public Sans',-apple-system,BlinkMacSystemFont,sans-serif;-webkit-font-smoothing:antialiased;min-height:100vh;min-height:100svh;display:flex;align-items:center;justify-content:center;padding:24px}
body::after{content:"";position:fixed;inset:-10% -40%;pointer-events:none;background:radial-gradient(ellipse 34% 26% at 26% 62%,rgba(232,225,213,.075),transparent 70%),radial-gradient(ellipse 30% 22% at 72% 34%,rgba(168,74,49,.06),transparent 70%),radial-gradient(ellipse 40% 20% at 58% 84%,rgba(232,225,213,.05),transparent 70%)}
@keyframes fog{from{transform:translate3d(-9%,0,0)}to{transform:translate3d(9%,2%,0)}}
@keyframes grain{0%{transform:translate3d(0,0,0)}12.5%{transform:translate3d(-28px,14px,0)}25%{transform:translate3d(18px,-34px,0)}37.5%{transform:translate3d(-12px,30px,0)}50%{transform:translate3d(26px,-8px,0)}62.5%{transform:translate3d(-34px,-22px,0)}75%{transform:translate3d(8px,36px,0)}87.5%{transform:translate3d(-20px,-30px,0)}}
@media (prefers-reduced-motion:no-preference){body::after{animation:fog 48s ease-in-out infinite alternate}body::before{animation:grain 1s steps(1,end) infinite}}
body::before{content:"";position:fixed;inset:-80px;pointer-events:none;opacity:.085;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")}
::selection{background:var(--accent);color:var(--on-accent)}
.gate{position:relative;z-index:1;width:100%;max-width:330px;display:flex;flex-direction:column;align-items:center}
.logmark{display:inline-grid;place-items:center;width:36px;height:36px;border:1px solid var(--rule-strong);border-radius:2px;color:var(--accent);font-family:'Staatliches';font-size:14px;letter-spacing:.08em;margin-bottom:16px}
h1{margin:0;font-family:'Staatliches';font-weight:400;font-size:34px;line-height:.95;letter-spacing:.02em;text-transform:uppercase;color:var(--ink);text-align:center}
.sub{margin:8px 0 28px;color:var(--ink-dim);font-size:12px;letter-spacing:.04em}
.panel{width:100%;border:1px solid var(--rule-strong);background:var(--paper);padding:20px 18px 18px;border-radius:2px}
.lbl{display:block;font-size:10px;letter-spacing:.16em;text-transform:uppercase;color:var(--ink-dim);margin-bottom:9px}
input{width:100%;background:transparent;border:0;border-bottom:1px solid var(--rule-strong);color:var(--ink);font-size:16px;min-height:44px;padding:8px 0 9px;outline:none;border-radius:0;caret-color:var(--accent)}
input:focus{border-bottom-color:var(--accent)}
.err{color:var(--accent);font-size:11px;margin-top:10px;min-height:16px}
button{width:100%;margin-top:14px;background:var(--accent);color:var(--on-accent);border:0;border-radius:2px;padding:13px;font-family:'Staatliches';font-size:15px;letter-spacing:.14em;text-transform:uppercase;cursor:pointer}
button:active{background:var(--accent-deep)}
.foot{margin-top:24px;color:var(--ink-faint);font-size:10px;letter-spacing:.05em}
</style>
<script src="/m.js" defer></script>
</head>
<body>
<div class="gate">
  <div class="logmark">TWD</div>
  <h1>The Walking <br>Dead</h1>
  <div class="sub">watch log · private</div>
  <form class="panel" id="f" autocomplete="off">
    <label class="lbl" for="pw">Password</label>
    <input id="pw" type="password" autocomplete="current-password" autofocus>
    <div class="err" id="err"></div>
    <button type="submit">Enter the log</button>
  </form>
  <div class="foot">private record · no account</div>
</div>
<script>
var f=document.getElementById('f'),pw=document.getElementById('pw'),err=document.getElementById('err');
f.onsubmit=function(e){e.preventDefault();err.textContent='';
 fetch('/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:pw.value})})
  .then(function(r){ if(r.ok){location.href='/';return;} err.textContent='Wrong password.'; pw.value=''; pw.focus(); })
  .catch(function(){err.textContent='Cannot reach the server.';});
};
</script>
</body></html>`;

function handler(req, res) {
  const p = safePath(req.url);
  if (p === null) { serve(res, 400, 'bad request', 'text/plain'); return; }
  if (p === '/login' && req.method === 'POST') { handleLogin(req, res); return; }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    serve(res, 405, 'method not allowed', 'text/plain');
    return;
  }
  const cookieHdr = req.headers.cookie || '';
  const pair = cookieHdr.split(';').map(s => s.trim()).find(s => s.startsWith('twd_session='));
  const token = pair ? pair.slice('twd_session='.length) : '';
  const isPublic = PUBLIC.some(prefix => p.startsWith(prefix));
  if (isPublic || validCookie(token)) { sendFile(p, res); return; }
  serve(res, 401, LOGIN_PAGE, 'text/html; charset=utf-8', { 'Cache-Control': 'no-store' });
}

if (require.main === module) {
  http.createServer(handler).listen(PORT, () => console.log('twd auth gate on :' + PORT));
}

module.exports = { handler, safePath, clientIp, retryAfter, recordFailure };
