const test = require('node:test');
const assert = require('node:assert');
const V = require('../www/js/vaccines.js');
const byId = (list) => Object.fromEntries(list.map((s) => [s.id, s.state]));

test('newborn: birth doses due; 6-week doses later', () => {
  const s = byId(V.status({dob: '2026-12-10'}, '2026-12-17'));
  assert.strictEqual(s.BCG, 'due');
  assert.strictEqual(s.HepB0, 'missed'); // only within 24 hours
  assert.strictEqual(s.Penta1, 'later');
});
test('series waits for the dose before; overdue after the grace period', () => {
  const kid = {dob: '2026-06-01', vaccines: {BCG: '2026-06-02', OPV0: '2026-06-02', Penta1: '2026-07-20', OPV1: '2026-07-20', RVV1: '2026-07-20', fIPV1: '2026-07-20', PCV1: '2026-07-20'}};
  const s = byId(V.status(kid, '2026-12-17'));
  assert.strictEqual(s.Penta1, 'given');
  assert.strictEqual(s.Penta2, 'overdue');
  assert.strictEqual(s.Penta3, 'later');
});
test('zero-dose and full immunisation', () => {
  assert.ok(V.zeroDose({dob: '2026-08-01'}, '2026-12-17'));
  assert.ok(!V.zeroDose({dob: '2026-11-01'}, '2026-12-17'));
  const all = {}; for (const id of V.FULL) all[id] = '2025-09-01';
  assert.ok(V.fullyImmunised({dob: '2025-01-01', vaccines: all}));
  assert.ok(!V.fullyImmunised({dob: '2024-01-01', vaccines: all}), 'given after first birthday');
});
