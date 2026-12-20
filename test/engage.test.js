'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {spawn} = require('child_process');
const EN = require('../www/js/engage.js');
const CM = require('../www/js/community.js');

test('points count only checked reports, with caps; levels and gifts', () => {
  const ev = EN.familyEvents({
    reports: [{kind: 'nb_bite', status: 'accepted', acceptedOn: '2026-12-10'}, {kind: 'breeding', status: 'closed', acceptedOn: '2026-12-01', closedOn: '2026-12-05'},
      {kind: 'nb_birth', status: 'new'}, {kind: 'garbage', status: 'rejected'}],
    meals: [{date: '2026-12-10', photo: 'x'}, {date: '2026-12-10', photo: 'y'}, {date: '2026-12-11'}],
    pantry: [{date: '2026-12-07'}, {date: '2026-12-08'}],
    purchases: [{date: '2026-12-10', items: [1]}, {date: '2026-12-10', items: []}, {date: '2026-12-10', items: [1]}, {date: '2026-12-10', by: 'shop', items: [1]}],
    reminders: [{kind: 'medicine', log: {'2026-12-10': ['08:00', '20:30'], '2026-12-11': ['08:00']}}]
  });
  const sum = (w) => ev.filter((e) => e.what.startsWith(w)).reduce((s, e) => s + e.pts, 0);
  assert.strictEqual(sum('Report checked'), 30 + 20, 'only checked reports count; new and rejected earn nothing');
  assert.strictEqual(sum('Problem fixed'), EN.FIXED_BONUS);
  assert.strictEqual(sum('Meal'), 3 + 1, 'one meal a day');
  assert.strictEqual(sum('Food record'), 2 + 1, 'two food records a day, shop records not counted');
  assert.strictEqual(sum('Medicines'), 2, 'one point a day');
  const st = EN.standing([{date: '2026-12-10', pts: 320}], 'family', {family: {2: 'Our own gift'}}, [{level: 2, status: 'given', givenOn: '2026-12-12'}]);
  assert.strictEqual(st.level.n, 3);
  assert.strictEqual(st.toNext, 700 - 320);
  assert.deepStrictEqual(st.gifts.map((g) => [g.level, g.gift, g.claim && g.claim.status]), [[2, 'Our own gift', 'given'], [3, EN.GIFTS.family[3], null]]);
  const staff = EN.staffEvents({houses: [{by: 'Test Staff', date: '2026-12-01'}, {by: 'Someone else', date: '2026-12-01'}], visits: [], responses: [], reports: [{acceptedBy: 's1', acceptedOn: '2026-12-02'}], requests: [{status: 'done', takenById: 's1', doneOn: '2026-12-03'}], consults: []}, {id: 's1', name: 'Test Staff'});
  assert.strictEqual(staff.reduce((s, e) => s + e.pts, 0), 5 + 2 + 5);
});

test('reminders: due days, ticks, notifications', () => {
  const daily = {id: 'a', kind: 'medicine', title: 'BP tablet', times: ['08:00', '20:30'], repeat: 'daily', start: '2026-12-01', until: '2026-12-31'};
  const once = {id: 'b', kind: 'appointment', title: 'ANC', times: ['10:00'], repeat: 'once', date: '2026-12-20'};
  const weekly = {id: 'c', kind: 'stock', times: ['10:00'], repeat: 'weekly', weekday: 0};
  assert.ok(EN.dueOn(daily, '2026-12-18') && !EN.dueOn(daily, '2027-01-01') && !EN.dueOn(daily, '2026-11-30'));
  assert.ok(EN.dueOn(once, '2026-12-20') && !EN.dueOn(once, '2026-12-21'));
  assert.ok(EN.dueOn(weekly, '2026-12-20') && !EN.dueOn(weekly, '2026-12-18'), '20 Dec 2026 is a Sunday');
  assert.ok(!EN.dueOn(Object.assign({}, daily, {stopped: true}), '2026-12-18'));
  const t = EN.today([daily, once], '2026-12-18');
  assert.deepStrictEqual(t.map((x) => x.time), ['08:00', '20:30']);
  const log = EN.tick(daily, '2026-12-18', '08:00');
  assert.deepStrictEqual(log, {'2026-12-18': ['08:00']});
  assert.ok(EN.today([Object.assign({}, daily, {log})], '2026-12-18')[0].done);
  const n = EN.notifications([daily, once, weekly], new Date(2026, 11, 18, 9, 0));
  assert.deepStrictEqual(n.filter((x) => x.extra.rid === 'a').map((x) => x.schedule.on), [{hour: 8, minute: 0}, {hour: 20, minute: 30}]);
  assert.strictEqual(n.filter((x) => x.extra.rid === 'b').length, 2, 'the evening before, and at the time');
  assert.deepStrictEqual(n.find((x) => x.extra.rid === 'c').schedule.on, {weekday: 1, hour: 10, minute: 0});
});

