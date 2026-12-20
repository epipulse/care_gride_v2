const test = require('node:test');
const assert = require('node:assert');
const L = require('../www/js/links.js');

test('names: spelling variants, titles, order and initials', () => {
  assert.strictEqual(L.normName('Smt. Test Lakshmi'), L.normName('Laksmi TEST')); assert.ok(L.nameSim('Smt. Lakshmi Devi', 'Devi Laxmi') >= 0.7);
  assert.ok(L.nameSim('Test Srinivas Rao', 'Rao Sreenivas') >= 0.8);
  assert.ok(L.nameSim('Test Suresh', 'Test Husband') < 0.6, 'one shared word is not a match');
  assert.ok(L.nameSim('Test Ramesh K', 'Test Ramesh Kumar') >= 0.85);
  assert.ok(L.nameSim('Test Ramesh', 'Test Suresh') < L.nameSim('Test Ramesh', 'Test Rammesh'));
});

test('matches: age, sex and phone decide; different sex rules out', () => {
  const people = [
    {id: 'a', name: 'Test Anitha', sex: 'F', dob: '2014-03-01', phone: '9876543210', gridId: 'g1', houseId: 'h1'},
    {id: 'b', name: 'Test Anita', sex: 'F', dob: '1990-01-01', gridId: 'g1', houseId: 'h2'},
    {id: 'c', name: 'Test Anith', sex: 'M', dob: '2014-05-01', gridId: 'g1', houseId: 'h3'}
  ];
  const m = L.findMatches({name: 'Anitha Test', sex: 'F', age: 12, phone: '+91 98765 43210'}, people, {on: '2026-12-17'});
  assert.strictEqual(m[0].person.id, 'a');
  assert.ok(m[0].score >= 90);
  assert.ok(!m.some((x) => x.person.id === 'c'), 'different sex dropped');
  assert.ok(!m.some((x) => x.person.id === 'b') || m.find((x) => x.person.id === 'b').score < m[0].score - 30);
});

test('merge keeps the house record, unions vaccines and growth, re-points records', () => {
  const home = {id: 'h', name: 'Test Ravi', houseId: 'H1', gridId: 'g', vaccines: {BCG: '2025-01-02'}, growth: [{date: '2025-06-01', weightKg: 7}]};
  const school = {id: 's', name: 'Test Ravi', houseId: null, unlocated: true, metAt: 'Test School', dob: '2024-12-30', vaccines: {BCG: '2025-01-01', MR1: '2025-10-01'}, growth: [{date: '2025-09-01', weightKg: 8}]};
  const r = L.merge(school, home);
  assert.strictEqual(r.keepId, 'h');
  assert.strictEqual(r.keep.dob, '2024-12-30');
  assert.deepStrictEqual(r.keep.vaccines, {BCG: '2025-01-01', MR1: '2025-10-01'});
  assert.strictEqual(r.keep.growth.length, 2);
  assert.strictEqual(r.drop.status, 'merged');
  const moves = L.relink('s', 'h', {responses: [{id: 'r1', targetType: 'person', targetId: 's'}], links: [{id: 'l1', personId: 's'}], events: [{id: 'e1', personId: 'x'}]});
  assert.deepStrictEqual(moves.map((x) => x.collection), ['responses', 'links']);
  const twice = L.relink('s', 'h', {links: [{id: 'l1', personId: 's', placeId: 'S', role: 'Student'}, {id: 'l2', personId: 'h', placeId: 'S', role: 'Student'}]});
  assert.deepStrictEqual(twice[0].patch, {id: 'l1', deleted: true}, 'duplicate link dropped');
});

test('roster shows open links only; places of a person', () => {
  const links = [{id: 1, personId: 'p', placeId: 'W', role: 'Worker'}, {id: 2, personId: 'q', placeId: 'W', role: 'Worker', until: '2026-01-01'}, {id: 3, personId: 'p', placeId: 'S', role: 'Student'}];
  const get = (id) => ({id, name: id});
  assert.deepStrictEqual(L.roster('W', links, get, '2026-12-17').map((x) => x.person.id), ['p']);
  assert.strictEqual(L.placesOf('p', links).length, 2);
});

test('met elsewhere: same ID is an exact match; house candidates; settling gives an HDSS ID', () => {
  const LK2 = require('../www/js/links.js');
  const people = [{id: 'a', name: 'Test Ravi Kumar', sex: 'M', pen: '2345 6789 012'}];
  const m = LK2.findMatches({name: 'R. Kumar', pen: '23456789012'}, people);
  assert.deepStrictEqual([m[0].person.id, m[0].score, m[0].why[0]], ['a', 100, 'same school PEN']);
  const members = [{id: 'h1', name: 'Test Raju 6', sex: 'M', personNo: 1, phone: '9876543210'}, {id: 'h2', name: 'Test Spouse 6', sex: 'F', personNo: 2}];
  const un = [
    {id: 'u1', name: 'Test Venkamma', sex: 'F', unlocated: true, parentName: 'Test Raju 6', metAt: 'NCD camp'},
    {id: 'u2', name: 'Test Spouse Six', sex: 'F', unlocated: true, phone: '98765 43210', metAt: 'Workplace'},
    {id: 'u3', name: 'Someone Else', sex: 'M', unlocated: true, parentName: 'Other Person'}
  ];
  const c = LK2.houseCandidates(members, un, {});
  assert.deepStrictEqual(c.map((x) => x.person.id).sort(), ['u1', 'u2']);
  assert.ok(c.find((x) => x.person.id === 'u1').why[0].includes('Test Raju 6'));
  const s = LK2.settle(un[0], {house: {id: 'H', houseNo: 6, gridId: 'G'}, family: {id: 'F'}, grid: {villageCode: 'NU', ward: 4}, members, relation: 'Mother', on: '2026-12-18'});
  assert.deepStrictEqual([s.personNo, s.hdssId, s.unlocated, s.familyId, s.history[0].metAt], [3, 'NU0400060302', false, 'F', 'NCD camp']);
});

test('nearby places: nearest first, typed name wins, closed ones hidden, within 150 m flagged', () => {
  const LK3 = require('../www/js/links.js');
  const me = {lat: 16.3632, lon: 80.5568};
  const places = [
    {id: 'far', type: 'school', name: 'ZP High School Mangalagiri', lat: 16.43, lon: 80.56},
    {id: 'near', type: 'school', name: 'MPP School Nuthakki', lat: 16.3638, lon: 80.5574},
    {id: 'shut', type: 'school', name: 'Old school', lat: 16.3633, lon: 80.5568, status: 'closed'},
    {id: 'wp', type: 'workplace', name: 'Stone crusher', lat: 16.364, lon: 80.557},
    {id: 'nogps', type: 'school', name: 'Primary school (no GPS)'}
  ];
  const a = LK3.nearbyPlaces(me, places, {types: ['school']});
  assert.deepStrictEqual(a.map((x) => x.place.id), ['near', 'far', 'nogps']);
  assert.ok(a[0].likelySame && a[0].d < 150 && !a[1].likelySame);
  assert.deepStrictEqual(LK3.nearbyPlaces(me, places, {types: ['school'], q: 'zp high'}).map((x) => x.place.id), ['far']);
  assert.deepStrictEqual(LK3.nearbyPlaces(null, places, {types: ['school', 'workplace'], q: 'crusher'}).map((x) => x.place.id), ['wp']);
});
