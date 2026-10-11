'use strict';
/*
 * TWD watch log — auth gate + static file server (zero dependencies).
 * Session: stateless HMAC-signed cookie, 30 days.
 * Unauthenticated GETs (except public assets) receive the themed login page
 * as a 401. POST /login validates the password (scrypt) and sets the cookie.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, 'site');
const PORT = 80;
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

let fails = 0;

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
  const h = crypto.scryptSync(String(pw), SALT, 64);
  return crypto.timingSafeEqual(h, PW_HASH);
}

function serve(res, code, body, type, headers) {
  const h = Object.assign({ 'Content-Type': type }, headers || {});
  res.writeHead(code, h);
  res.end(body);
}

function sendFile(req, res) {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { p = '/'; }
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(ROOT, p));
  if (!file.startsWith(ROOT + path.sep)) {
    serve(res, 404, 'not found', 'text/plain');
    return;
  }
  fs.readFile(file, (err, buf) => {
    if (err) { serve(res, 404, 'not found', 'text/plain'); return; }
    const ext = path.extname(file).toLowerCase();
    const cc = (ext === '.html' || ext === '.webmanifest') ? 'no-store' : 'public, max-age=86400';
    serve(res, 200, buf, MIME[ext] || 'application/octet-stream', { 'Cache-Control': cc });
  });
}

function handleLogin(req, res) {
  let body = '';
  req.on('data', c => { body += c; if (body.length > 1024) req.destroy(); });
  req.on('end', () => {
    let pw = '';
    try { pw = String(JSON.parse(body || '{}').password || ''); } catch (e) { /* ignore */ }
    if (checkPassword(pw)) {
      fails = 0;
      const cookie = makeCookie();
      serve(res, 200, '{"ok":true}', 'application/json', {
        'Set-Cookie': 'twd_session=' + cookie + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + (SESSION_MS / 1000) + '; Secure',
        'Cache-Control': 'no-store',
      });
    } else {
      fails++;
      const delay = fails > 20 ? 5000 : 500;
      setTimeout(() => serve(res, 401, '{"ok":false}', 'application/json', { 'Cache-Control': 'no-store' }), delay);
    }
  });
}

const LOGIN_PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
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
body::before{content:"";position:fixed;inset:0;pointer-events:none;opacity:.085;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")}
::selection{background:var(--accent);color:var(--on-accent)}
.gate{position:relative;z-index:1;width:100%;max-width:330px;display:flex;flex-direction:column;align-items:center}
.logmark{display:inline-grid;place-items:center;width:36px;height:36px;border:1px solid var(--rule-strong);border-radius:2px;color:var(--accent);font-family:'Staatliches';font-size:14px;letter-spacing:.08em;margin-bottom:16px}
h1{margin:0;font-family:'Staatliches';font-weight:400;font-size:34px;line-height:.95;letter-spacing:.02em;text-transform:uppercase;color:var(--ink);text-align:center}
.sub{margin:8px 0 28px;color:var(--ink-dim);font-size:12px;letter-spacing:.04em}
.panel{width:100%;border:1px solid var(--rule-strong);background:var(--paper);padding:20px 18px 18px;border-radius:2px}
.lbl{display:block;font-size:10px;letter-spacing:.16em;text-transform:uppercase;color:var(--ink-dim);margin-bottom:9px}
input{width:100%;background:transparent;border:0;border-bottom:1px solid var(--rule-strong);color:var(--ink);font-size:16px;padding:8px 0 9px;outline:none;border-radius:0;caret-color:var(--accent)}
input:focus{border-bottom-color:var(--accent)}
.err{color:var(--accent);font-size:11px;margin-top:10px;min-height:16px}
button{width:100%;margin-top:14px;background:var(--accent);color:var(--on-accent);border:0;border-radius:2px;padding:13px;font-family:'Staatliches';font-size:15px;letter-spacing:.14em;text-transform:uppercase;cursor:pointer}
button:active{background:var(--accent-deep)}
.foot{margin-top:24px;color:var(--ink-faint);font-size:10px;letter-spacing:.05em}
</style>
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

http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/login' && req.method === 'POST') { handleLogin(req, res); return; }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    serve(res, 405, 'method not allowed', 'text/plain');
    return;
  }
  const cookieHdr = req.headers.cookie || '';
  const pair = cookieHdr.split(';').map(s => s.trim()).find(s => s.startsWith('twd_session='));
  const token = pair ? pair.slice('twd_session='.length) : '';
  const isPublic = PUBLIC.some(p => u.pathname.startsWith(p));
  if (isPublic || validCookie(token)) { sendFile(req, res); return; }
  serve(res, 401, LOGIN_PAGE, 'text/html; charset=utf-8', { 'Cache-Control': 'no-store' });
}).listen(PORT, () => console.log('twd auth gate on :' + PORT));
