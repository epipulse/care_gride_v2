const test = require('node:test');
const assert = require('node:assert');
const S = require('../www/js/surveillance.js');
const P = require('../www/js/planner.js');
const C = require('../www/js/core.js');
const ON = '2026-12-17';
const keys = (b) => S.suggest(b, ON).map((s) => s.key);

function grid() {
  const houses = [];
  for (let i = 1; i <= 20; i++) houses.push({id: 'h' + i, gridId: 'g', houseNo: i, lat: 16.4 + i * 0.0002, lon: 80.6, entoDate: '2026-12-10', containersWet: 4, containersPositive: i <= 3 ? 2 : 0});
  return {grid: {id: 'g', centre: {lat: 16.4, lon: 80.6}}, env: {updated: '2026-06-01'}, houses, people: [], places: [], events: [], visits: [], facilities: [], tasks: []};
}

test('Aedes indices: HI, CI, BI', () => {
  const ix = S.entoIndices(grid().houses, ON);
  assert.deepStrictEqual(ix, {houses: 20, HI: 15, CI: 7.5, BI: 30});
  assert.ok(keys(grid()).includes('aedes_high'));
});
test('diarrhoea cluster within 100 m fires an urgent water check', () => {
  const b = grid();
  b.places.push({id: 'w1', type: 'water', name: 'Hand pump', fields: {kind: 'Hand pump'}, checks: ['none']});
  b.events = [{id: 'e1', houseId: 'h1', syndrome: 'diarrhoea', onset: '2026-12-15'}, {id: 'e2', houseId: 'h2', syndrome: 'diarrhoea', onset: '2026-12-16'}];
  const s = S.suggest(b, ON).find((x) => x.key === 'diarrhoea_cluster');
  assert.ok(s && s.level === 'urgent');
  assert.ok(s.targets.some((t) => t.id === 'w1'));
});
test('single fever is not a cluster; three are', () => {
  const b = grid();
  b.events = [{id: 'e1', houseId: 'h1', syndrome: 'fever', onset: '2026-12-15'}];
  assert.ok(!keys(b).includes('fever_cluster'));
  b.events.push({id: 'e2', houseId: 'h10', syndrome: 'fever', onset: '2026-12-14'}, {id: 'e3', houseId: 'h20', syndrome: 'fever7', onset: '2026-12-12'});
  assert.ok(keys(b).includes('fever_cluster'));
});
test('dog bite: urgent, points to nearest facility with anti-rabies vaccine', () => {
  const b = grid();
  b.facilities = [{name: 'PHC A', lat: 16.41, lon: 80.6, services: ['ANC']}, {name: 'CHC B', lat: 16.45, lon: 80.6, services: ['Anti-rabies vaccine']}];
  b.events = [{id: 'e1', houseId: 'h1', syndrome: 'dogbite', onset: '2026-12-16'}];
  const s = S.suggest(b, ON).find((x) => x.key === 'bite_e1');
  assert.ok(s.level === 'urgent' && s.actions.join(' ').includes('CHC B'));
});
test('zero-dose children and a confirmed dengue case', () => {
  const b = grid();
  b.people = [{id: 'p1', name: 'Baby', sex: 'F', dob: '2026-07-01', houseId: 'h1'}];
  b.events = [{id: 'e9', houseId: 'h4', syndrome: 'fever', onset: '2026-12-12', lab: 'Dengue'}];
  const k = keys(b);
  assert.ok(k.includes('zero_dose') && k.includes('dengue_focus'));
  assert.strictEqual(S.suggest(b, ON)[0].level, 'urgent');
});

test('planner: ANC, PNC, vaccines, NCD and place rechecks, in priority order', () => {
  const b = grid();
  b.people = [
    {id: 'm', name: 'Mother', sex: 'F', dob: '1998-01-01', lmp: C.addDays(ON, -20 * 7), houseId: 'h1'},
    {id: 'n', name: 'New mother', sex: 'F', dob: '1999-01-01', delivered: C.addDays(ON, -6), houseId: 'h2'},
    {id: 'k', name: 'Kid', sex: 'M', dob: '2026-06-01', houseId: 'h3', vaccines: {BCG: '2026-06-01'}},
    {id: 'o', name: 'Old', sex: 'M', dob: '1960-01-01', conditions: ['Hypertension'], houseId: 'h4'}
  ];
  b.visits = [{kind: 'anc', targetId: 'm', date: C.addDays(ON, -14 * 7)}, {kind: 'pnc', targetId: 'n', date: C.addDays(ON, -3)}];
  b.places = [{id: 'bs', type: 'breeding', fields: {larvae: 'Aedes (dengue, chikungunya)'}, inspected: C.addDays(ON, -8)}];
  const items = P.plan(b, ON, 7);
  const k = items.map((i) => i.key);
  assert.ok(k.includes('anc1_m'), 'second ANC window 14-26 weeks');
  assert.ok(k.includes('pnc7_n'), 'day 7 PNC (day 3 done)');
  assert.ok(k.includes('imm_k') && k.includes('ncd_o') && k.includes('place_bs'));
  assert.strictEqual(items[0].priority, 1);
  const stops = P.stops(items, b.grid.centre);
  assert.ok(stops.length < items.length, 'items in the same house are one stop');
});
