/* CareGrid server: serves the web app, keeps the master copy of the data, and runs the NAS admin page.
   Run it on a NAS (Docker), a laptop, an office PC or a small cloud VM:
     node server/server.js                    -> http://localhost:8790   (admin page: /admin/)
   Environment:
     PORT=8790
     SYNC_TOKEN=<long random word>   the team token: staff and volunteer phones (sees everything except shops' credit books and orders)
     ADMIN_TOKEN=<another long word> turns on the admin page /admin/ (devices, backups, local AI, logs)
     DATA_DIR=./data                 records.jsonl (append-only), devices.json, admin.json, snapshots/
     LIMITED_TOKENS=t1,t2            old shared upload-only tokens for shop / family phones (prefer one token per phone, from /admin/)
     KEEP_DAYS=30                    daily compressed snapshots kept in DATA_DIR/snapshots (on a NAS, also use its own snapshots)
     OLLAMA_URL=http://host:11434    local AI (can also be set on the admin page); MODEL=qwen2.5vl:7b
   Phones other than the team's get their own token, either made on the admin page or by joining:
     a family, shop, department or clinic (doctor / ANM) phone asks to join (POST /api/join), a volunteer (team app) or the admin approves,
     and the phone collects its token (GET /api/join/<id>?s=<secret>). Each such phone only sends and receives its own
     kinds of record (rules in www/js/community.js).
   No npm packages needed. Records: newest rev wins, ties by updatedAt (same rule as the app). */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const CM = require('../www/js/community.js');
const AI = require('./ai.js');
const EA = require('../www/js/envaccess.js');
const AS = require('../www/js/assess.js');
const FOOD_SELLERS = Object.keys(require('../www/js/food.js').SHOPS);

const ROOT = path.join(__dirname, '..', 'www');
const PORT = +process.env.PORT || 8790;
const TOKEN = process.env.SYNC_TOKEN || '';
const ADMIN = process.env.ADMIN_TOKEN || '';
const LIMITED = (process.env.LIMITED_TOKENS || '').split(',').map((x) => x.trim()).filter((x) => x.length >= 16);
const DATA = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
const LOG = path.join(DATA, 'records.jsonl');
const DEVICES = path.join(DATA, 'devices.json');
const SETTINGS = path.join(DATA, 'admin.json');
const SNAPS = path.join(DATA, 'snapshots');
const STARTED = new Date();
const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2'};

/* ---------- log for the admin page (last 300 lines, also printed) ---------- */
const logs = [];
function log(msg) { const line = new Date().toISOString().slice(0, 19).replace('T', ' ') + '  ' + msg; logs.push(line); if (logs.length > 300) logs.shift(); console.log(line); }

