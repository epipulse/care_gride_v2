'use strict';
const test = require('node:test');
const assert = require('node:assert');
const AN = require('../www/js/animals.js');
const FD = require('../www/js/food.js');
const AS = require('../www/js/assess.js');
const Q = require('../www/js/questions.js');
const SY = require('../www/js/sync.js');
const on = '2026-12-18';

test('animals: household flags (bird deaths, pigs near house, raw milk, unvaccinated dog)', () => {
  const lv = (f) => AN.holdingFlags(f, on).map((x) => x.level + ':' + x.text);
  const birds = lv({species: 'poultry', count: 10, kept: AN.KEPT[1], deaths: 4, signs: [], updated: '2026-12-15'});
  assert.ok(birds.some((t) => t.startsWith('urgent:') && /avian influenza/.test(t)));
  assert.ok(lv({species: 'pig', count: 3, kept: AN.KEPT[3], distanceM: 30}).some((t) => /JE/.test(t)));
  assert.ok(!lv({species: 'pig', count: 3, kept: AN.KEPT[3], distanceM: 200}).some((t) => /JE/.test(t)), 'pigs far away: no JE flag');
  assert.ok(lv({species: 'cattle', count: 2, kept: AN.KEPT[2], rawMilk: 'Yes', vaccines: {}}).some((t) => /Milk drunk without boiling/.test(t)));
  assert.ok(lv({species: 'dog', count: 1, vaccines: {arv: '2025-01-01'}}).some((t) => /no rabies vaccine/.test(t)));
  assert.ok(!lv({species: 'dog', count: 1, vaccines: {arv: '2026-06-01'}}).some((t) => /rabies/.test(t)));
  const cow = lv({species: 'cattle', count: 3, deaths: 1, signs: ['Sudden death (no illness seen)'], updated: on});
  assert.ok(cow.some((t) => t.startsWith('urgent:') && /anthrax/.test(t)));
  const r = AN.fromDialog('cattle', {count: '2', kept: AN.KEPT[2], distanceM: '', vax_fmd: '2026-10-01', sick: '0', deaths: '0', signs: '', rawMilk: 'No', dung: AN.DUNG[0], vet: 'Not needed'});
  assert.deepStrictEqual([r.count, r.distanceM, r.vaccines.fmd, r.signs.length], [2, null, '2026-10-01', 0]);
});

test('animals: roaming count spots, grid summary and suggestions', () => {
  assert.ok(Q.PLACE_TYPES.roaming && Q.PLACE_TYPES.meat_shop && Q.PLACE_TYPES.grocery && Q.PLACE_TYPES.veg_shop, 'built-in place types registered');
  const places = [
    {id: 'd1', type: 'roaming', fields: {species: 'Street dogs', count: 10, notched: 2, vaccinated: 3, behaviour: ['Aggressive / chasing / biting'], bites: 1}, checks: ['none']},
    {id: 'b1', type: 'roaming', fields: {species: 'Crows / birds', count: 20, dead: 3}},
    {id: 'x', type: 'roaming'}
  ];
  assert.ok(Q.PLACE_TYPES.roaming.risky(places[0]));
  const b = {places, animals: [{id: 'a', houseId: 'h', species: 'dog', count: 2, vaccines: {arv: '2026-06-01'}}, {id: 'c', houseId: 'h2', species: 'cat', count: 2, vaccines: {}}], events: [], responses: []};
  const g = AN.gridAnimals(b, on);
  assert.deepStrictEqual([g.streetDogs, g.sterilisedPct, g.dogVaxPct, g.petN, g.petVaxPct, g.households], [10, 20, 30, 4, 50, 2]);
  const keys = AN.suggest(b, on).map((s) => s.key);
  assert.ok(keys.some((k) => k.startsWith('an_ai_')), 'dead birds → avian influenza alert');
  assert.ok(keys.includes('an_bite_spots') && keys.includes('an_abc'));
});

test('animals: bite follow-up (NRCP): category III without RIG is high, next dose date, rodents need no PEP', () => {
  const f = AS.FORMS.animal_bite;
  assert.ok(f.eligible({bitten: true}) && !f.eligible({}), 'shown only after a bite');
  const r = f.score({date: '2026-12-17', animal: 'Dog', category: 'III: bite or scratch through the skin', washed: 'No', prior: 'No', route: Object.keys(AN.ROUTES)[0], doses: 1, rig: 'Not given'});
  assert.strictEqual(r.band, 'high');
  assert.strictEqual(r.nextDue, '2026-12-20', 'second intradermal visit on day 3');
  assert.ok(r.items.includes('Category III without RIG') && r.items.includes('Wound not washed'));
  const done = f.score({date: '2026-11-01', animal: 'Dog', category: 'II: nibbling', washed: 'Yes', prior: 'No', route: Object.keys(AN.ROUTES)[0], doses: 4, rig: 'Not needed', animalOutcome: 'Alive and well'});
  assert.strictEqual(done.band, 'low');
  const boost = f.score({date: '2026-12-17', animal: 'Cat', category: 'III: bite', prior: 'Yes', doses: 2});
  assert.strictEqual(boost.band, 'low', 'previously vaccinated: 2 doses, no RIG');
  assert.match(f.score({animal: 'Rat / mouse / squirrel', category: 'III: bite'}).label, /no rabies vaccine/);
  const ok = (b) => AN.suggest({places: [], animals: [], events: [], responses: [{id: 'r', formId: 'animal_bite', targetId: 'p', result: r}]}, b).some((s) => s.key === 'an_pep_r');
  assert.ok(ok('2026-12-18') && !ok('2026-12-10'));
});

