const test = require('node:test');
const assert = require('node:assert');
const G = require('../www/js/growth.js');

test('median child has z = 0', () => {
  // WHO weight-for-age median for boys at birth is 3.3464 kg
  assert.strictEqual(G.z('wfa', 'M', 0, 3.3464, true), 0);
});
test('CRHA example: healthy 3-year-old girl', () => {
  const r = G.assess({ageDays: 1189, sex: 'F', weightKg: 13.5, heightCm: 95, measured: 'standing', muacCm: 14.5});
  assert.ok(r.waz > -2 && r.waz < 1, 'waz ' + r.waz);
  assert.ok(r.haz > -2 && r.haz < 1, 'haz ' + r.haz);
  assert.ok(r.whz > -2 && r.whz < 2, 'whz ' + r.whz);
  assert.deepStrictEqual(r.flags, []);
});
test('wasted child is flagged SAM, by WHZ or by MUAC', () => {
  const r = G.assess({ageDays: 730, sex: 'M', weightKg: 8.5, heightCm: 86, measured: 'standing'});
  assert.ok(r.whz < -3, 'whz ' + r.whz);
  assert.strictEqual(r.flags[0].code, 'SAM');
  assert.strictEqual(G.assess({ageDays: 400, sex: 'F', muacCm: 11.0}).flags[0].code, 'SAM');
  assert.strictEqual(G.assess({ageDays: 400, sex: 'F', muacCm: 12.0}).flags[0].code, 'MAM');
});
test('measuring position: lying under 2 years, standing from 2', () => {
  assert.strictEqual(G.position(700), 'lying');
  assert.strictEqual(G.position(730), 'standing');
  const lying = G.assess({ageDays: 900, sex: 'F', heightCm: 90.7, measured: 'lying'});
  const standing = G.assess({ageDays: 900, sex: 'F', heightCm: 90, measured: 'standing'});
  assert.strictEqual(lying.haz, standing.haz);
});