test('clinic phones: only their facility, only the reply fields; families tick team reminders; gift claims', () => {
  const clin = {mode: 'clinic', facilityId: 'PHC1'};
  const c = {id: 'c1', col: 'consults', rev: 1, facilityId: 'PHC1', personId: 'P1', status: 'sent', question: 'BP high', followUp: null, patient: {name: 'Test A'}};
  assert.ok(CM.readable(clin, c));
  assert.strictEqual(CM.readable(clin, Object.assign({}, c, {facilityId: 'PHC2'})), null);
  assert.strictEqual(CM.readable(clin, {id: 'p', col: 'people', name: 'x'}), null, 'no household records');
  assert.strictEqual(CM.writable(clin, Object.assign({}, c, {id: 'c9'}), null, 'dC'), null, 'cannot invent a field consultation');
  const rep = CM.writable(clin, Object.assign({}, c, {rev: 2, status: 'advised', advice: 'Increase dose', personId: 'HACK', question: 'changed', followUp: {date: '2026-12-25', what: 'BP', done: true}}), {rec: c, from: 't'}, 'dC');
  assert.deepStrictEqual([rep.status, rep.advice, rep.personId, rep.question, rep.followUp.done], ['advised', 'Increase dose', 'P1', 'BP high', false]);
  const withFu = Object.assign({}, c, {followUp: {date: '2026-12-25', what: 'BP'}});
  const r2 = CM.writable(clin, Object.assign({}, withFu, {rev: 2, followUp: {date: '2026-12-26', what: 'BP', done: true}}), {rec: withFu, from: 't'}, 'dC');
  assert.ok(r2.followUp.date === '2026-12-26' && !r2.followUp.done, 'only the field team marks a follow-up done');
  assert.strictEqual(CM.writable(clin, {id: 'm1', col: 'messages', rev: 1, facilityId: 'PHC1', from: 'field', text: 'hi'}, null, 'dC').from, 'clinic');
  assert.strictEqual(CM.writable(clin, {id: 'm2', col: 'messages', rev: 1, facilityId: 'PHC2', text: 'hi'}, null, 'dC'), null);
  assert.ok(CM.writable(clin, {id: 'c2', col: 'consults', rev: 1, facilityId: 'PHC1', direction: 'facility-to-field', followUp: {date: '2026-12-20', what: 'TB tablets'}}, null, 'dC'));
  // family ticks a reminder the team set, but cannot rewrite it
  const fam = {mode: 'family', familyId: 'F1'};
  const rem = {id: 'r1', col: 'reminders', rev: 1, familyId: 'F1', title: 'Iron tablet', device: 'team', log: {}};
  const t = CM.writable(fam, Object.assign({}, rem, {rev: 2, title: 'changed', log: {'2026-12-18': ['08:00']}}), {rec: rem, from: 'team'}, 'dF');
  assert.deepStrictEqual([t.title, t.log['2026-12-18']], ['Iron tablet', ['08:00']]);
  const claim = CM.writable(fam, {id: 'g1', col: 'rewards', rev: 1, familyId: 'F1', level: 3, status: 'given'}, null, 'dF');
  assert.strictEqual(claim.status, 'asked', 'a family can only ask; the team records it as given');
  assert.strictEqual(CM.writable(fam, Object.assign({}, claim, {rev: 2, status: 'given'}), {rec: claim, from: 'dF'}, 'dF'), null, 'nor mark its own claim as given');
  assert.ok(CM.REPORT_KINDS.nb_bite.event && CM.REPORT_KINDS.nb_bite.urgent && CM.EVENT_FIELDS.nb_bite.length);
});

