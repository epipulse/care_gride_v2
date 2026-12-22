'use strict';
const test = require('node:test');
const assert = require('node:assert');
const C = require('../www/js/core.js');
const BT = require('../www/js/bites.js');
const AS = require('../www/js/assess.js');
const Q = require('../www/js/questions.js');
const CM = require('../www/js/community.js');
const EN = require('../www/js/engage.js');
const SK = require('../www/js/stock.js');
const on = '2026-12-22', ago = (n) => C.addDays(on, -n), at = {when: on + 'T10:00:00'};
const F = AS.FORMS;
const grid = {id: 'g', centre: {lat: 16.4, lon: 80.5}};
const base = () => ({grid, houses: [{id: 'h', houseNo: '1', lat: 16.4, lon: 80.5}], places: [], responses: [], animals: [],
  people: [{id: 'kid', name: 'Test Kid', dob: '2020-01-01', houseId: 'h'}, {id: 'ad', name: 'Test Adult', dob: '1985-01-01', houseId: 'h'}, {id: 'unk', name: 'Test Unknown', houseId: 'h'}],
  facilities: [{id: 'sub', name: 'Near Subcentre', lat: 16.401, lon: 80.5, services: ['Immunisation']}, {id: 'chc', name: 'Test CHC', lat: 16.45, lon: 80.5, services: ['Anti-snake venom', 'Anti-rabies vaccine']}], events: []});
const run = (events, more) => BT.suggest(Object.assign(base(), {events}, more), on);
const find = (list, k) => list.find((s) => s.key.startsWith(k));

test('bites: snake bite is an urgent alert naming the nearest facility WITH anti-snake venom', () => {
  const a = find(run([{id: 'e', personId: 'ad', houseId: 'h', syndrome: 'snakebite', onset: on}]), 'snake_');
  assert.strictEqual(a.level, 'urgent');
  assert.strictEqual(a.due, on);
  assert.match(a.actions[0], /Test CHC/);
  assert.doesNotMatch(a.actions.join(' '), /Near Subcentre/);
  const none = find(run([{id: 'e', personId: 'ad', houseId: 'h', syndrome: 'snakebite', onset: on}], {facilities: []}), 'snake_');
  assert.match(none.actions[0], /call 108/);
});

test('bites: snake first aid never says to wash; mammal wounds are washed; no dose is stated anywhere', () => {
  const s = BT.FIRST_AID.snake;
  assert.doesNotMatch(s.do.join(' '), /wash|soap/i);
  assert.match(s.dont.join(' '), /tourniquet/);
  assert.match(s.dont.join(' '), /Do not cut, suck, wash/);
  assert.match(BT.FIRST_AID.wild.do.join(' '), /soap and running water for 15 minutes/);
  assert.doesNotMatch(JSON.stringify(BT.FIRST_AID), /\d+\s*(mg|ml|vials?|mcg)/i);
});

test('bites: alerts stop or change with time, outcome and follow-up', () => {
  const e = (x) => [Object.assign({id: 'e', personId: 'ad', houseId: 'h', syndrome: 'snakebite'}, x)];
  assert.ok(find(run(e({onset: ago(10)})), 'snakefu_') && !find(run(e({onset: ago(10)})), 'snake_'));
  assert.ok(!find(run(e({onset: on, outcome: 'Died'})), 'snake'));
  assert.ok(!find(run(e({onset: ago(1), outcome: 'Recovered'})), 'snake_'));
  assert.ok(!find(run(e({onset: C.addDays(on, 3)})), 'snake'), 'a future date gives no alert');
  const r = {id: 'r', formId: 'snakebite', targetId: 'ad', date: on, values: {}, result: {band: 'low'}};
  assert.ok(!find(run(e({onset: on}), {responses: [r]}), 'snake_'), 'follow-up filled');
  assert.ok(find(run(e({onset: on}), {responses: [Object.assign({}, r, {date: ago(100)})]}), 'snake_'), 'an old follow-up does not hide a new bite');
});

