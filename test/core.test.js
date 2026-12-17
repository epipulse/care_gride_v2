const test = require('node:test');
const assert = require('node:assert');
const C = require('../www/js/core.js');

test('HDSS number builds live and parses back (CRHA format)', () => {
  assert.strictEqual(C.hdssDisplay({village: 'NU'}), 'NU __ ____ __ __');
  assert.strictEqual(C.hdssDisplay({village: 'NU', ward: 4, house: 12}), 'NU 04 0012 __ __');
  assert.strictEqual(C.hdss({village: 'NU', ward: 4, house: 12, person: 3}), '');
  assert.strictEqual(C.hdss({village: 'nu', ward: 4, house: 12, person: 3, sex: 'F'}), 'NU0400120302');
  assert.strictEqual(C.hdss({village: 'NU', ward: 4, house: 'unknown', person: 3, sex: 'M'}), 'NU04----0301');
  assert.deepStrictEqual(C.parseHdss('NU 04 0012 03 02'), {village: 'NU', ward: 4, house: 12, person: 3, sex: 'F'});
  assert.strictEqual(C.parseHdss('NU0400120303'), null);
});

test('dates and ages', () => {
  assert.strictEqual(C.addDays('2026-02-27', 2), '2026-03-01');
  assert.strictEqual(C.daysBetween('2026-01-01', '2026-12-31'), 364);
  assert.strictEqual(C.ageText('2026-12-01', '2026-12-17'), '16 d');
  assert.strictEqual(C.ageText('2023-09-15', '2026-12-17'), '3 y 3 m');
});

test('distance, nearest facility with a service, walking order', () => {
  const a = {lat: 16.4, lon: 80.6}, b = {lat: 16.401, lon: 80.6};
  assert.ok(Math.abs(C.distance(a, b) - 111) < 2);
  assert.strictEqual(C.distance(a, {}), Infinity);
  const fac = [{name: 'PHC', lat: 16.41, lon: 80.6, services: ['ANC']}, {name: 'CHC', lat: 16.5, lon: 80.6, services: ['ANC', 'Anti-rabies vaccine']}];
  assert.strictEqual(C.nearestFacility(a, fac, 'Anti-rabies vaccine').name, 'CHC');
  assert.strictEqual(C.nearestFacility(a, fac).name, 'PHC');
  const r = C.route(a, [{id: 'far', lat: 16.42, lon: 80.6}, {id: 'none'}, {id: 'near', lat: 16.401, lon: 80.6}]);
  assert.deepStrictEqual(r.map((x) => x.id), ['near', 'far', 'none']);
});

test('tick lists: "None" must be alone; risky places', () => {
  assert.ok(C.checkTicks([]));
  assert.ok(C.checkTicks(['none', 'Blocked']));
  assert.strictEqual(C.checkTicks(['none']), '');
  assert.ok(C.placeRisky({type: 'drain', fields: {flow: 'Blocked'}, checks: ['none']}));
  assert.ok(!C.placeRisky({type: 'drain', fields: {flow: 'Flowing'}, checks: ['none']}));
  assert.ok(C.placeRisky({type: 'breeding', fields: {larvae: 'Aedes (dengue, chikungunya)'}}));
  assert.ok(!C.placeRisky({type: 'breeding', status: 'closed', fields: {larvae: 'Aedes (dengue, chikungunya)'}}));
});
