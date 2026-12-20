const test = require('node:test');
const assert = require('node:assert');
const A = require('../www/js/assess.js');
const W = require('../www/js/work.js');
const P = require('../www/js/programs.js');

test('OSH provisions scale with workers (OSH Code thresholds)', () => {
  const ids = (n, hz, ex) => W.applicable(n, hz, ex).map((p) => p.id);
  assert.ok(!ids(50).includes('creche'), 'creche is for MORE than 50');
  assert.ok(ids(51).includes('creche'));
  assert.ok(ids(100).includes('canteen'));
  assert.ok(!ids(300).includes('safetyOfficer'));
  assert.ok(ids(300, true).includes('safetyOfficer'), '250+ in a hazardous process');
  assert.ok(ids(5, false, ['silica']).includes('lev') && !ids(5).includes('lev'));
});

test('silica worker with symptoms: high, tests and notifiable-disease referral', () => {
  const ex = W.EXPOSURES.filter((e) => ['silica', 'noise'].includes(e.id)).map((e) => e.label);
  const r = A.FORMS.work_exposure.score({purpose: 'Periodic (exposed worker)', years: 8, exposures: ex, ppe: ['Dust mask (cloth / surgical)'], cough: 'Yes', breath: 'No', wheeze: 'No', hearing: 'No', lastExam: 'Never'}, {age: 35});
  assert.strictEqual(r.band, 'high');
  assert.deepStrictEqual(r.tests.sort(), ['audio', 'cxr', 'spiro']);
  assert.ok(r.actions.some((a) => /s\.12/.test(a.text)));
  const pre = A.FORMS.work_exposure.score({purpose: 'Pre-placement (before starting a job)', exposures: ex}, {age: 22});
  assert.ok(/Pre-placement exam/.test(pre.actions[0].text));
  // exposure answers make spirometry / X-ray due in the screening list
  const person = {id: 'p1', dob: '1990-01-01', sex: 'M', gridId: 'g'};
  const due = A.screeningsDue(person, [{formId: 'work_exposure', targetId: 'p1', date: '2026-12-01', values: {years: 8}, result: {exposures: ['silica', 'noise']}}], {}, '2026-12-17');
  assert.ok(['spiro', 'cxr', 'audio'].every((id) => due.some((d) => d.test.id === id && d.isDue)));
});

test('coverage survey: fully immunised, drop-out and zero-dose', () => {
  const on = '2026-12-17';
  const full = {BCG: 1, OPV0: 1, HepB0: 1, Penta1: 1, Penta2: 1, Penta3: 1, OPV1: 1, OPV2: 1, OPV3: 1, MR1: 1};
  const kids = [
    {id: 'a', dob: '2025-08-01', vaccines: full},
    {id: 'b', dob: '2025-07-01', vaccines: {BCG: 1, Penta1: 1}},
    {id: 'c', dob: '2025-06-01', vaccines: {}}
  ];
  const c = P.coverage(kids, on);
  assert.strictEqual(c.children12to23, 3);
  assert.strictEqual(c.Penta1, 67);
  assert.strictEqual(c.dropoutPenta1to3, 50);
  assert.ok(c.zeroDose >= 1);
});