test('snakebite form: danger signs, 48 h after venom, day 7 then day 30, harmful first aid, death', () => {
  const f = F.snakebite, s = (v) => f.score(Object.assign({date: ago(1), reached: 'Yes, treated and sent home', signs: ['none']}, v), at);
  assert.strictEqual(s({signs: ['Drooping eyelids']}).label, 'Hospital now');
  assert.strictEqual(s({reached: 'No, not yet'}).band, 'high');
  assert.notStrictEqual(s({date: ago(20), reached: 'No, not yet'}).label, 'Hospital now');
  assert.ok(s({asv: 'Yes', observed: 24}).items.some((x) => /guideline 48/.test(x)));
  assert.ok(!s({asv: 'No, doctor said not needed', observed: 24}).items.length);
  assert.strictEqual(s({asv: 'Yes', observed: 48}).nextDue, C.addDays(ago(1), 7));
  assert.strictEqual(s({date: ago(8), asv: 'Yes', observed: 48}).nextDue, C.addDays(ago(8), 30));
  assert.strictEqual(s({date: ago(40), asv: 'Yes', observed: 48}).nextDue, null);
  assert.strictEqual(s({asv: 'Yes', observed: 48, late: 'Yes'}).band, 'high');
  assert.ok(s({before: ['Tied tightly (tourniquet)']}).actions.some((x) => /no tying/.test(x.text)));
  assert.strictEqual(s({outcome: 'Died'}).label, 'Snake bite death');
});

test('snakebite form: a planned visit becomes an alert; only the latest answer counts', () => {
  const r = (id, date, result) => ({id, formId: 'snakebite', targetId: 'ad', date, at: date, values: {}, result});
  assert.ok(find(run([], {responses: [r('a', ago(6), {band: 'low', nextDue: on})]}), 'btnext_a'));
  assert.ok(!find(run([], {responses: [r('a', ago(6), {band: 'high', label: 'Hospital now'}), r('b', on, {band: 'low'})]}), 'bt'));
  const h = find(run([], {responses: [r('a', on, {band: 'high', label: 'Hospital now', actions: []})]}), 'bt_');
  assert.match(h.actions[0], /Test CHC/);
});

test('scorpion: child or unknown age urgent, adult the same day, signs always urgent', () => {
  const lvl = (personId) => find(run([{id: 'e', personId, houseId: 'h', syndrome: 'scorpion', onset: on}]), 'scorp_').level;
  assert.deepStrictEqual(['kid', 'unk', 'ad'].map(lvl), ['urgent', 'urgent', 'high']);
  const s = (v, age) => F.scorpion_sting.score(Object.assign({date: on, reached: 'No, not yet', signs: ['none']}, v), Object.assign({age}, at));
  assert.deepStrictEqual([s({}, 6).band, s({}, 40).band, s({}, -1).band, s({signs: ['Vomiting'], reached: 'Yes, admitted now'}, 40).band], ['high', 'moderate', 'high', 'high']);
});

test('wild animals: a mammal bite or scratch opens the rabies form; goring alone and crocodiles do not', () => {
  const fl = (values) => BT.flags('p', [], [{targetId: 'p', formId: 'wild_injury', values}]);
  assert.ok(fl({animal: 'Wild pig / boar', injury: ['Bite']}).bitten);
  assert.ok(fl({animal: 'Monkey / langur', injury: ['Scratch or lick on broken skin']}).bitten);
  assert.ok(!fl({animal: 'Wild pig / boar', injury: ['Gored or deep wound']}).bitten);
  assert.ok(!fl({animal: 'Crocodile', injury: ['Bite']}).bitten);
  assert.ok(BT.flags('p', [{personId: 'p', syndrome: 'dogbite'}], []).bitten);
  assert.deepStrictEqual(BT.flags('p', [{personId: 'q', syndrome: 'snakebite'}], []), {bitten: false, snakebit: false, stung: false, wildhurt: false});
  const a = find(run([{id: 'e', personId: 'ad', houseId: 'h', syndrome: 'wildanimal', onset: on}]), 'wild_');
  assert.ok(a.level === 'urgent' && a.actions.some((x) => /Rabies vaccine at Test CHC/.test(x)));
  assert.strictEqual(F.wild_injury.score({animal: 'Bear', injury: ['Trampled, hit or thrown'], reached: 'No, not yet'}).band, 'high');
});

