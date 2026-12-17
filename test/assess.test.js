const test = require('node:test');
const assert = require('node:assert');
const A = require('../www/js/assess.js');
const Q = require('../www/js/questions.js');
const GD = require('../www/js/govdata.js');
const ON = '2026-12-17';
const lib = A.library([]);
const score = (id, v, ctx) => A.findForm(lib, id).score(v, Object.assign({ageDays: 12000, age: 33, sex: 'F'}, ctx || {}));

test('every form, question and checklist item cites references that exist', () => {
  for (const f of lib) {
    for (const r of f.refs) assert.ok(Q.REFS[r], f.id + ' ' + r);
    for (const q of f.questions({ageDays: 400, age: 1.1, sex: 'F'}).concat(f.questions({ageDays: 15000, age: 41, sex: 'M'}))) {
      assert.ok(q.why, f.id + '.' + q.key + ' has a reason');
      for (const r of q.refs) assert.ok(Q.REFS[r], f.id + '.' + q.key + ' ' + r);
    }
  }
  for (const i of A.ENV_ITEMS.concat(A.BEHAV)) for (const r of i.refs) assert.ok(Q.REFS[r], r);
});

test('CBAC: points by age, tobacco, waist (sex-specific), activity, family history; > 4 flags screening', () => {
  const low = A.cbacScore({tobacco: 'Never', alcohol: 'No', waist: 78, activity: 'Yes', family: 'No'}, {age: 35, sex: 'F'});
  assert.strictEqual(low.score, 0);
  const hi = A.cbacScore({tobacco: 'Daily', alcohol: 'No', waist: 95, activity: 'No', family: 'Yes'}, {age: 52, sex: 'M'});
  assert.strictEqual(hi.score, 2 + 2 + 1 + 1 + 2); // age 50+=2, tobacco 2, waist 91-100 men=1, activity 1, family 2
  assert.strictEqual(hi.band, 'high');
  assert.strictEqual(A.cbacScore({waist: 85}, {age: 30, sex: 'F'}).score, 1);
  assert.strictEqual(A.cbacScore({waist: 85}, {age: 30, sex: 'M'}).score, 0);
});

test('diet recall: MDD-W counts groups, 5+ met, actions name missing groups', () => {
  const r = score('diet24', {groups: A.MDDW.slice(0, 3), junk: ['none']});
  assert.strictEqual(r.score, 3);
  assert.strictEqual(r.band, 'moderate');
  assert.match(r.label, /MDD-W 3\/10 \(not met\)/);
  assert.match(r.actions[0].text, /Dark green leafy|Meat|Eggs|Milk|Nuts/);
  const ok = score('diet24', {groups: A.MDDW.slice(0, 6)});
  assert.strictEqual(ok.band, 'low');
  const child = score('diet24', {groups: A.IYCF8.slice(0, 5)}, {ageDays: 400, age: 1.1});
  assert.match(child.label, /MDD \(IYCF\) 5\/8 \(met\)/);
});

test('household diet: per-person oil, salt, sugar; reuse and vanaspati flagged', () => {
  const r = score('household_diet', {groups: ['Cereals (rice, wheat, ragi, jowar)', 'Vegetables', 'Oils and fats'], members: 4, oilLitres: 6, saltKg: 1.5, sugarKg: 2, reuse: 'Always', oilTypes: ['Palm / palmolein', 'Vanaspati / dalda'], fry: 'Weekly', pickle: 'Yes'});
  assert.strictEqual(r.perPerson.oil, Math.round((6 * 910) / 4 / 30)); // ≈45 g
  assert.strictEqual(r.perPerson.salt, 13);
  assert.strictEqual(r.perPerson.sugar, 17);
  assert.strictEqual(r.band, 'high');
  assert.ok(r.items.some((x) => /re-used/.test(x)) && r.items.some((x) => /vanaspati/.test(x)));
  assert.ok(r.actions.some((a) => /re-use frying oil/.test(a.text)));
});

test('personal history: AUDIT-C cut-offs differ by sex; pack-years; PHQ-2 ≥ 3', () => {
  const v = {smoke: 'Bidi', perDay: 20, years: 25, firstUse: 'Within 5 minutes', a1: '2-4 times a month', a2: '3 or 4', a3: 'Less than monthly', phq1: 'Several days', phq2: 'More than half the days'};
  const m = score('personal', v, {sex: 'M', age: 45});
  assert.strictEqual(m.audit, 2 + 1 + 1);
  assert.strictEqual(m.packYears, 25);
  assert.ok(m.items.some((x) => /AUDIT-C 4/.test(x)));
  assert.ok(m.items.some((x) => /PHQ-2 score 3/.test(x)));
  assert.strictEqual(m.band, 'high');
  const w = score('personal', Object.assign({}, v, {a1: 'Monthly or less', a2: '3 or 4', a3: 'Less than monthly', smoke: 'Never', firstUse: '', phq1: 'Not at all', phq2: 'Not at all'}), {sex: 'F'});
  assert.strictEqual(w.audit, 3);
  assert.ok(w.items.some((x) => /hazardous/.test(x)), 'women: 3 is positive');
  const m3 = score('personal', {a1: 'Monthly or less', a2: '3 or 4', a3: 'Less than monthly'}, {sex: 'M'});
  assert.ok(!m3.items.some((x) => /hazardous/.test(x)), 'men: 3 is not positive');
});

