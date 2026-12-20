'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const {spawn} = require('child_process');
const EA = require('../www/js/envaccess.js');
const AS = require('../www/js/assess.js');

const SCORE = AS.findForm(AS.library(), 'env_measure').score;
const meas = (id, staffId, extra) => Object.assign({id, col: 'responses', rev: 1, formId: 'env_measure', targetType: 'grid', targetId: 'g1', gridId: 'g1', staffId, source: 'field', values: {point: 'P1', noise: 60}}, extra || {});

test('only staff the admin authorised may enter measurements; permission can end on a date', () => {
  assert.strictEqual(EA.canEnter(null), false);
  assert.strictEqual(EA.canEnter({role: 'Admin'}), false, 'a role typed on a phone is not enough');
  assert.strictEqual(EA.canEnter({envEntry: true}, '2026-12-20'), true);
  assert.strictEqual(EA.canEnter({envEntry: true, envUntil: '2026-12-31'}, '2026-12-31'), true);
  assert.strictEqual(EA.canEnter({envEntry: true, envUntil: '2026-12-31'}, '2027-01-01'), false);
});

test('server rule: phones cannot grant themselves, cannot pose as a feed, and other records pass', () => {
  const staff = {st1: {id: 'st1', envEntry: true}, st2: {id: 'st2', name: 'Test B'}};
  const get = (id) => staff[id];
  assert.ok(EA.checkTeamWrite(meas('m1', 'st1'), null, get, '2026-12-20'));
  assert.strictEqual(EA.checkTeamWrite(meas('m2', 'st2'), null, get, '2026-12-20'), null);
  assert.strictEqual(EA.checkTeamWrite(meas('m3', 'st1', {source: 'openmeteo'}), null, get), null);
  assert.strictEqual(EA.checkTeamWrite(meas('m4', 'st1'), {source: 'cpcb', formId: 'env_measure', col: 'responses'}, get), null, 'feed values change only on the server');
  const self = EA.checkTeamWrite({id: 'st2', col: 'staff', name: 'Test B', envEntry: true, envUntil: '2099-01-01', envRequest: {on: '2026-12-20'}}, staff.st2, get);
  assert.strictEqual(self.envEntry, undefined); assert.strictEqual(self.envUntil, undefined); assert.deepStrictEqual(self.envRequest, {on: '2026-12-20'}, 'asking is allowed');
  const keep = EA.checkTeamWrite({id: 'st1', col: 'staff', name: 'Test A2', envEntry: false}, staff.st1, get);
  assert.strictEqual(keep.envEntry, true, 'a phone cannot remove it either'); assert.strictEqual(keep.name, 'Test A2');
  const other = {id: 'x', col: 'responses', formId: 'house_env'};
  assert.strictEqual(EA.checkTeamWrite(other, null, get), other);
});

test('feeds: Open-Meteo and CPCB replies become marked env_measure records for a grid', () => {
  const u = EA.openMeteoUrls(16.43, 80.56);
  assert.match(u.weather, /^https:\/\/api\.open-meteo\.com\/v1\/forecast\?latitude=16\.43&longitude=80\.56/);
  assert.match(u.air, /air-quality-api\.open-meteo\.com.*current=pm2_5,pm10/);
  const v = EA.fromOpenMeteo({current: {time: '2026-12-20T10:00', temperature_2m: 33, relative_humidity_2m: 70}}, {current: {pm2_5: 72.4, pm10: 110}});
  assert.deepStrictEqual([v.temp, v.rh, v.pm25, v.pm10], [33, 70, 72.4, 110]);
  assert.match(v.note, /Modelled/);
  assert.strictEqual(EA.fromOpenMeteo({}, {}), null);
  const reply = {records: [
    {station: 'Test Station A - APPCB', pollutant_id: 'PM2.5', avg_value: '81', last_update: '20-12-2026 10:00:00'},
    {station: 'Test Station A - APPCB', pollutant_id: 'PM10', avg_value: 'NA'},
    {station: 'Test Station B - APPCB', pollutant_id: 'PM2.5', pollutant_avg: '40'}]};
  assert.deepStrictEqual(EA.cpcbStations(reply), ['Test Station A - APPCB', 'Test Station B - APPCB']);
  const c = EA.fromCpcb(reply, 'test station a - appcb');
  assert.strictEqual(c.pm25, 81); assert.ok(!('pm10' in c)); assert.match(c.point, /CPCB station: Test Station A/);
  assert.strictEqual(EA.fromCpcb(reply, 'Test Station B - APPCB').pm25, 40, 'older field name');
  assert.match(EA.cpcbUrl('k&y', 'Vijayawada'), /api-key=k%26y.*filters%5Bcity%5D=Vijayawada/);
  const r = EA.feedRecord('openmeteo', {id: 'g1', centre: {lat: 16.43, lon: 80.56}}, v, SCORE, Date.parse('2026-12-20T10:30:00Z'));
  assert.strictEqual(r.id, 'rs_openmeteo_g1_2026122010');
  assert.strictEqual(r.source, 'openmeteo'); assert.strictEqual(r.gridId, 'g1'); assert.strictEqual(r.lat, 16.43);
  assert.strictEqual(r.result.layers.pm25.value, 72.4); assert.ok(r.result.layers.heat);
  assert.ok(!('at' in r.values));
});