test('bee and wasp stings: allergic-reaction warning, for one day', () => {
  const e = (onset) => [{id: 'e', personId: 'ad', houseId: 'h', syndrome: 'insect', onset}];
  assert.match(find(run(e(on)), 'insect_').actions[0], /swelling of the face/);
  assert.ok(!find(run(e(ago(3))), 'insect_'));
});

test('house risk check, spots, hotspot and grid numbers', () => {
  const all = F.bite_risk.score({items: BT.HOUSE_RISKS.map((r) => r[0])});
  assert.deepStrictEqual([all.pct, all.band, all.actions.length], [100, 'high', BT.HOUSE_RISKS.length]);
  assert.strictEqual(F.bite_risk.score({items: ['none']}).band, 'low');
  assert.ok(Q.PLACE_TYPES.wildlife.risky({status: 'open', fields: {hurt: 1}}) && !Q.PLACE_TYPES.wildlife.risky({status: 'closed', fields: {hurt: 1}}) && !Q.PLACE_TYPES.wildlife.risky({status: 'open', checks: ['none']}));
  const ev = [{id: '1', syndrome: 'snakebite', onset: ago(60), personId: 'ad'}, {id: '2', syndrome: 'scorpion', onset: ago(90), personId: 'kid'}, {id: '3', syndrome: 'snakebite', onset: ago(500), personId: 'kid'}];
  const rs = [2, 5].map((hours, i) => ({id: 'r' + i, formId: 'snakebite', targetId: 't' + i, date: ago(50), values: {hours}, result: {band: 'low'}}));
  const g = BT.gridBites(Object.assign(base(), {events: ev, responses: rs}), on);
  assert.deepStrictEqual([g.snake, g.scorpion, g.medianHours], [1, 1, 3.5]);
  const s = run(ev, {places: [{id: 'w', type: 'wildlife', status: 'open', fields: {hurt: 1}}]});
  assert.ok(find(s, 'bite_hotspot') && find(s, 'wild_spots').level === 'high');
});

test('families can report snake bites, stings and wild animals; references, points and stock exist', () => {
  for (const k of ['nb_snake', 'nb_sting']) assert.ok(CM.REPORT_KINDS[k].urgent && CM.REPORT_KINDS[k].event && CM.EVENT_FIELDS[k].length && EN.REPORT_POINTS[k] > 0, k);
  assert.ok(CM.AGENCIES[CM.REPORT_KINDS.wildlife.agency] && Q.PLACE_TYPES[CM.REPORT_KINDS.wildlife.place]);
  for (const [id, f] of Object.entries(BT.FORMS)) {
    const qs = f.questions({});
    assert.strictEqual(new Set(qs.map((q) => q.key)).size, qs.length, id);
    for (const r of f.refs.concat(...qs.map((q) => q.refs))) assert.ok(Q.REFS[r], id + ' ' + r);
    for (const q of qs) assert.ok(q.why.length > 15, id + '.' + q.key);
  }
  const b = [{id: '1', syndrome: 'snakebite', onset: on, personId: 'ad'}, {id: '2', syndrome: 'scorpion', onset: on, personId: 'ad'}, {id: '3', syndrome: 'wildanimal', onset: on, personId: 'ad'}, {id: '4', syndrome: 'insect', onset: on, personId: 'ad'}];
  for (const s of run(b)) { assert.ok(s.due, s.key); for (const r of s.refs) assert.ok(Q.REFS[r], s.key + ' ' + r); }
  assert.ok(SK.ITEMS.some((x) => x.id === 'asv'));
});

test('alert order: a snake bite or a stung child comes before every other alert', () => {
  const s = run([{id: 'e', personId: 'kid', houseId: 'h', syndrome: 'scorpion', onset: on}, {id: 'w', personId: 'ad', houseId: 'h', syndrome: 'wildanimal', onset: on}]);
  const list = [{key: 'r', level: 'routine', due: on}, {key: 'u', level: 'urgent', due: ago(5)}, {key: 'h', level: 'high', due: on}].concat(s).sort(BT.byUrgency).map((x) => x.key);
  assert.deepStrictEqual(list.slice(0, 2), ['scorp_e', 'u']);
  assert.strictEqual(list[list.length - 1], 'r');
});