/* ---------- record store: every accepted record gets a server sequence number ---------- */
const records = new Map(); // id -> {seq, at, from, rec}
let seq = 0;
function better(a, b) { return !b || a.rev > b.rev || (a.rev === b.rev && String(a.updatedAt) > String(b.updatedAt)); }
if (fs.existsSync(LOG)) {
  for (const line of fs.readFileSync(LOG, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { const x = JSON.parse(line); seq = Math.max(seq, x.seq); const cur = records.get(x.rec.id); if (!cur || better(x.rec, cur.rec)) records.set(x.rec.id, x); } catch (e) { /* skip a torn last line */ }
  }
}
/** Store records sent by a phone with this scope. Returns how many were kept. */
function accept(list, device, scope) {
  const lines = [], kept = [];
  for (const r0 of list) {
    if (!r0 || typeof r0.id !== 'string' || typeof r0.col !== 'string' || !(r0.rev >= 1)) continue;
    const cur = records.get(r0.id);
    // a facility visit of a person with a CareGrid card: link it to the family so their phone gets the prescription
    if (r0 && r0.col === 'opd' && r0.personId && !r0.familyId) { const pe = records.get(r0.personId); if (pe && pe.rec.col === 'people' && pe.rec.familyId) r0.familyId = pe.rec.familyId; }
    let r = CM.writable(scope, r0, cur || null, device);
    // environmental readings: only staff the admin authorised; grants are set only here (admin page)
    if (r && scope.mode === 'team' && device !== 'nas') r = EA.checkTeamWrite(r, cur ? cur.rec : null, getRec, new Date().toISOString().slice(0, 10));
    if (!r || (cur && !better(r, cur.rec))) continue;
    const x = {seq: ++seq, at: new Date().toISOString(), from: device, rec: r};
    records.set(r.id, x); lines.push(JSON.stringify(x)); kept.push(r);
  }
  if (lines.length) { fs.mkdirSync(DATA, {recursive: true}); fs.appendFileSync(LOG, lines.join('\n') + '\n'); }
  if (scope.mode === 'team') for (const r of kept) if (r.col === 'joins') settleJoin(r);
  return kept.length;
}
const SERVER = {mode: 'team'};
function saveAsServer(rec) { return accept([rec], 'nas', SERVER); }

/* ---------- phones: one token each (stored hashed), and joins waiting for approval ---------- */
const hash = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
let dev = {devices: [], pickups: {}};
try { if (fs.existsSync(DEVICES)) dev = Object.assign(dev, JSON.parse(fs.readFileSync(DEVICES, 'utf8'))); } catch (e) { log('devices.json unreadable: ' + e.message); }
let devDirty = false;
function saveDevices(now) { devDirty = true; if (now) flushDevices(); }
function flushDevices() { if (!devDirty) return; fs.mkdirSync(DATA, {recursive: true}); fs.writeFileSync(DEVICES + '.tmp', JSON.stringify(dev, null, 1)); fs.renameSync(DEVICES + '.tmp', DEVICES); devDirty = false; }
setInterval(flushDevices, 30e3).unref();

function newDevice(o) {
  const token = 'cgd_' + crypto.randomBytes(24).toString('base64url');
  const d = {id: 'dv_' + crypto.randomBytes(6).toString('hex'), name: String(o.name || '').slice(0, 80), mode: o.mode, familyId: o.familyId || null, shopId: o.shopId || null, facilityId: o.facilityId || null,
    agency: o.agency || null, grids: Array.isArray(o.grids) && o.grids.length ? o.grids : null, hash: hash(token), created: new Date().toISOString(), lastSeen: null, syncs: 0, revoked: false, joinId: o.joinId || null};
  dev.devices.push(d); saveDevices(true);
  log('New ' + d.mode + ' device: ' + d.name + ' (' + d.id + ')');
  return {device: d, token};
}
function scopeOf(d) { return {mode: d.mode, familyId: d.familyId, shopId: d.shopId, agency: d.agency, facilityId: d.facilityId, gridCodes: d.mode === 'team' && Array.isArray(d.grids) && d.grids.length ? d.grids : null}; }
const getRec = (id) => { const x = records.get(id); return x ? x.rec : null; };
/** A team phone's grids: those on its own token (enforced; grid codes), narrowed to what the phone asks for (asked = grid ids, or null for all). null = all grids. */
function teamGrids(scope, asked) {
  let set = null;
  if (scope.gridCodes) { const want = scope.gridCodes.map((c) => String(c).toUpperCase()); set = [...records.values()].map((x) => x.rec).filter((r) => r.col === 'grids' && !r.deleted && (want.includes(String(r.code || '').toUpperCase()) || want.includes(String(r.id).toUpperCase()))).map((r) => r.id); }
  if (Array.isArray(asked)) { const a = asked.map(String).slice(0, 200); set = set ? set.filter((x) => a.includes(x)) : a; }
  return set;
}

/** A team phone (or the admin) approved or rejected a join: issue the token for the phone to collect. */
function settleJoin(j) {
  const p = dev.pickups[j.id];
  if (!p || p.done) return;
  if (j.status === 'rejected') { p.status = 'rejected'; p.reason = j.reason || ''; p.done = true; saveDevices(true); return; }
  if (j.status !== 'approved' || j.issued) return;
  const scope = {mode: j.mode, familyId: j.mode === 'family' ? j.familyId : null, shopId: j.mode === 'shop' ? j.shopId : null, agency: j.mode === 'agency' ? j.agency : null, facilityId: j.mode === 'clinic' ? j.facilityId : null};
  if ((scope.mode === 'family' && !scope.familyId) || (scope.mode === 'shop' && !scope.shopId) || (scope.mode === 'agency' && !CM.AGENCIES[scope.agency]) || (scope.mode === 'clinic' && !scope.facilityId)) return log('Join ' + j.id + ' approved without a family / shop / department: not issued');
  const {device, token} = newDevice(Object.assign({name: (j.name || '') + (j.phone ? ' · ' + j.phone : ''), joinId: j.id}, scope));
  Object.assign(p, {status: 'approved', token, scope, until: Date.now() + 7 * 864e5, done: true}); saveDevices(true);
  saveAsServer(Object.assign({}, j, {issued: true, deviceId: device.id, rev: (+j.rev || 1) + 1, updatedAt: new Date().toISOString()}));
}
const joinTimes = [];

function auth(req) {
  const tok = (req.headers.authorization || '').replace(/^Bearer /, '');
  if (!tok) return null;
  if (TOKEN && eq(tok, TOKEN)) return {scope: {mode: 'team'}};
  if (tok.startsWith('cgd_')) { const h = hash(tok); const d = dev.devices.find((x) => x.hash === h && !x.revoked); return d ? {scope: scopeOf(d), device: d} : null; }
  if (LIMITED.some((x) => eq(tok, x))) return {scope: {mode: 'limited'}};
  return null;
}

/* ---------- http ---------- */
function send(res, code, body, type, extra) {
  res.writeHead(code, Object.assign({'Content-Type': type || 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization'}, extra || {}));
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
function eq(a, b) { return !!a && !!b && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b)); }
function body(req, max, cb) {
  let b = '', big = false;
  req.on('data', (c) => { b += c; if (b.length > max) { big = true; req.destroy(); } });
  req.on('end', () => { if (big) return cb(new Error('too big')); try { cb(null, JSON.parse(b || '{}')); } catch (e) { cb(e); } });
}

function handleSync(req, res, who) {
  if (req.method !== 'POST') return send(res, 405, {error: 'POST only'});
  body(req, 50e6, (err, j) => {
    if (err) return send(res, 400, {error: 'bad json'});
    const since = +j.since || 0, device = String(j.device || '').slice(0, 80);
    const got = accept(Array.isArray(j.changes) ? j.changes : [], device, who.scope);
    const out = [], scope = who.scope.mode === 'team' ? Object.assign({}, who.scope, {grids: teamGrids(who.scope, j.grids)}) : who.scope;
    if (scope.mode !== 'limited') for (const x of records.values()) if (x.seq > since && x.from !== device) { const r = CM.readable(scope, x.rec, getRec); if (r) out.push(r); }
    if (who.device) { who.device.lastSeen = new Date().toISOString(); who.device.syncs++; saveDevices(); }
    send(res, 200, {accepted: got, cursor: seq, records: out});
  });
}

/** A phone asks to join as a family, shop or department. Nothing is returned except where to collect the answer. */
function handleJoin(req, res, url) {
  const m = url.pathname.match(/^\/api\/join\/(jn_[a-f0-9]{16})$/);
  if (m && req.method === 'GET') {
    const p = dev.pickups[m[1]];
    if (!p || !eq(hash(url.searchParams.get('s') || ''), p.secret)) return send(res, 404, {error: 'unknown'});
    if (p.status === 'approved' && p.until < Date.now()) return send(res, 410, {status: 'expired', error: 'Ask to join again.'});
    if (p.status === 'approved' && p.token) { const out = {status: 'approved', token: p.token, scope: p.scope}; p.token = null; p.collected = new Date().toISOString(); saveDevices(true); return send(res, 200, out); }
    return send(res, 200, p.status === 'approved' ? {status: 'approved', collected: true, error: 'Already collected. If this phone lost it, ask to join again.'} : {status: p.status || 'pending', reason: p.reason || ''});
  }
  if (url.pathname !== '/api/join' || req.method !== 'POST') return send(res, 404, {error: 'not found'});
  if (!TOKEN) return send(res, 503, {error: 'This server is not set up for sync yet.'});
  const now = Date.now(); while (joinTimes.length && joinTimes[0] < now - 600e3) joinTimes.shift();
  if (joinTimes.length >= 30) return send(res, 429, {error: 'Too many requests to join. Try again in a few minutes.'});
  body(req, 400e3, (err, j) => {
    if (err) return send(res, 400, {error: 'bad request'});
    const mode = j.mode, s = (x, n) => String(x == null ? '' : x).trim().slice(0, n || 80);
    if (!['family', 'shop', 'agency', 'clinic'].includes(mode)) return send(res, 400, {error: 'mode must be family, shop, agency or clinic'});
    if (!s(j.name) || !/^[0-9 +-]{10,15}$/.test(s(j.phone))) return send(res, 400, {error: 'Give your name and a 10-digit phone number.'});
    const code = s(j.familyCode, 60).replace(/^CG:F:/i, '');
    if (mode === 'family' && !/^[\w-]{4,40}$/.test(code)) return send(res, 400, {error: 'Scan or type the code on your family card.'});
    if (mode === 'agency' && !CM.AGENCIES[j.agency]) return send(res, 400, {error: 'Choose your department.'});
    joinTimes.push(now);
    const id = 'jn_' + crypto.randomBytes(8).toString('hex'), secret = crypto.randomBytes(18).toString('base64url');
    const sh = j.shop || {};
    const rec = {id, col: 'joins', rev: 1, updatedAt: new Date().toISOString(), mode, name: s(j.name), phone: s(j.phone, 15), status: 'pending', requestedOn: new Date().toISOString().slice(0, 10),
      familyId: mode === 'family' ? code : null, agency: mode === 'agency' ? j.agency : null, post: mode === 'agency' || mode === 'clinic' ? s(j.post) : null, facilityName: mode === 'clinic' ? s(j.facilityName) : null, regNo: mode === 'clinic' ? s(j.regNo, 30) : null, note: s(j.note, 300),
      shop: mode === 'shop' ? {name: s(sh.name), kind: FOOD_SELLERS.includes(sh.kind) ? sh.kind : 'grocery', owner: s(sh.owner), lat: +sh.lat || null, lon: +sh.lon || null,
        upi: s(sh.upi, 60), fssai: s(sh.fssai, 20), delivers: !!sh.delivers, hours: s(sh.hours, 40), landmark: s(sh.landmark, 120), photo: /^data:image\/jpeg;base64,/.test(sh.photo || '') ? String(sh.photo).slice(0, 300e3) : null} : null};
    dev.pickups[id] = {secret: hash(secret), status: 'pending', mode, created: now}; saveDevices(true);
    saveAsServer(rec);
    log('Join request: ' + mode + ' · ' + rec.name);
    send(res, 200, {id, secret, status: 'pending'});
  });
}

/* ---------- admin page API (ADMIN_TOKEN) ---------- */
let settings = {ai: {url: process.env.OLLAMA_URL || 'http://localhost:11434', model: process.env.MODEL || 'qwen2.5vl:7b', auto: false, hour: 21},
  env: {openmeteo: false, cpcbKey: '', cpcbCity: '', cpcbStation: '', auto: false, hour: 6}};
try { if (fs.existsSync(SETTINGS)) settings = Object.assign(settings, JSON.parse(fs.readFileSync(SETTINGS, 'utf8'))); } catch (e) { log('admin.json unreadable'); }
const saveSettings = () => { fs.mkdirSync(DATA, {recursive: true}); fs.writeFileSync(SETTINGS, JSON.stringify(settings, null, 1)); };
const ai = {running: false, last: null, pull: null};
settings.env = Object.assign({openmeteo: false, cpcbKey: '', cpcbCity: '', cpcbStation: '', auto: false, hour: 6}, settings.env || {});

/* ---------- environmental data feeds (admin only) ---------- */
const envRun = {running: false, last: null};
const ENV_SCORE = AS.findForm(AS.library(), 'env_measure').score;
async function getJSON(u) { const r = await fetch(u, {signal: AbortSignal.timeout(30e3), headers: {Accept: 'application/json'}}); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }
async function runFeeds(why) {
  if (envRun.running) return;
  envRun.running = true;
  const e = settings.env, out = {at: new Date().toISOString(), why, openmeteo: 0, cpcb: 0, errors: []};
  const grids = [...records.values()].map((x) => x.rec).filter((g) => g.col === 'grids' && !g.deleted && g.centre && isFinite(g.centre.lat) && isFinite(g.centre.lon));
  if (e.openmeteo) for (const g of grids) {
    try { const u = EA.openMeteoUrls(g.centre.lat, g.centre.lon); const v = EA.fromOpenMeteo(await getJSON(u.weather), await getJSON(u.air)); if (v) { saveAsServer(EA.feedRecord('openmeteo', g, v, ENV_SCORE)); out.openmeteo++; } } catch (err) { out.errors.push('Open-Meteo ' + g.code + ': ' + err.message); }
  }
  if (e.cpcbKey && e.cpcbStation) {
    try { const v = EA.fromCpcb(await getJSON(EA.cpcbUrl(e.cpcbKey, e.cpcbCity)), e.cpcbStation); if (v) for (const g of grids) { saveAsServer(EA.feedRecord('cpcb', g, v, ENV_SCORE)); out.cpcb++; } else out.errors.push('CPCB: no PM values for ' + e.cpcbStation); } catch (err) { out.errors.push('CPCB: ' + err.message); }
  }
  envRun.last = out; envRun.running = false;
  log(`Environment feeds (${why}): ${out.openmeteo} Open-Meteo, ${out.cpcb} CPCB reading(s)${out.errors.length ? ' · ' + out.errors.slice(0, 3).join('; ') : ''}`);
}
setInterval(() => {
  const now = new Date(), e = settings.env;
  if (e.auto && now.getHours() === +e.hour && (!envRun.last || envRun.last.at.slice(0, 10) !== now.toISOString().slice(0, 10))) runFeeds('daily');
}, 10 * 60e3).unref();
const envSettingsOut = () => Object.assign({}, settings.env, {cpcbKey: undefined, cpcbKeySet: !!settings.env.cpcbKey});

async function runAI(why) {
  if (ai.running) return;
  ai.running = true; log('AI run started (' + why + ') with ' + settings.ai.model);
  try {
    const list = [...records.values()].map((x) => x.rec);
    const r = await AI.runAll(list, saveAsServer, settings.ai, log);
    ai.last = Object.assign({at: new Date().toISOString(), why}, r);
    log(`AI run done: ${r.meals} meals, ${r.reports} reports, ${r.purchases} bills / food photos${r.stopped ? ' · stopped: ' + r.stopped : ''}`);
  } catch (e) { ai.last = {at: new Date().toISOString(), why, stopped: e.message}; log('AI run failed: ' + e.message); }
  ai.running = false;
}
setInterval(() => {
  const now = new Date();
  if (settings.ai.auto && now.getHours() === +settings.ai.hour && (!ai.last || ai.last.at.slice(0, 10) !== now.toISOString().slice(0, 10))) runAI('nightly');
}, 10 * 60e3).unref();

function dirSize(d) { let n = 0; try { for (const f of fs.readdirSync(d, {withFileTypes: true})) n += f.isDirectory() ? dirSize(path.join(d, f.name)) : fs.statSync(path.join(d, f.name)).size; } catch (e) { /* none */ } return n; }
function status() {
  const by = {};
  for (const x of records.values()) if (!x.rec.deleted) by[x.rec.col] = (by[x.rec.col] || 0) + 1;
  let disk = null;
  try { const s = fs.statfsSync(DATA); disk = {freeGB: Math.round(s.bavail * s.bsize / 1e8) / 10, totalGB: Math.round(s.blocks * s.bsize / 1e8) / 10}; } catch (e) { /* older Node */ }
  const snaps = fs.existsSync(SNAPS) ? fs.readdirSync(SNAPS).filter((f) => /^records-.*\.gz$/.test(f)).sort().reverse().map((f) => ({name: f, kB: Math.round(fs.statSync(path.join(SNAPS, f)).size / 1024)})) : [];
  const pend = [...records.values()].filter((x) => x.rec.col === 'joins' && x.rec.status === 'pending').length;
  const aiTodo = [...records.values()].filter((x) => x.rec.photo && !x.rec.ai && !x.rec.deleted && (x.rec.col === 'meals' || (x.rec.col === 'reports' && x.rec.status === 'new') || (x.rec.col === 'purchases' && !(x.rec.items || []).length))).length;
  return {version: require('../package.json').version, node: process.version, started: STARTED.toISOString(), uptimeH: Math.round((Date.now() - STARTED) / 36e5 * 10) / 10,
    memoryMB: Math.round(process.memoryUsage().rss / 1e6), sync: !!TOKEN, records: records.size, byCollection: by, dataMB: Math.round(dirSize(DATA) / 1e5) / 10, disk, snapshots: snaps,
    devices: {total: dev.devices.filter((d) => !d.revoked).length, family: dev.devices.filter((d) => !d.revoked && d.mode === 'family').length, shop: dev.devices.filter((d) => !d.revoked && d.mode === 'shop').length, agency: dev.devices.filter((d) => !d.revoked && d.mode === 'agency').length, clinic: dev.devices.filter((d) => !d.revoked && d.mode === 'clinic').length},
    joinsPending: pend, aiTodo, ai: {settings: settings.ai, running: ai.running, last: ai.last, pull: ai.pull}, limitedTokens: LIMITED.length};
}
function handleAdmin(req, res, url) {
  if (!ADMIN) return send(res, 503, {error: 'Set ADMIN_TOKEN on the server to use the admin page.'});
  if (!eq((req.headers.authorization || '').replace(/^Bearer /, ''), ADMIN)) return send(res, 401, {error: 'bad admin token'});
  const p = url.pathname.replace(/^\/api\/admin/, ''), M = req.method;
  const withBody = (fn) => body(req, 1e6, (err, j) => (err ? send(res, 400, {error: 'bad json'}) : fn(j)));
  if (p === '/status' && M === 'GET') return send(res, 200, status());
  if (p === '/logs' && M === 'GET') return send(res, 200, {lines: logs.slice().reverse()});
  if (p === '/devices' && M === 'GET') return send(res, 200, {devices: dev.devices.map((d) => Object.assign({}, d, {hash: undefined}))});
  if (p === '/devices' && M === 'POST') return withBody((j) => {
    if (!['family', 'shop', 'agency', 'clinic', 'team'].includes(j.mode)) return send(res, 400, {error: 'mode'});
    const grids = j.mode === 'team' ? String(j.grids || '').split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean).slice(0, 50) : null;
    if ((j.mode === 'family' && !j.familyId) || (j.mode === 'shop' && !j.shopId) || (j.mode === 'agency' && !CM.AGENCIES[j.agency]) || (j.mode === 'clinic' && !j.facilityId)) return send(res, 400, {error: 'Give the family code, shop code, department or facility.'});
    const {device, token} = newDevice({name: j.name, mode: j.mode, grids, familyId: String(j.familyId || '').replace(/^CG:F:/i, '') || null, shopId: String(j.shopId || '').replace(/^CG:L:/i, '') || null, agency: j.agency, facilityId: j.mode === 'clinic' ? String(j.facilityId) : null});
    send(res, 200, {device: Object.assign({}, device, {hash: undefined}), token});
  });
  let m = p.match(/^\/devices\/(dv_[a-f0-9]+)\/revoke$/);
  if (m && M === 'POST') { const d = dev.devices.find((x) => x.id === m[1]); if (!d) return send(res, 404, {error: 'unknown'}); d.revoked = true; saveDevices(true); log('Device revoked: ' + d.name); return send(res, 200, {ok: true}); }
  if (p === '/joins' && M === 'GET') return send(res, 200, {joins: [...records.values()].map((x) => x.rec).filter((r) => r.col === 'joins').sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)).slice(0, 100).map((r) => Object.assign({}, r, {shop: r.shop && Object.assign({}, r.shop, {photo: r.shop.photo ? '(photo)' : null})}))});
  m = p.match(/^\/joins\/(jn_[a-f0-9]{16})$/);
  if (m && M === 'POST') return withBody((j) => {
    const cur = records.get(m[1]); if (!cur) return send(res, 404, {error: 'unknown'});
    if (!['approved', 'rejected'].includes(j.status)) return send(res, 400, {error: 'status'});
    if (j.status === 'approved' && cur.rec.mode === 'clinic' && !cur.rec.facilityId) return send(res, 400, {error: 'Approve doctors and ANMs in the team app, choosing their facility.'});
    if (j.status === 'approved' && cur.rec.mode === 'shop' && !cur.rec.shopId) return send(res, 400, {error: 'A volunteer approves shops in the app, after checking the shop (it then appears on the map).'});
    saveAsServer(Object.assign({}, cur.rec, {status: j.status, reason: String(j.reason || '').slice(0, 200), approvedBy: 'admin', rev: cur.rec.rev + 1, updatedAt: new Date().toISOString()}));
    send(res, 200, {ok: true});
  });
  if (p === '/snapshot' && M === 'POST') { try { snapshot(true); return send(res, 200, {ok: true}); } catch (e) { return send(res, 500, {error: e.message}); } }
  m = p.match(/^\/snapshots\/(records-[\dT-]+\.jsonl\.gz)$/);
  if (m && M === 'GET') { const f = path.join(SNAPS, m[1]); if (!fs.existsSync(f)) return send(res, 404, {error: 'none'}); return send(res, 200, fs.readFileSync(f), 'application/gzip', {'Content-Disposition': 'attachment; filename="' + m[1] + '"'}); }
  if (p === '/export' && M === 'GET') return send(res, 200, zlib.gzipSync(fs.existsSync(LOG) ? fs.readFileSync(LOG) : Buffer.alloc(0)), 'application/gzip', {'Content-Disposition': 'attachment; filename="caregrid-' + new Date().toISOString().slice(0, 10) + '.jsonl.gz"'});
  if (p === '/staff' && M === 'GET') return send(res, 200, {staff: [...records.values()].map((x) => x.rec).filter((r) => r.col === 'staff' && !r.deleted).map((r) => ({id: r.id, name: r.name, role: r.role, envEntry: !!r.envEntry, envUntil: r.envUntil || null, envGrantedOn: r.envGrantedOn || null, envNote: r.envNote || '', envRequest: r.envRequest || null}))});
  m = p.match(/^\/staff\/([\w-]+)\/env$/);
  if (m && M === 'POST') return withBody((j) => {
    const cur = records.get(m[1]); if (!cur || cur.rec.col !== 'staff') return send(res, 404, {error: 'unknown'});
    if (j.until && !/^\d{4}-\d{2}-\d{2}$/.test(j.until)) return send(res, 400, {error: 'until: YYYY-MM-DD'});
    const on = !!j.allow, now = new Date().toISOString();
    saveAsServer(Object.assign({}, cur.rec, {envEntry: on, envUntil: on ? j.until || null : null, envGrantedOn: on ? now.slice(0, 10) : null, envGrantedBy: on ? 'admin' : null, envNote: String(j.note || '').slice(0, 200), envRequest: null, rev: cur.rec.rev + 1, updatedAt: now}));
    log((on ? 'Environmental entry allowed for ' : 'Environmental entry removed from ') + cur.rec.name + (on && j.until ? ' until ' + j.until : ''));
    send(res, 200, {ok: true});
  });
  if (p === '/env' && M === 'GET') return send(res, 200, {settings: envSettingsOut(), running: envRun.running, last: envRun.last, feeds: EA.FEEDS});
  if (p === '/env' && M === 'POST') return withBody((j) => {
    const e = settings.env;
    if (j.openmeteo != null) e.openmeteo = !!j.openmeteo;
    if (j.cpcbKey != null) e.cpcbKey = String(j.cpcbKey).trim().slice(0, 100);
    if (j.cpcbCity != null) e.cpcbCity = String(j.cpcbCity).trim().slice(0, 60);
    if (j.cpcbStation != null) e.cpcbStation = String(j.cpcbStation).trim().slice(0, 160);
    if (j.auto != null) e.auto = !!j.auto;
    if (j.hour != null) e.hour = Math.max(0, Math.min(23, +j.hour || 0));
    saveSettings(); log('Environment feed settings changed'); send(res, 200, {ok: true, settings: envSettingsOut()});
  });
  if (p === '/env/stations' && M === 'GET') {
    if (!settings.env.cpcbKey) return send(res, 400, {error: 'Save your data.gov.in API key first.'});
    getJSON(EA.cpcbUrl(settings.env.cpcbKey, settings.env.cpcbCity)).then((r) => send(res, 200, {stations: EA.cpcbStations(r)}), (err) => send(res, 502, {error: err.message}));
    return;
  }
  if (p === '/env/run' && M === 'POST') { if (envRun.running) return send(res, 409, {error: 'already running'}); runFeeds('admin').catch((err) => log('feeds failed ' + err.message)); return send(res, 200, {started: true}); }
  if (p === '/ai' && M === 'GET') { AI.status(settings.ai.url).then((s) => send(res, 200, Object.assign({}, s, {settings: settings.ai, running: ai.running, last: ai.last, pull: ai.pull}))); return; }
  if (p === '/ai' && M === 'POST') return withBody((j) => {
    const a = settings.ai;
    if (j.url) { if (!/^https?:\/\/[\w.:-]+\/?$/.test(j.url)) return send(res, 400, {error: 'URL like http://192.168.1.20:11434'}); a.url = j.url.replace(/\/$/, ''); }
    if (j.model) a.model = String(j.model).slice(0, 80);
    if (j.auto != null) a.auto = !!j.auto;
    if (j.hour != null) a.hour = Math.max(0, Math.min(23, +j.hour || 0));
    saveSettings(); log('AI settings changed: ' + a.model + ' at ' + a.url + (a.auto ? ', nightly at ' + a.hour + ':00' : ''));
    send(res, 200, {ok: true, settings: a});
  });
  if (p === '/ai/prompts' && M === 'GET') return send(res, 200, {survey: AI.SURVEY_PROMPT, model: settings.ai.model});
  if (p === '/candidates' && M === 'POST') return body(req, 2e7, (err, j) => {
    if (err) return send(res, 400, {error: 'bad json or too big'});
    const now = new Date().toISOString(); let added = 0, skipped = 0;
    for (const x of (Array.isArray(j.items) ? j.items : []).slice(0, 200)) {
      const r = AI.surveyReport(x, now);
      if (!r || records.has(r.id)) { skipped++; continue; }
      saveAsServer(r); added++;
    }
    log(`AI station: ${added} candidate place(s) added to the team inbox, ${skipped} skipped`);
    return send(res, 200, {added, skipped});
  });
  if (p === '/ai/run' && M === 'POST') { if (ai.running) return send(res, 409, {error: 'already running'}); runAI('admin'); return send(res, 200, {started: true}); }
  if (p === '/ai/pull' && M === 'POST') return withBody((j) => {
    const model = String(j.model || settings.ai.model).slice(0, 80);
    if (ai.pull && ai.pull.state === 'downloading') return send(res, 409, {error: 'already downloading'});
    ai.pull = {model, state: 'downloading', at: new Date().toISOString()}; log('Downloading AI model ' + model);
    fetch(settings.ai.url + '/api/pull', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({model, stream: false})})
      .then((r) => r.json()).then((x) => { ai.pull = {model, state: x.status === 'success' ? 'done' : 'error', error: x.error || null, at: new Date().toISOString()}; log('Model ' + model + ': ' + ai.pull.state); })
      .catch((e) => { ai.pull = {model, state: 'error', error: e.message, at: new Date().toISOString()}; log('Model download failed: ' + e.message); });
    send(res, 200, {started: true});
  });
  send(res, 404, {error: 'not found'});
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'OPTIONS') return send(res, 204, '');
  if (url.pathname === '/api/sync') {
    if (!TOKEN) return send(res, 503, {error: 'Set SYNC_TOKEN on the server to turn on sync.'});
    const who = auth(req);
    if (!who) return send(res, 401, {error: 'bad token'});
    return handleSync(req, res, who);
  }
  if (url.pathname.startsWith('/api/join')) return handleJoin(req, res, url);
  if (url.pathname.startsWith('/api/admin/')) return handleAdmin(req, res, url);
  if (url.pathname === '/api/health') return send(res, 200, {ok: true, records: records.size, sync: !!TOKEN, admin: !!ADMIN});
  // static files
  let p = decodeURIComponent(url.pathname);
  if (p === '/admin') p = '/admin/';
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(ROOT, path.normalize(p));
  if (!file.startsWith(ROOT)) return send(res, 403, 'no', 'text/plain');
  fs.readFile(file, (err, buf) => {
    if (err) return send(res, 404, 'Not found', 'text/plain');
    send(res, 200, buf, TYPES[path.extname(file)] || 'application/octet-stream');
  });
});
/* ---------- daily snapshot: DATA_DIR/snapshots/records-YYYY-MM-DD.jsonl.gz, oldest removed after KEEP_DAYS ---------- */
function snapshot(now) {
  if (!fs.existsSync(LOG)) return;
  fs.mkdirSync(SNAPS, {recursive: true});
  const stamp = now ? new Date().toISOString().slice(0, 16).replace(':', '-') : new Date().toISOString().slice(0, 10);
  const name = path.join(SNAPS, 'records-' + stamp + '.jsonl.gz');
  if (!fs.existsSync(name)) { fs.writeFileSync(name, zlib.gzipSync(fs.readFileSync(LOG))); log('Snapshot saved: ' + path.basename(name)); }
  const keep = +process.env.KEEP_DAYS || 30;
  const files = fs.readdirSync(SNAPS).filter((f) => /^records-.*\.gz$/.test(f)).sort();
  for (const f of files.slice(0, Math.max(0, files.length - keep))) fs.unlinkSync(path.join(SNAPS, f));
}
setInterval(() => { try { snapshot(); } catch (e) { log('snapshot failed ' + e.message); } }, 6 * 3600e3).unref();
try { snapshot(); } catch (e) { log('snapshot failed ' + e.message); }
process.on('SIGTERM', () => { flushDevices(); process.exit(0); });
process.on('SIGINT', () => { flushDevices(); process.exit(0); });
server.listen(PORT, () => {
  console.log(`CareGrid: http://localhost:${PORT}   (admin page: /admin/${ADMIN ? '' : ', off until ADMIN_TOKEN is set'})`);
  for (const ifs of Object.values(require('os').networkInterfaces())) for (const i of ifs || []) if (i.family === 'IPv4' && !i.internal) console.log(`   on this network: http://${i.address}:${PORT}`);
  log(TOKEN ? 'Sync is ON (data in ' + DATA + ')' : 'Sync is OFF. Set SYNC_TOKEN to turn it on.');
});
