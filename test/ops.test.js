const test = require('node:test');
const assert = require('node:assert');
const SK = require('../www/js/stock.js');
const RS = require('../www/js/respond.js');
const LG = require('../www/js/logistics.js');
const ID = require('../www/js/ids.js');
const RC = require('../www/js/records.js');
const STY = require('../www/js/sitetypes.js');
const Q = require('../www/js/questions.js');
require('../www/js/work.js');

const on = '2026-12-18';
const D = {id: 'D', level: 'district', name: 'District'}, P = {id: 'P', level: 'phc', parentId: 'D', name: 'PHC'}, K = {id: 'K', level: 'kit', parentId: 'P', name: 'Kit'};

test('stock: FEFO transfer, in transit until received, dispense, expired never issued', () => {
  let mv = [
    {storeId: 'D', itemId: 'ors', qty: 100, batch: 'OLD', expiry: '2026-12-01', type: 'receipt', date: '2026-06-01'},
    {storeId: 'D', itemId: 'ors', qty: 100, batch: 'A', expiry: '2027-03-31', type: 'receipt', date: '2026-09-01'},
    {storeId: 'D', itemId: 'ors', qty: 100, batch: 'B', expiry: '2028-01-31', type: 'receipt', date: '2026-09-01'}];
  const t = SK.transfer(mv, D, P, 'ors', 150, on);
  assert.deepStrictEqual(t.moves.filter((m) => m.type === 'transfer_out').map((m) => m.batch + ':' + m.qty), ['A:100', 'B:50'], 'expired batch skipped, earliest usable first');
  mv = mv.concat(t.moves);
  assert.strictEqual(SK.batches(mv, 'P').length, 0, 'not counted until received');
  assert.strictEqual(SK.inTransit(mv, 'P').ors, 150);
  mv.forEach((m) => { if (m.storeId === 'P') m.pending = false; });
  mv = mv.concat(SK.consume(mv, P, 'ors', 20, {type: 'person', id: 'x'}, on).moves);
  const row = SK.storeStatus(P, mv, on).find((r) => r.itemId === 'ors');
  assert.strictEqual(row.soh, 130);
  assert.strictEqual(SK.storeStatus(D, mv, on).find((r) => r.itemId === 'ors').expired, 100);
  assert.ok(SK.suggest([D, P], mv, on).some((a) => /Expired/.test(a.title)));
  assert.strictEqual(SK.personHistory(mv, 'x')[0].qty, 20);
});

test('stock: indent = max + field need − stock − arriving; rollup and redistribution', () => {
  const mv = [{storeId: 'P', itemId: 'paracetamol', qty: 300, batch: 'X', expiry: '2028-01-01', type: 'receipt', date: '2026-09-15'},
    {storeId: 'P', itemId: 'paracetamol', qty: 270, type: 'dispense', batch: 'X', expiry: '2028-01-01', date: '2026-12-01'},
    {storeId: 'K', itemId: 'paracetamol', qty: 500, batch: 'Y', expiry: '2027-01-20', type: 'receipt', date: '2026-10-01'}];
  const ind = SK.indent(P, mv, on, {paracetamol: 50});
  const r = SK.storeStatus(P, mv, on).find((x) => x.itemId === 'paracetamol');
  assert.strictEqual(ind[0].qty, r.max + 50 - 30);
  assert.strictEqual(SK.rollup([D, P, K], mv, 'P', on).paracetamol.total, 530);
  assert.ok(SK.redistribute([P, K], mv, on).some((x) => x.from.id === 'K' && x.to.id === 'P'), 'near-expiry kit stock offered to the PHC');
});

