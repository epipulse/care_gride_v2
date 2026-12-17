const test = require('node:test');
const assert = require('node:assert');
const F = require('../www/js/forms.js');
const Q = require('../www/js/questions.js');
const C = require('../www/js/core.js');

test('skip logic: pregnancy only for women 15-49; vaccines only under 7', () => {
  const keys = (v) => F.split(Q.PERSON, v).vital.map((q) => q.key);
  const woman = keys({sex: 'F', dob: C.addDays(C.today(), -25 * 366)});
  assert.ok(woman.includes('pregnant') && woman.includes('conditions') && !woman.includes('vaccines'));
  assert.ok(!woman.includes('lmp'));
  assert.ok(keys({sex: 'F', dob: C.addDays(C.today(), -25 * 366), pregnant: 'Yes'}).includes('lmp'));
  const man = keys({sex: 'M', dob: C.addDays(C.today(), -25 * 366)});
  assert.ok(!man.includes('pregnant'));
  const baby = keys({sex: 'F', dob: C.addDays(C.today(), -200)});
  assert.ok(baby.includes('vaccines') && baby.includes('growth') && !baby.includes('conditions'));
});
test('prefills: next numbers, grid answers copied, sex from relation, phone from family', () => {
  const houses = [{houseNo: 3, water: 'Public tap', toilet: 'Own toilet, used', updatedAt: '2026-12-01'}, {houseNo: 7, water: 'Hand pump / borewell', updatedAt: '2026-12-10'}];
  const h = F.newHouse(houses);
  assert.strictEqual(h.values.houseNo, 8);
  assert.strictEqual(h.values.water, 'Hand pump / borewell');
  assert.ok(h.copied.includes('water') && !h.copied.includes('containersWet'));
  assert.strictEqual(F.sexFromRelation('Daughter-in-law'), 'F');
  assert.strictEqual(F.sexFromRelation('Head'), '');
  const fam = {id: 'f1', head: 'Test Head', phone: '9000000000'};
  assert.deepStrictEqual(F.newPerson([], fam), {personNo: 1, relation: 'Head', name: 'Test Head', phone: '9000000000'});
  assert.strictEqual(F.newPerson([{personNo: 1, familyId: 'f1'}, {personNo: 2, familyId: 'f0'}], fam).personNo, 3);
});
test('age to date of birth; crowding', () => {
  assert.strictEqual(F.dobFromAge(40, null, '2026-12-17'), '1986-07-01');
  assert.strictEqual(F.dobFromAge(0, 6, '2026-12-17'), '2026-06-15');
  assert.deepStrictEqual(F.crowding({rooms: 1, areaSqft: 200}, 5), {perRoom: 5, sqftPer: 40, overcrowded: true});
  assert.strictEqual(F.crowding({rooms: 2, areaSqft: 400}, 4).overcrowded, false);
});
test('card seen: all due vaccines filled, nothing in the future', () => {
  const v = F.vaccinesUpToDate({dob: '2026-06-01'}, '2026-12-17');
  for (const id of ['BCG', 'Penta1', 'Penta2', 'Penta3', 'OPV3']) assert.ok(v[id], id);
  assert.ok(!v.MR1, 'MR-1 is at 9 months');
  assert.ok(Object.values(v).every((d) => d <= '2026-12-17'));
});
test('validation catches impossible answers', () => {
  const e = F.validate(Q.HOUSE, {houseNo: 4, containersWet: 2, containersPositive: 3}, {houseNoTaken: [4]});
  assert.ok(e.containersPositive && e.houseNo);
  assert.ok(F.validate(Q.PERSON, {name: 'X', personNo: 1, relation: 'Wife', sex: 'M'}).sex);
  assert.ok(F.validate(Q.PERSON, {name: 'X', personNo: 1, sex: 'F', dob: '2099-01-01'}).dob);
});
test('family changes keep the HDSS ID and the history', () => {
  const p = {id: 'p', hdssId: 'NU0400120302', houseId: 'h1', familyId: 'f1', gridId: 'g'};
  const moved = F.movePerson(p, {houseId: 'h2', familyId: 'f9', relation: 'Wife'}, 'Marriage', '2026-12-17');
  assert.strictEqual(moved.hdssId, 'NU0400120302');
  assert.strictEqual(moved.familyId, 'f9');
  assert.deepStrictEqual(moved.history[0], {date: '2026-12-17', type: 'move', fromHouse: 'h1', fromFamily: 'f1', toHouse: 'h2', toFamily: 'f9', gridFrom: 'g', gridTo: 'g', reason: 'Marriage'});
  const gone = F.exitPerson(moved, 'Died', '2026-12-18');
  assert.ok(!F.isActive(gone) && gone.status === 'died' && gone.history.length === 2);
  const back = F.returnPerson(F.exitPerson(p, 'Migrated out (left the grid)'), null);
  assert.ok(F.isActive(back) && back.history.length === 2);
});
