'use strict';
const test = require('node:test');
const assert = require('node:assert');
const CL = require('../www/js/clinic.js');
const CM = require('../www/js/community.js');

const store = {id: 'st1', name: 'PHC store', level: 'phc', facilityId: 'fac1'};
const rec = (o) => Object.assign({storeId: 'st1', facilityId: 'fac1', type: 'receipt', date: '2026-12-01'}, o);

test('quantity from the prescription; earliest expiry given first; partial giving', () => {
  assert.strictEqual(CL.qtyFor({dose: 1, freq: 'TDS', days: 5}), 15);
  assert.strictEqual(CL.qtyFor({dose: 1, freq: 'BD', days: 30}), 60);
  const moves = [rec({id: 'a', itemId: 'amoxicillin', qty: 100, batch: 'LATE', expiry: '2027-12-01'}), rec({id: 'b', itemId: 'amoxicillin', qty: 10, batch: 'SOON', expiry: '2027-02-01'})];
  const plan = CL.dispensePlan([{itemId: 'amoxicillin', qty: 15}], moves, store, '2026-12-20');
  assert.strictEqual(plan.lines[0].give, 15);
  assert.strictEqual(plan.lines[0].picks[0].batch, 'SOON', 'earliest expiry first');
  const part = CL.dispensePlan([{itemId: 'amoxicillin', qty: 15}], moves, store, '2026-12-20', [6]);
  assert.strictEqual(part.lines[0].give, 6);
  assert.strictEqual(part.complete, false);
  const mv = CL.dispenseMoves(part, store, {id: 'o1', personId: 'p1'}, '2026-12-20');
  assert.ok(mv.every((m) => m.type === 'dispense' && m.facilityId === 'fac1' && m.opdId === 'o1'));
  assert.strictEqual(mv.reduce((s, m) => s + Math.abs(m.qty), 0), 6);
});

test('reminders from a prescription: medicine times, refill, review; nothing for lines not given', () => {
  const o = {id: 'o1', date: '2026-12-20', patient: {name: 'Test A'}, rx: [{itemId: 'amlodipine10', dose: 1, freq: 'OD', days: 30}, {itemId: 'amoxicillin', dose: 1, freq: 'TDS', days: 5}],
    dispensed: [{itemId: 'amlodipine10', given: 30}, {itemId: 'amoxicillin', given: 0}], followUp: {date: '2027-01-19', what: 'BP'}};
  const r = CL.remindersFromRx(o);
  const meds = r.filter((x) => x.kind === 'medicine');
  assert.strictEqual(meds.length, 1, 'the medicine not given gets no reminder');
  assert.deepStrictEqual(meds[0].times, ['08:00']);
  assert.ok(r.some((x) => /refill/i.test(x.title + (x.note || ''))), 'refill reminder for a long course');
  assert.ok(r.some((x) => x.when === '2027-01-19' || x.date === '2027-01-19' || x.from === '2027-01-19'), 'review reminder on the follow-up date');
});

test('lab flags and the daily report', () => {
  assert.strictEqual(CL.flag('malaria_rdt', 'Positive'), 'positive');
  assert.strictEqual(CL.flag('malaria_rdt', 'Negative'), '');
  const d = {opd: [{id: 'o1', facilityId: 'fac1', date: '2026-12-20', patient: {sexAge: '3 M'}, visit: 'new', diag: ['diarrhoea'], rx: [{itemId: 'ors', qty: 6}], short: [{itemId: 'zinc', qty: 4}]}, {id: 'o2', facilityId: 'other', date: '2026-12-20', patient: {}}],
    labs: [{facilityId: 'fac1', date: '2026-12-20', testId: 'malaria_rdt', value: 'Positive', flag: 'positive'}], stores: [store], moves: [rec({itemId: 'ors', qty: 100, expiry: '2028-01-01'}), rec({itemId: 'ors', qty: -6, type: 'dispense', date: '2026-12-20'})], consults: []};
  const r = CL.dailyReport(d, 'fac1', '2026-12-20');
  assert.strictEqual(r.opd.total, 1, 'other facilities not counted');
  assert.strictEqual(r.opd.under5, 1);
  assert.strictEqual(r.labTotal, 1);
  assert.ok(r.shortages.some((x) => x.qty === 4));
});

test('OT checklist and the monthly facility score', () => {
  const lists = CL.otLists('major');
  assert.ok(lists.includes('timeout') && lists.includes('signout'));
  const all = {}; for (const k of lists) all[k] = CL.OT[k].items.map(() => true);
  assert.ok(CL.otComplete({kind: 'major', checks: all}));
  all.timeout[0] = false; assert.ok(!CL.otComplete({kind: 'major', checks: all}));
  const s = CL.facilityScore({'0.0': 'yes', '0.1': 'partly', '4.0': 'no'});
  assert.strictEqual(s.sections[0].score, 75, 'scored on answered items');
  assert.strictEqual(s.sections[4].score, 0);
  assert.deepStrictEqual(s.sections[4].gaps, [CL.FACILITY_CHECKS[4][1][0]]);
});

test('phone rules: the facility ledger, the family sees only the prescription', () => {
  const clinic = {mode: 'clinic', facilityId: 'fac1'};
  const mv = {id: 'm1', col: 'stockmoves', storeId: 'st1', facilityId: 'fac1', type: 'dispense', itemId: 'ors', qty: -6};
  assert.ok(CM.writable(clinic, mv, null, 'dC'), 'facility adds its own stock moves');
  assert.strictEqual(CM.writable(clinic, Object.assign({}, mv, {qty: -1}), {rec: mv}, 'dC'), null, 'stock moves cannot be changed afterwards');
  assert.strictEqual(CM.writable(clinic, Object.assign({}, mv, {facilityId: 'fac2'}), null, 'dC'), null, 'not another facility\'s ledger');
  assert.ok(CM.readable(clinic, {col: 'opd', facilityId: 'fac1'}));
  assert.strictEqual(CM.readable(clinic, {col: 'opd', facilityId: 'fac2'}), null);
  for (const col of ['nursing', 'otlist', 'faccheck']) assert.ok(CM.writable(clinic, {id: 'x', col, facilityId: 'fac1'}, null, 'dC'), col);
  const opd = {id: 'o1', col: 'opd', facilityId: 'fac1', familyId: 'F1', personId: 'p1', diagnosis: 'HIV reactive', labs: ['hiv'], vitals: {bp: '1'}, rx: [{itemId: 'ors'}], patient: {name: 'Test A', phone: '9'}, shareWithFamily: true};
  const fam = CM.readable({mode: 'family', familyId: 'F1'}, opd);
  assert.ok(fam && fam.rx, 'family gets the prescription');
  assert.strictEqual(fam.diagnosis, undefined, 'never the diagnosis');
  assert.strictEqual(fam.labs, undefined, 'never the lab tests');
  assert.strictEqual(fam.vitals, undefined);
  assert.strictEqual(CM.readable({mode: 'family', familyId: 'F1'}, Object.assign({}, opd, {shareWithFamily: false})), null, 'not when the doctor did not share it');
  assert.strictEqual(CM.readable({mode: 'family', familyId: 'F2'}, opd), null);
});