test('respond: breeding site → ring, steps tick, verified after a negative recheck', () => {
  const b = {houses: [{id: 'h1', houseNo: 1, lat: 16.3, lon: 80.6}, {id: 'h2', houseNo: 2, lat: 16.3005, lon: 80.6}, {id: 'h3', houseNo: 3, lat: 16.31, lon: 80.6}],
    people: [{id: 'p1', houseId: 'h1'}], events: [],
    places: [{id: 's', type: 'breeding', name: 'Tyres', lat: 16.3002, lon: 80.6, inspected: '2026-12-01', fields: {larvae: 'Aedes (dengue, chikungunya)', positive: 4}}],
    visits: [{targetId: 's', date: '2026-12-01', fields: {larvae: 'Aedes (dengue, chikungunya)', positive: 4}}]};
  let i = RS.incidents(b, '2026-12-05')[0];
  assert.strictEqual(i.kind, 'breeding'); assert.deepStrictEqual(i.houses.sort(), ['h1', 'h2']); assert.strictEqual(i.status, 'open');
  assert.deepStrictEqual(i.needs[0], {item: 'temephos', qty: 4, unit: 'container / site treatments'});
  assert.strictEqual(RS.incidents(b, on)[0].status, 'stalled', 'untreated for over 10 days');
  b.visits.push({targetId: 's', date: '2026-12-02', intervention: 'Larvicide'}, {targetType: 'house', targetId: 'h1', date: '2026-12-03'});
  i = RS.incidents(b, on)[0];
  assert.strictEqual(i.status, 'actioned'); assert.strictEqual(i.steps[1].progress, 50);
  b.visits.push({targetId: 's', date: '2026-12-09', fields: {larvae: 'No larvae'}});
  assert.strictEqual(RS.incidents(b, on)[0].status, 'verified');
});

test('respond: diarrhoea → houses nearby and sharing the water source; supplies', () => {
  const b = {houses: [{id: 'h1', houseNo: 1, lat: 16.3, lon: 80.6, water: 'Open well'}, {id: 'h2', houseNo: 2, lat: 16.305, lon: 80.6, water: 'Open well'}, {id: 'h3', houseNo: 3, lat: 16.305, lon: 80.601, water: 'Piped into house'}],
    people: [], places: [], visits: [], events: [{id: 'e', houseId: 'h1', personId: 'p', syndrome: 'diarrhoea', onset: '2026-12-15', date: '2026-12-15'}]};
  const i = RS.incidents(b, on)[0];
  assert.strictEqual(i.kind, 'water'); assert.deepStrictEqual(i.houses.sort(), ['h1', 'h2'], 'same unsafe source 550 m away included; piped house not');
  assert.ok(i.needs.some((n) => n.item === 'chlorine_tab' && n.qty === 60));
});

test('logistics plan: team-days, supplies and shortfall against a store', () => {
  const b = {grid: {}, houses: [{id: 'h1', houseNo: 1, lat: 16.3, lon: 80.6}], people: [{id: 'p', houseId: 'h1', dob: '1970-01-01', sex: 'F'}], places: [{id: 'w', type: 'water', lat: 16.3, lon: 80.6}], visits: [], events: [], responses: []};
  const p = LG.plan(b, on, 30);
  assert.ok(p.teamDays.enumerator > 0 && p.teamDays.environment > 0);
  assert.strictEqual(p.supplies.h2s_vial, 1);
  const sf = LG.shortfall(p.supplies, P, [], on);
  assert.ok(sf.find((x) => x.itemId === 'h2s_vial').short === 1);
  assert.ok(Object.values(LG.TEAMS).every((t) => t.kit.length && t.checks.length));
});

test('ids: QR holds no personal data; lookup by QR, HDSS and ID numbers; merged follows', () => {
  const people = [{id: 'a', name: 'Test A', hdssId: 'NU 04 0001 01 02', abha: '91-1234-5678-9012'}, {id: 'b', name: 'Test B', status: 'merged', mergedInto: 'a'}];
  assert.strictEqual(ID.qrText('person', 'a'), 'CG:P:a');
  assert.strictEqual(ID.lookup('CG:P:b', people)[0].person.id, 'a');
  assert.strictEqual(ID.lookup('NU0400010102', people)[0].by, 'HDSS ID');
  assert.strictEqual(ID.lookup('91 1234 5678 9012', people)[0].person.id, 'a');
  assert.ok(ID.check('abha', '1234'));
});

