'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path');
const {spawn} = require('child_process');
const CM = require('../www/js/community.js');
const ST = require('../www/js/store.js');

const recs = [
  {id: 'g1', col: 'grids', code: 'NU-G01', staffId: 'st1'}, {id: 'g2', col: 'grids', code: 'NU-G02', staffId: 'st2'},
  {id: 'h1', col: 'houses', gridId: 'g1'}, {id: 'h2', col: 'houses', gridId: 'g2'},
  {id: 'f1', col: 'families', houseId: 'h1'}, {id: 'f2', col: 'families', gridId: 'g2', houseId: 'h2'},
  {id: 'p1', col: 'people', familyId: 'f1'}, {id: 'p2', col: 'people', familyId: 'f2'},
  {id: 'v2', col: 'visits', personId: 'p2'}, {id: 'r0', col: 'reports', kind: 'drone'},
  {id: 'st1', col: 'staff', name: 'Test A'}, {id: 'o1', col: 'opd', personId: 'p1', facilityId: 'phc'}];
const byId = new Map(recs.map((r) => [r.id, r])), get = (id) => byId.get(id);

test('each record finds its grid through house, family or person; team phones get only their grids', () => {
  assert.deepStrictEqual(recs.map((r) => CM.gridOfRecord(r, get)), [null, null, 'g1', 'g2', 'g1', 'g2', 'g1', 'g2', 'g2', null, null, 'g1']);
  const ids = (scope) => recs.filter((r) => CM.readable(scope, r, get)).map((r) => r.id);
  assert.strictEqual(ids({mode: 'team'}).length, recs.length, 'no grid list: everything');
  assert.deepStrictEqual(ids({mode: 'team', grids: ['g1']}), ['g1', 'g2', 'h1', 'f1', 'p1', 'r0', 'st1', 'o1']);
  assert.deepStrictEqual(ids({mode: 'team', grids: []}), ['g1', 'g2', 'r0', 'st1'], 'no grids assigned: only shared records');
});

test('store: forget drops records from this phone only, sends nothing', async () => {
  const S = ST.create({backend: 'memory'}); await S.load();
  await S.merge(recs.filter((r) => ST.COLLECTIONS.includes(r.col)).map((r) => Object.assign({rev: 1, updatedAt: 'x'}, r)));
  assert.strictEqual(S.find('p2').col, 'people');
  assert.strictEqual(await S.forget(['p2', 'h2', 'nope']), 2);
  assert.ok(!S.find('p2') && !S.get('houses', 'h2'));
  assert.strictEqual((await S.pending()).length, 0);
});

test('server: shared team token narrows to the grids asked for; a field-staff token is held to its grids', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-'));
  const port = 19000 + Math.floor(Math.random() * 900);
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'server.js')], {env: Object.assign({}, process.env, {PORT: port, DATA_DIR: dir, SYNC_TOKEN: 'team-token-123456', ADMIN_TOKEN: 'admin-token-123456', OLLAMA_URL: 'http://127.0.0.1:9'}), stdio: 'ignore'});
  const base = 'http://127.0.0.1:' + port;
  try {
    for (let i = 0; i < 50; i++) { try { await fetch(base + '/api/health'); break; } catch (e) { await new Promise((r) => setTimeout(r, 100)); } }
    const J = async (p, body, tok) => { const r = await fetch(base + p, {method: 'POST', headers: Object.assign({'Content-Type': 'application/json'}, tok ? {Authorization: 'Bearer ' + tok} : {}), body: JSON.stringify(body)}); return {status: r.status, j: await r.json()}; };
    const team = 'team-token-123456';
    await J('/api/sync', {device: 'office', since: 0, changes: recs.map((r) => Object.assign({rev: 1}, r))}, team);
    const ids = (r) => r.j.records.map((x) => x.id).sort();
    assert.strictEqual((await J('/api/sync', {device: 'A', since: 0, changes: []}, team)).j.records.length, recs.length);
    assert.deepStrictEqual(ids(await J('/api/sync', {device: 'A', since: 0, changes: [], grids: ['g2']}, team)), ['g1', 'g2', 'h2', 'f2', 'p2', 'v2', 'r0', 'st1'].sort());
    // field-staff token for NU-G01 only: asking for g2 too gets nothing more
    const d = await J('/api/admin/devices', {mode: 'team', name: 'Test A', grids: 'nu-g01'}, 'admin-token-123456');
    assert.strictEqual(d.status, 200); assert.deepStrictEqual(d.j.device.grids, ['nu-g01']);
    const mine = ids(await J('/api/sync', {device: 'B', since: 0, changes: [], grids: ['g1', 'g2']}, d.j.token));
    assert.deepStrictEqual(mine, ['g1', 'g2', 'h1', 'f1', 'p1', 'r0', 'st1', 'o1'].sort());
    assert.deepStrictEqual(ids(await J('/api/sync', {device: 'B', since: 0, changes: []}, d.j.token)), mine);
  } finally { srv.kill(); }
});
