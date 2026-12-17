/* CareGrid server: serves the web app and (optionally) acts as the sync server for a team.
   Run it on a laptop, an office PC, a NAS that runs Docker/Node, or a small cloud VM:
     node server/server.js                    -> http://localhost:8790
   Environment:
     PORT=8790
     SYNC_TOKEN=<long random word>   required for /api/sync (phones enter the same token)
     DATA_DIR=./data                 where synced records are kept (records.jsonl, append-only)
   No npm packages needed. Records: newest rev wins, ties by updatedAt (same rule as the app). */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..', 'www');
const PORT = +process.env.PORT || 8790;
const TOKEN = process.env.SYNC_TOKEN || '';
const DATA = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
const LOG = path.join(DATA, 'records.jsonl');
const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2'};

/* ---------- record store: every accepted record gets a server sequence number ---------- */
const records = new Map(); // id -> {seq, rec}
let seq = 0;
function better(a, b) { return !b || a.rev > b.rev || (a.rev === b.rev && String(a.updatedAt) > String(b.updatedAt)); }
if (fs.existsSync(LOG)) {
  for (const line of fs.readFileSync(LOG, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { const x = JSON.parse(line); seq = Math.max(seq, x.seq); const cur = records.get(x.rec.id); if (!cur || better(x.rec, cur.rec)) records.set(x.rec.id, x); } catch (e) { /* skip a torn last line */ }
  }
}
function accept(list, device) {
  const lines = [];
  for (const r of list) {
    if (!r || typeof r.id !== 'string' || typeof r.col !== 'string' || !(r.rev >= 1)) continue;
    const cur = records.get(r.id);
    if (cur && !better(r, cur.rec)) continue;
    const x = {seq: ++seq, at: new Date().toISOString(), from: device, rec: r};
    records.set(r.id, x); lines.push(JSON.stringify(x));
  }
  if (lines.length) { fs.mkdirSync(DATA, {recursive: true}); fs.appendFileSync(LOG, lines.join('\n') + '\n'); }
  return lines.length;
}

function send(res, code, body, type) {
  res.writeHead(code, {'Content-Type': type || 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization'});
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
const sameToken = (t) => TOKEN && t && t.length === TOKEN.length && crypto.timingSafeEqual(Buffer.from(t), Buffer.from(TOKEN));

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'OPTIONS') return send(res, 204, '');
  if (url.pathname === '/api/sync') {
    if (!TOKEN) return send(res, 503, {error: 'Set SYNC_TOKEN on the server to turn on sync.'});
    if (!sameToken((req.headers.authorization || '').replace(/^Bearer /, ''))) return send(res, 401, {error: 'bad token'});
    if (req.method !== 'POST') return send(res, 405, {error: 'POST only'});
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 50e6) req.destroy(); });
    req.on('end', () => {
      let j;
      try { j = JSON.parse(body || '{}'); } catch (e) { return send(res, 400, {error: 'bad json'}); }
      const since = +j.since || 0;
      const got = accept(Array.isArray(j.changes) ? j.changes : [], String(j.device || ''));
      const out = [...records.values()].filter((x) => x.seq > since && x.from !== j.device).map((x) => x.rec);
      send(res, 200, {accepted: got, cursor: seq, records: out});
    });
    return;
  }
  if (url.pathname === '/api/health') return send(res, 200, {ok: true, records: records.size, sync: !!TOKEN});
  // static files
  let p = decodeURIComponent(url.pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(ROOT, path.normalize(p));
  if (!file.startsWith(ROOT)) return send(res, 403, 'no', 'text/plain');
  fs.readFile(file, (err, buf) => {
    if (err) return send(res, 404, 'Not found', 'text/plain');
    send(res, 200, buf, TYPES[path.extname(file)] || 'application/octet-stream');
  });
});
server.listen(PORT, () => {
  console.log(`CareGrid: http://localhost:${PORT}`);
  for (const ifs of Object.values(require('os').networkInterfaces())) for (const i of ifs || []) if (i.family === 'IPv4' && !i.internal) console.log(`   on this network: http://${i.address}:${PORT}`);
  console.log(TOKEN ? 'Sync is ON (data in ' + DATA + ')' : 'Sync is OFF. Set SYNC_TOKEN to turn it on.');
});