test('records: worker register, employer copy hides diagnoses', () => {
  const p = {id: 'w', name: 'Test W', sex: 'M', dob: '1990-01-01'};
  const d = {responses: [{formId: 'work_fitness', targetType: 'person', targetId: 'w', date: '2026-11-01', values: {examType: 'Pre-placement', fitness: 'Fit with restrictions', restrictions: 'no silica', notifiable: 'Silicosis', reported: 'No'}, result: {}},
    {formId: 'screening', targetType: 'person', targetId: 'w', date: '2026-11-01', formTitle: 'Screening: Spirometry', values: {test: 'spiro', result: 'Abnormal: referred'}, result: {}}], visits: [], events: [], moves: []};
  const full = RC.register('workplace', [{link: {role: 'Worker', idNo: 'E1'}, person: p}], d, on);
  const cell = (reg, key) => reg.rows[0].cells[reg.cols.findIndex((c) => c.key === key)];
  assert.strictEqual(cell(full, 'spiro').flag, 'red');
  d.responses.push({formId: 'work_fitness', targetType: 'person', targetId: 'w', date: '2026-10-01', values: {audioResult: 'Notch at 4 kHz (early noise damage)', fitness: 'Fit'}, result: {}});
  assert.match(RC.register('workplace', [{link: {role: 'Worker'}, person: p}], d, on).rows[0].cells[5].text, /Notch/);
  assert.match(cell(full, 'notif').text, /NOT reported/);
  const emp = RC.register('workplace', [{link: {role: 'Worker'}, person: p}], d, on, {employerView: true});
  assert.ok(!emp.cols.some((c) => ['spiro', 'notif', 'exp'].includes(c.key)));
  assert.match(cell(emp, 'fit').text, /restrictions: no silica|Fit with restrictions: no silica/);
  assert.ok(!/[=+@]/.test(RC.toCsv(full)[0]));
});

test('site types: custom garbage bin with problems, house distance and totals', () => {
  const def = Object.assign({id: 'd1'}, STY.PRESETS.find((p) => p.key === 'garbage_bin'));
  STY.register([def]);
  const k = STY.typeKey(def);
  assert.ok(Q.PLACE_TYPES[k] && Q.PLACE_TYPES[k].custom);
  const f = Q.PLACE_TYPES[k].fields;
  const cond = f.find((x) => /Condition/.test(x.label));
  const kg = f.find((x) => /kg/.test(x.label));
  const bin = {id: 'b', type: k, lat: 16.3, lon: 80.6, fields: {[cond.key]: 'Overflowing'}, checks: []};
  assert.ok(Q.PLACE_TYPES[k].risky(bin));
  const b = {places: [bin], houses: [{id: 'h1', houseNo: 1, lat: 16.3004, lon: 80.6}, {id: 'h2', houseNo: 2, lat: 16.31, lon: 80.6}],
    visits: [{targetId: 'b', date: '2026-12-10', fields: {[kg.key]: 40}}, {targetId: 'b', date: '2026-12-17', fields: {[kg.key]: 55}}]};
  const d = STY.dashboard(k, b, on);
  assert.strictEqual(d.houses.within, 1); assert.strictEqual(d.houses.far[0].houseNo, 2);
  assert.strictEqual(d.numbers.find((n) => n.key === kg.key).sumRecent, 95);
  assert.throws(() => STY.parseFields('Bad | colour'), /unknown type/);
  STY.register([]);
  assert.ok(!Q.PLACE_TYPES[k]);
});

test('records: adults are not shown childhood vaccines as missed', () => {
  const r = RC.personRecord({id: 'a', dob: '1990-01-01', sex: 'F'}, {}, on);
  assert.strictEqual(r.vaccinesMissed.length, 0);
  const kid = RC.personRecord({id: 'k', dob: '2015-01-01', sex: 'F', vaccines: {Td10: '2025-02-01'}}, {}, on);
  assert.ok(kid.vaccinesMissed.every((x) => /Td/.test(x)) && kid.vaccinesGiven === 1);
});
