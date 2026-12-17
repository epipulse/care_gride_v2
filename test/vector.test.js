const test = require('node:test');
const assert = require('node:assert');
const V = require('../www/js/vector.js');
const A = require('../www/js/assess.js');
const Q = require('../www/js/questions.js');
const ON = '2026-12-17';
const site = (id, larvae, extra) => Object.assign({id, type: 'breeding', name: id, lat: 16.4, lon: 80.6, inspected: '2026-12-15', status: 'open', fields: Object.assign({site: 'Tyres', larvae}, extra || {})}, extra && extra.top);

test('species from larvae field or site type; references exist', () => {
  assert.strictEqual(V.speciesOf(site('a', 'Aedes (dengue, chikungunya)')), 'aedes');
  assert.strictEqual(V.speciesOf(site('a', 'Anopheles (malaria)')), 'anopheles');
  assert.strictEqual(V.speciesOf({fields: {site: 'Paddy / field water', larvae: 'Culex (filaria, JE)'}}), 'culex_je');
  assert.strictEqual(V.speciesOf(site('a', 'No larvae')), null);
  assert.strictEqual(V.speciesOf({fields: {site: 'Drain', larvae: 'Larvae, type not known'}}), 'culex');
  assert.strictEqual(V.guessFromSite('Overhead tank'), 'aedes');
  for (const s of Object.values(V.SPECIES)) for (const r of s.refs) assert.ok(Q.REFS[r], r);
});

test('site weight: old, closed, treated and pupae', () => {
  assert.strictEqual(V.siteWeight(site('a', 'Aedes'), ON), 1);
  assert.strictEqual(V.siteWeight(Object.assign(site('a', 'Aedes'), {inspected: '2026-10-01'}), ON), 0);
  assert.strictEqual(V.siteWeight(Object.assign(site('a', 'Aedes'), {status: 'closed'}), ON), 0);
  assert.ok(V.siteWeight(site('a', 'Aedes', {stage: 'Pupae seen', positive: 10}), ON) > 2);
  assert.strictEqual(V.siteWeight(site('a', 'Aedes', {action: ['Emptied / source removed']}), ON), 0.2);
  assert.strictEqual(V.siteWeight(site('a', 'Aedes', {action: ['Larvicide (temephos)']}), ON), 0.5);
});

test('kernel and risk surface: Aedes risk stays near the site; cases add risk', () => {
  assert.strictEqual(V.kernel(100, 'aedes'), 1);
  assert.strictEqual(V.kernel(400, 'aedes'), 0);
  assert.ok(V.kernel(1500, 'anopheles') > 0);
  const b = {grid: {centre: {lat: 16.4, lon: 80.6}}, places: [site('s1', 'Aedes')], houses: [], events: []};
  const r = V.riskSurface(b, {on: ON, cellM: 50, halfM: 800});
  const far = r.cells.filter((c) => Math.abs(c.lat - 16.4) * 111320 > 450);
  assert.strictEqual(far.length, 0, 'no Aedes risk beyond 400 m');
  assert.ok(r.max >= 1);
  b.houses = [{id: 'h1', lat: 16.405, lon: 80.6}];
  b.events = [{houseId: 'h1', syndrome: 'fever', lab: 'Malaria positive (Pv)', onset: '2026-12-10'}];
  const r2 = V.riskSurface(b, {on: ON});
  assert.ok(r2.cells.some((c) => c.species.anopheles), 'malaria case adds Anopheles risk around the house');
});

test('houses in range, rechecks after 7 days, intervention outcomes, suggestions', () => {
  const houses = [{id: 'h1', houseNo: 1, lat: 16.4005, lon: 80.6}, {id: 'h2', houseNo: 2, lat: 16.41, lon: 80.6}];
  const places = [site('s1', 'Aedes (dengue)', {top: {inspected: '2026-12-08'}})];
  const ex = V.houseExposure(houses, places, ON);
  assert.deepStrictEqual(ex.map((x) => x.house.id), ['h1']);
  assert.strictEqual(V.rechecks(places, ON).length, 1);
  const visits = [{targetId: 's1', date: '2026-12-01', fields: {larvae: 'Aedes', action: ['Larvicide (temephos)']}}, {targetId: 's1', date: '2026-12-08', fields: {larvae: 'No larvae', action: []}}];
  const o = V.interventionOutcomes(places, visits);
  assert.deepStrictEqual([o.treated, o.cleared], [1, 1]);
  assert.strictEqual(o.byAction['Larvicide (temephos)'].cleared, 1);
  const s = V.suggest({houses, places}, ON);
  assert.ok(s.some((x) => x.key.startsWith('vec_s1') && x.targets.some((t) => t.id === 'h1')));
  assert.ok(s.some((x) => x.key.startsWith('recheck_s1')));
});

test('grid environment rolled up from houses and checklists', () => {
  const b = {houses: [{id: 'a', water: 'Piped into house', toilet: 'Own toilet, used', dogs: 2, animals: ['Dogs', 'Poultry']}, {id: 'b', water: 'Public tap', waterTime: 40, toilet: 'Open defecation', fuel: 'Wood / dung / crop waste'}],
    people: [{}, {}, {}], responses: [{formId: 'house_env', targetId: 'b', date: '2026-12-01', values: {items: ['Rat / rodent signs (droppings, burrows)']}}]};
  const r = A.envFromHouses(b);
  assert.deepStrictEqual(r.values, {population: 3, ownedDogs: 2, pipedWater: 50, openDefecation: 'Yes', poultry: 'Yes', rodents: 'Yes'});
  assert.ok(r.stats.find((s) => s[0] === 'Water more than 30 min away')[1] === 50);
});
