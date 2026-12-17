const test = require('node:test');
const assert = require('node:assert');
const St = require('../www/js/store.js');
const E = require('../www/js/exporter.js');
const B = require('../www/js/backup.js');

test('save, update, soft delete, outbox as audit trail', async () => {
  const s = St.create({backend: 'memory', user: () => 'Test Staff'});
  await s.load();
  const g = await s.save('grids', {code: 'NU-G01'});
  await s.save('grids', {id: g.id, name: 'Ward 4 east'});
  assert.strictEqual(s.get('grids', g.id).rev, 2);
  await s.remove('grids', g.id);
  assert.strictEqual(s.list('grids').length, 0);
  const box = await s.outbox();
  assert.deepStrictEqual(box.map((c) => c.op), ['create', 'update', 'update']);
  assert.deepStrictEqual(box[1].fields, ['name']);
  assert.strictEqual(box[0].by, 'Test Staff');
});
test('merge: newer rev wins; backup round trip with recovery code', async () => {
  const s = St.create({backend: 'memory'}); await s.load();
  const h = await s.save('houses', {houseNo: 1});
  assert.strictEqual(await s.merge([Object.assign({}, h, {rev: 1, houseNo: 99})]), 0);
  assert.strictEqual(await s.merge([Object.assign({}, h, {rev: 5, houseNo: 2})]), 1);
  assert.strictEqual(s.get('houses', h.id).houseNo, 2);
  const code = B.makeCode();
  const locked = await B.lock(s.dump(), code);
  const t = St.create({backend: 'memory'}); await t.load();
  await t.restore(await B.unlock(locked, code));
  assert.strictEqual(t.list('houses')[0].houseNo, 2);
});
test('CSV escapes and guards against formula injection; GeoJSON has no names', () => {
  const out = E.csv([{a: 'x,y', b: '=HYPERLINK()', fields: {kind: 'Tap'}}]);
  assert.strictEqual(out, 'a,b,fields.kind\r\n"x,y","\'=HYPERLINK()",Tap');
  const g = E.geojson({houses: [{id: 'h', lat: 16.4, lon: 80.6, head: 'Secret Name'}]});
  assert.ok(!JSON.stringify(g).includes('Secret'));
});
test('training rows: one per grid-week with next-week labels', () => {
  const all = {envs: [], houses: [], people: [], places: [], visits: [], events: [
    {gridId: 'g', syndrome: 'fever', onset: '2026-12-02'}, {gridId: 'g', syndrome: 'fever', onset: '2026-12-09'}]};
  const rows = E.trainingRows([{id: 'g', code: 'NU-G01'}], all, '2026-11-30', '2026-12-13');
  assert.strictEqual(rows.length, 2);
  assert.strictEqual(rows[0].fever, 1); assert.strictEqual(rows[0].y_fever_next, 1);
});
