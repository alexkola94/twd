'use strict';
/*
 * TWD watch log: static file server (zero dependencies).
 * The site is public since 2026-12-11 (owner decision): there is no login.
 * Watch progress lives only in the visitor's browser (localStorage + IndexedDB)
 * and moves between devices with the in-page backup export/import.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, 'site');
const PORT = Number(process.env.PORT) || 80;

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

/* Decode and normalise the request path before it touches the file system.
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

function handler(req, res) {
  const p = safePath(req.url);
  if (p === null) { serve(res, 400, 'bad request', 'text/plain'); return; }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    serve(res, 405, 'method not allowed', 'text/plain', { Allow: 'GET, HEAD' });
    return;
  }
  sendFile(p, res);
}

if (require.main === module) {
  http.createServer(handler).listen(PORT, () => console.log('twd static server on :' + PORT));
}

module.exports = { handler, safePath };