test('server: team phone measurements kept only for authorised staff; admin grants and lists requests', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-'));
  const port = 19000 + Math.floor(Math.random() * 900);
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'server.js')], {env: Object.assign({}, process.env, {PORT: port, DATA_DIR: dir, SYNC_TOKEN: 'team-token-123456', ADMIN_TOKEN: 'admin-token-123456'}), stdio: 'ignore'});
  const base = 'http://127.0.0.1:' + port, team = 'team-token-123456', adm = 'admin-token-123456';
  const call = async (p, body, tok, method) => { const r = await fetch(base + p, {method: method || 'POST', headers: Object.assign({'Content-Type': 'application/json'}, tok ? {Authorization: 'Bearer ' + tok} : {}), body: body ? JSON.stringify(body) : undefined}); return {status: r.status, j: await r.json()}; };
  try {
    for (let i = 0; i < 50; i++) { try { await fetch(base + '/api/health'); break; } catch (e) { await new Promise((r) => setTimeout(r, 100)); } }
    const ids = (r) => r.j.records.map((x) => x.id);
    // a volunteer asks, and also tries to grant itself and to upload a reading
    await call('/api/sync', {device: 'A', since: 0, changes: [
      {id: 'g1', col: 'grids', rev: 1, code: 'NU-G01'},
      {id: 'st1', col: 'staff', rev: 1, name: 'Test Volunteer', role: 'Volunteer', envEntry: true, envRequest: {on: '2026-12-20', note: 'sound meter'}},
      meas('m1', 'st1')]}, team);
    let all = await call('/api/sync', {device: 'B', since: 0, changes: []}, team);
    assert.ok(!ids(all).includes('m1'), 'reading refused');
    assert.strictEqual(all.j.records.find((x) => x.id === 'st1').envEntry, undefined, 'self-grant dropped');
    const list = await call('/api/admin/staff', null, adm, 'GET');
    assert.deepStrictEqual(list.j.staff.map((x) => [x.id, x.envEntry, x.envRequest && x.envRequest.note]), [['st1', false, 'sound meter']]);
    assert.strictEqual((await call('/api/admin/staff/st1/env', {allow: true, until: '2099-12-31', note: 'school points'}, team)).status, 401, 'team token cannot grant');
    assert.strictEqual((await call('/api/admin/staff/st1/env', {allow: true, until: '2099-12-31', note: 'school points'}, adm)).status, 200);
    await call('/api/sync', {device: 'A', since: 0, changes: [meas('m2', 'st1')]}, team);
    all = await call('/api/sync', {device: 'B', since: 0, changes: []}, team);
    const st = all.j.records.find((x) => x.id === 'st1');
    assert.ok(ids(all).includes('m2'), 'reading kept after the grant');
    assert.deepStrictEqual([st.envEntry, st.envUntil, st.envRequest], [true, '2099-12-31', null]);
    // feed settings: the key is never sent back
    const e = await call('/api/admin/env', {openmeteo: true, cpcbKey: 'secret-key-test'}, adm);
    assert.strictEqual(e.j.settings.cpcbKey, undefined); assert.strictEqual(e.j.settings.cpcbKeySet, true);
    const g = await call('/api/admin/env', null, adm, 'GET');
    assert.ok(!JSON.stringify(g.j).includes('secret-key-test'));
  } finally { srv.kill(); }
});