test('server: a doctor joins, is approved for one facility, replies, and sees nothing else', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-'));
  const port = 19000 + Math.floor(Math.random() * 1000);
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'server.js')], {env: Object.assign({}, process.env, {PORT: port, DATA_DIR: dir, SYNC_TOKEN: 'team-token-123456', ADMIN_TOKEN: 'admin-token-123456', OLLAMA_URL: 'http://127.0.0.1:9'}), stdio: 'ignore'});
  const base = 'http://127.0.0.1:' + port;
  try {
    for (let i = 0; i < 50; i++) { try { await fetch(base + '/api/health'); break; } catch (e) { await new Promise((r) => setTimeout(r, 100)); } }
    const J = async (p, body, tok) => { const r = await fetch(base + p, {method: body ? 'POST' : 'GET', headers: Object.assign({'Content-Type': 'application/json'}, tok ? {Authorization: 'Bearer ' + tok} : {}), body: body ? JSON.stringify(body) : undefined}); return {status: r.status, j: await r.json()}; };
    const sync = (tok, device, changes) => J('/api/sync', {device, since: 0, changes: changes || []}, tok);
    const team = 'team-token-123456';
    const jc = (await J('/api/join', {mode: 'clinic', name: 'Test Doctor', phone: '9000000001', facilityName: 'Test PHC', post: 'Medical Officer', regNo: 'TEST-1'})).j;
    const join = (await sync(team, 'T')).j.records.find((r) => r.col === 'joins');
    assert.strictEqual(join.facilityName, 'Test PHC');
    await sync(team, 'T', [Object.assign({}, join, {status: 'approved', facilityId: 'PHC1', rev: 2}),
      {id: 'c1', col: 'consults', rev: 1, facilityId: 'PHC1', personId: 'P1', status: 'sent', question: 'BP?', patient: {name: 'Test A'}},
      {id: 'c2', col: 'consults', rev: 1, facilityId: 'PHC2', personId: 'P2', status: 'sent', question: 'other'},
      {id: 'pe1', col: 'people', rev: 1, name: 'Test A'}]);
    const got = (await J('/api/join/' + jc.id + '?s=' + jc.secret)).j;
    assert.ok(got.status === 'approved' && got.scope.facilityId === 'PHC1' && got.scope.mode === 'clinic');
    const recs = (await sync(got.token, 'dC')).j.records;
    assert.deepStrictEqual(recs.filter((r) => r.col !== 'config').map((r) => r.id), ['c1'], 'only its own facility, no household records');
    await sync(got.token, 'dC', [Object.assign({}, recs.find((r) => r.id === 'c1'), {rev: 2, status: 'advised', advice: 'Amlodipine 10 mg', personId: 'X'}),
      {id: 'm1', col: 'messages', rev: 1, facilityId: 'PHC1', consultId: 'c1', text: 'Check in 2 weeks', at: '2026-12-18T10:00:00Z'}]);
    const back = (await sync(team, 'T')).j.records;
    const c1 = back.find((r) => r.id === 'c1');
    assert.deepStrictEqual([c1.status, c1.advice, c1.personId], ['advised', 'Amlodipine 10 mg', 'P1']);
    assert.strictEqual(back.find((r) => r.id === 'm1').from, 'clinic');
    assert.strictEqual((await J('/api/admin/status', null, 'admin-token-123456')).j.devices.clinic, 1);
  } finally { srv.kill(); fs.rmSync(dir, {recursive: true, force: true}); }
});