test('house checklists: weights, auto items, band', () => {
  const r = score('house_env', {items: [A.ENV_ITEMS[0].text, A.ENV_ITEMS[3].text]}, {overcrowded: true});
  assert.strictEqual(r.score, 3 + 3 + 3);
  assert.ok(r.items.some((x) => /Overcrowded/.test(x)));
  const b = score('house_behav', {hwToilet: 'Never', store: 'No', smokeIn: 'Yes', treat: 'Yes'});
  assert.strictEqual(b.score, 6);
  assert.strictEqual(b.actions.length, 3);
});

test('measurements: noise vs CPCB zone limit (day/night), PM2.5 AQI category, heat index', () => {
  const day = A.classifyMeasure({zone: 'Residential', noise: 62}, '2026-05-10T11:00:00');
  assert.strictEqual(day.layers.noise.limit, 55);
  assert.strictEqual(day.layers.noise.level, 'amber');
  const night = A.classifyMeasure({zone: 'Residential', noise: 62}, '2026-05-10T23:00:00');
  assert.strictEqual(night.layers.noise.limit, 45);
  assert.strictEqual(night.layers.noise.level, 'red');
  assert.strictEqual(A.classifyMeasure({pm25: 95}).layers.pm25.category, 'Poor');
  assert.strictEqual(A.classifyMeasure({pm25: 25}).layers.pm25.category, 'Good');
  const hi = A.heatIndexC(35, 60);
  assert.ok(hi > 44 && hi < 47, 'NOAA table: 35 °C, 60% ≈ 45 °C, got ' + hi);
  assert.strictEqual(A.heatBand(hi), 'Danger');
  assert.ok(Math.abs(A.heatIndexC(25, 50) - 24.9) < 0.3);
  assert.strictEqual(A.measureInterval(5), 1);
  assert.strictEqual(A.measureInterval(12), 7);
  assert.strictEqual(A.measureInterval(8), 30);
});

test('suggestions: eligibility by age, due dates, high risk rechecks sooner', () => {
  const adult = A.suggest(lib, 'person', {}, {ageDays: 15000, age: 41, sex: 'F'}, [], ON).map((s) => s.formId);
  assert.ok(adult.includes('cbac') && adult.includes('diet24') && adult.includes('personal') && !adult.includes('iycf'));
  const baby = A.suggest(lib, 'person', {}, {ageDays: 100, age: 0.27, sex: 'M'}, [], ON).map((s) => s.formId);
  assert.deepStrictEqual(baby.sort(), ['iycf']);
  const done = [{formId: 'cbac', date: '2026-10-01', result: {band: 'low'}}];
  assert.ok(!A.suggest(lib, 'person', {}, {ageDays: 15000, age: 41}, done, ON).find((s) => s.formId === 'cbac').isDue);
  const high = [{formId: 'cbac', date: '2026-09-01', result: {band: 'high'}}];
  assert.ok(A.suggest(lib, 'person', {}, {ageDays: 15000, age: 41}, high, ON).find((s) => s.formId === 'cbac').isDue);
  const aw = A.suggest(lib, 'place', {type: 'anganwadi'}, {}, [{formId: 'school_screen', date: '2026-05-01', result: {band: 'low'}}], ON);
  assert.ok(aw[0].isDue, 'Anganwadi screening every 6 months');
});

test('custom forms: parse, risky options score, errors are clear', () => {
  const f = A.parseCustom({id: 'x', title: 'Rodent check', lines: 'Rats seen | yesno | Yes*, No\nGrain stored | select | Closed tin, Open sack* | Rats eat grain\n# comment\nNote | text'});
  assert.strictEqual(f.questions().length, 3);
  const r = f.score({q1: 'Yes', q2: 'Closed tin'});
  assert.strictEqual(r.score, 1);
  assert.strictEqual(r.max, 2);
  assert.throws(() => A.parseCustom({id: 'y', lines: 'Bad | colour'}), /unknown type/);
  assert.throws(() => A.parseCustom({id: 'y', lines: 'Pick | select'}), /options/);
  assert.strictEqual(A.library([{id: 'bad', lines: ''}]).length, Object.keys(A.FORMS).length, 'broken drafts are skipped');
});