test('food: needs, eaten = opening + bought − closing − thrown away, flags', () => {
  assert.deepStrictEqual(FD.need({dob: '1990-01-01', sex: 'M'}, on), {kcal: 2710, prot: 54});
  assert.strictEqual(FD.need({dob: '1995-01-01', sex: 'F', pregnant: 'Yes'}, on).kcal, 2480);
  assert.strictEqual(FD.need({dob: '2026-10-01', sex: 'F'}, on).kcal, 0, 'breastfed infant under 6 months');
  const purchases = [
    {date: '2026-12-01', items: [{food: 'rice', qty: 10, price: 500}, {food: 'milk', qty: 7, price: 400}]},
    {date: '2026-12-10', items: [{food: 'rice', qty: 5, price: 250}]},
    {date: '2026-12-15', items: [{food: 'rice', qty: 50, price: 2500}]} // bought on the day of the closing check: still in the kitchen
  ];
  const checks = [{date: '2026-12-01', left: {rice: 2}}, {date: '2026-12-15', left: {rice: 3}, discarded: {milk: 1}}];
  const e = FD.eatenQty(purchases, checks, '2026-11-19', on);
  assert.deepStrictEqual(e.qty, {rice: 14, milk: 6});
  assert.deepStrictEqual([e.checked, e.start, e.end, e.days], [true, '2026-12-01', '2026-12-15', 14]);
  const first = FD.eatenQty(purchases, [{date: '2026-12-15', left: {rice: 3}}], '2026-11-19', on);
  assert.deepStrictEqual([first.checked, first.qty.rice], [false, 65], 'one check: starting stock only');
  const noCheck = FD.eatenQty(purchases, [], '2026-11-19', on);
  assert.strictEqual(noCheck.qty.rice, 65);
  const mem = [{dob: '1990-01-01', sex: 'M'}, {dob: '1992-01-01', sex: 'F'}];
  const r = FD.familyFood(mem, purchases, on, 30, checks, [{date: '2026-12-17', groups: [AS.HDDS12[0]]}]);
  assert.strictEqual(r.kcalDay, Math.round((14 * 3560 + 6 * 650) / 14));
  assert.ok(r.checked && r.complete && r.discardedKcalPct > 0);
  assert.ok(r.flags.some((f) => /No vegetables or fruits/.test(f[0])));
  const snacky = FD.familyFood(mem, [{date: '2026-12-10', items: [{food: 'rice', qty: 2, price: 100}, {food: 'snacks', qty: 1, price: 200}, {food: 'oil', qty: 2, price: 300}]}], on, 30, [{date: '2026-12-09', left: {}}, {date: '2026-12-17', left: {}}]);
  assert.ok(snacky.flags.some((f) => /snacks/.test(f[0])) && snacky.flags.some((f) => /Oil about/.test(f[0])) && snacky.flags.some((f) => /No pulses, milk/.test(f[0])));
  assert.strictEqual(snacky.band, 'high');
});

test('food: UPI link, shop summary, grid food environment', () => {
  assert.strictEqual(FD.upiLink('demo.kirana@example', 'Kirana & Sons', 99.5, 'CareGrid food'), 'upi://pay?pa=demo.kirana@example&pn=Kirana%20%26%20Sons&am=99.50&cu=INR&tn=CareGrid%20food');
  assert.strictEqual(FD.upiLink('not a upi id', 'x', 10), null);
  const purchases = [{placeId: 's', familyId: 'f1', date: '2026-12-10', items: [{food: 'egg', qty: 12, price: 84}], total: 84, pay: 'UPI'}, {placeId: 's', familyId: 'f2', date: '2026-12-11', items: [{food: 'chicken', qty: 1, price: 240}], total: 240, pay: 'Cash'}];
  const s = FD.shopSummary({id: 's'}, purchases, on);
  assert.deepStrictEqual([s.sales, s.families, s.value, s.upi, s.items[0].food.id], [2, 2, 324, 1, 'chicken']);
  const b = {houses: [{id: 'h1', lat: 16, lon: 80}, {id: 'h2', lat: 16.02, lon: 80}], places: [{id: 's', type: 'grocery', lat: 16.001, lon: 80, fields: {ricePrice: 50}, checks: ['Expired items on sale']}]};
  const g = FD.gridFood(b, [{id: 'f1', head: 'Test', members: []}], purchases, on);
  assert.deepStrictEqual([g.reach.grocery, g.reach.meat_shop, g.prices.rice, g.unsafe, g.recording], [50, 0, 50, 1, 1]);
});

test('sync: shop / family phones send only their own records and take nothing in', async () => {
  const sent = [];
  globalThis.fetch = async (url, o) => { sent.push(JSON.parse(o.body)); return {ok: true, status: 200, json: async () => ({cursor: 5, records: [{id: 'pe_1', col: 'people'}]})}; };
  let merged = null;
  const store = {device: 'd', pending: async () => [{seq: 1, id: 'pu_1', record: {id: 'pu_1', col: 'purchases'}}, {seq: 2, id: 'pe_9', record: {id: 'pe_9', col: 'people'}}],
    getMeta: async () => 0, setMeta: async () => {}, markSent: async () => {}, merge: async (r) => { merged = r; return r.length; }};
  const r = await SY.run(store, {mode: 'http', url: 'http://x', only: ['purchases', 'pantry', 'meals']});
  assert.deepStrictEqual(sent[0].changes.map((c) => c.id), ['pu_1']);
  assert.deepStrictEqual([r.sent, r.received, merged], [1, 0, null]);
  delete globalThis.fetch;
});