test('house risk: scaled over known parts; grid score and score actions', () => {
  const h = {id: 'h1', houseNo: 1, water: 'Open well', fuel: 'Wood / crop waste', toilet: 'Open defecation', entoDate: '2026-12-10', containersPositive: 2};
  const responses = [
    {id: 'r1', formId: 'house_env', targetId: 'h1', date: '2026-12-01', result: {pct: 80, actions: [{text: 'Fix it', refs: ['jmp']}]}},
    {id: 'r2', formId: 'house_behav', targetId: 'h1', date: '2026-12-01', result: {pct: 60, actions: []}}];
  const r = A.houseRisk(h, {responses, on: ON, crowding: {perRoom: 4, overcrowded: true}});
  assert.ok(r.complete);
  assert.strictEqual(r.score, Math.round(28 + 18 + 10 + 10 + 5 + 10));
  assert.strictEqual(r.band, 'high');
  const partial = A.houseRisk({id: 'h2', water: 'Piped into house'}, {responses: [], on: ON});
  assert.strictEqual(partial.score, 0);
  assert.ok(!partial.complete);
  const b = {grid: {id: 'g', centre: {lat: 16.4, lon: 80.6}}, houses: [h, {id: 'h2', houseNo: 2}], people: [], places: [{id: 's1', type: 'school', name: 'ZPHS', lat: 16.401, lon: 80.6}], events: [], visits: [], tasks: [], responses};
  const g = A.gridScore(b, ON);
  assert.strictEqual(g.parts[0].value, 100);
  const keys = A.scoreActions(b, ON).map((s) => s.key);
  assert.ok(keys.includes('hrisk_h1') && keys.includes('grid_wash') && keys.includes('school_s1'));
});

test('government CSV import: columns guessed, facility level from text, radius and duplicates', () => {
  const csv = '﻿Facility Name,Facility Type,Latitude,Longitude,NIN\r\nPHC Nidamarru,Primary Health Centre,16.40,80.60,111\r\n"Sub Centre, Kuragallu",Sub Centre,16.41,80.61,222\r\nFar CHC,CHC,17.5,81.0,333\r\nNo GPS,PHC,,,444\r\nPHC Nidamarru,Primary Health Centre,16.40,80.60,111\r\n';
  const p = GD.parse(csv);
  const m = GD.guessColumns(p.head, 'facilities');
  assert.deepStrictEqual(m, {name: 'Facility Name', level: 'Facility Type', lat: 'Latitude', lon: 'Longitude', code: 'NIN'});
  const r = GD.toRecords(p, {target: 'facilities', source: 'NIN list', centre: {lat: 16.4, lon: 80.6}, radius: 10000});
  assert.strictEqual(r.records.length, 2);
  assert.strictEqual(r.records[0].rec.level, 'phc');
  assert.strictEqual(r.records[1].rec.level, 'sc');
  assert.strictEqual(r.records[1].rec.name, 'Sub Centre, Kuragallu');
  assert.strictEqual(r.duplicates, 1);
  assert.deepStrictEqual(r.skipped.map((s) => s.reason), ['outside 10000 m', 'no coordinates (radius filter on)']);
  const all = GD.toRecords(p, {target: 'facilities', existing: [{code: '111'}]});
  assert.strictEqual(all.records.length, 3, 'no radius keeps rows without GPS; existing code is a duplicate');
  assert.strictEqual(GD.levelFrom('Area Hospital Mangalagiri'), 'sdh');
  assert.strictEqual(GD.levelFrom('YSR Village Health Clinic'), 'sc');
  const s = GD.toRecords(GD.parse('School Name,UDISE Code,Total Enrolment\nMPPS Kuragallu,28171234,120\n'), {target: 'places:school', gridId: 'g'});
  assert.deepStrictEqual(s.records[0].rec.fields, {enrolled: '120'});
  assert.strictEqual(s.records[0].rec.code, '28171234');
  assert.match(GD.template('places:food'), /^name,code,lat,lon,cards,village/);
});

test('screening plan: eligibility, coverage, due list, camp vs house visits, cost', () => {
  const people = [];
  for (let i = 0; i < 20; i++) people.push({id: 'a' + i, sex: i % 2 ? 'M' : 'F', dob: '1980-01-01'});
  people.push({id: 'k1', sex: 'F', dob: '2025-06-01'});
  const responses = [{formId: 'screening', targetId: 'a0', date: '2026-11-01', values: {test: 'bp', result: 'Abnormal: referred'}}];
  const plan = A.screeningPlan(people, responses, {}, ON);
  const bp = plan.find((x) => x.id === 'bp');
  assert.strictEqual(bp.eligible, 20);
  assert.strictEqual(bp.screened, 1);
  assert.strictEqual(bp.positive, 1);
  assert.strictEqual(bp.due.length, 19);
  assert.match(bp.mode, /Camp/);
  assert.strictEqual(plan.find((x) => x.id === 'cervix').eligible, 10);
  assert.strictEqual(plan.find((x) => x.id === 'sugar').totalCost, 20 * 15);
  assert.ok(!plan.find((x) => x.id === 'sickle'), 'sickle cell only where the grid is marked as a sickle-cell area');
  assert.ok(A.screeningPlan(people, [], {sickleArea: 'Yes'}, ON).find((x) => x.id === 'sickle'));
  const kid = A.screeningsDue(people[20], [], {}, ON).map((x) => x.test.id);
  assert.deepStrictEqual(kid.sort(), ['hb', 'leprosy', 'muac']);
  for (const t of A.SCREENINGS) for (const r of t.refs) assert.ok(Q.REFS[r], t.id + ' ' + r);
});
