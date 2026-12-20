'use strict';
const test = require('node:test');
const assert = require('node:assert');
const CM = require('../www/js/community.js');
const path = require('path');
const fs = require('fs');
const os = require('os');
const {spawn} = require('child_process');

test('phone rules: families, shops and departments see and change only their own records', () => {
  const fam = {mode: 'family', familyId: 'F1'}, shop = {mode: 'shop', shopId: 'S1'}, mun = {mode: 'agency', agency: 'municipal'};
  const order = {id: 'o1', col: 'orders', rev: 1, familyId: 'F1', shopId: 'S1', status: 'placed', lines: [{name: 'Rice', qty: 2}], total: 100, deliverTo: {phone: '9'}};
  assert.ok(CM.readable(fam, order) && CM.readable(shop, order));
  assert.strictEqual(CM.readable({mode: 'family', familyId: 'F2'}, order), null);
  assert.strictEqual(CM.readable({mode: 'team'}, order), null, 'team never sees orders');
  assert.strictEqual(CM.readable({mode: 'team'}, {col: 'credit', shopId: 'S1'}), null, 'team never sees credit books');
  assert.strictEqual(CM.readable(fam, {col: 'people', familyId: 'F1'}), null, 'no health records on family phones');
  assert.ok(CM.readable(fam, {col: 'catalog', shopId: 'S9'}), 'any family sees shop price lists');
  // family places an order; shop moves it on but cannot change what was ordered
  assert.ok(CM.writable(fam, order, null, 'dF'));
  assert.strictEqual(CM.writable(fam, Object.assign({}, order, {status: 'delivered'}), null, 'dF'), null);
  const cur = {rec: order, from: 'dF'};
  const acc = CM.writable(shop, Object.assign({}, order, {status: 'accepted', total: 1, lines: [], rev: 2}), cur, 'dS');
  assert.deepStrictEqual([acc.status, acc.total, acc.lines.length, acc.rev], ['accepted', 100, 1, 2]);
  assert.strictEqual(CM.writable(shop, Object.assign({}, order, {status: 'cancelled', rev: 2}), cur, 'dS'), null, 'only the family cancels');
  assert.strictEqual(CM.writable({mode: 'shop', shopId: 'S2'}, Object.assign({}, order, {status: 'accepted', rev: 2}), cur, 'dX'), null);
  assert.strictEqual(CM.writable(fam, Object.assign({}, order, {status: 'cancelled', rev: 2}), cur, 'dF').status, 'cancelled');
  // a family report starts as new whatever the phone says; once the volunteer has checked it, the family cannot change it
  const rep = {id: 'r1', col: 'reports', rev: 1, familyId: 'F1', kind: 'garbage', status: 'closed', lat: 16.3, lon: 80.5, photo: 'x'};
  assert.strictEqual(CM.writable(fam, rep, null, 'dF').status, 'new');
  const checked = {rec: Object.assign({}, rep, {status: 'accepted', agency: 'municipal', rev: 2}), from: 'team'};
  assert.strictEqual(CM.writable(fam, Object.assign({}, rep, {rev: 3, status: 'new'}), checked, 'dF'), null);
  // the department sees the checked report without who reported it, and can only mark progress
  const seen = CM.readable(mun, checked.rec);
  assert.ok(seen && seen.familyId === undefined && seen.photo === 'x');
  assert.strictEqual(CM.readable(mun, rep), null, 'unchecked reports are not sent to departments');
  assert.strictEqual(CM.readable({mode: 'agency', agency: 'vet'}, checked.rec), null);
  const done = CM.writable(mun, {id: 'r1', col: 'reports', rev: 3, status: 'done', action: {note: 'lifted', photo: 'y'}, familyId: 'HACK', agency: 'vet'}, checked, 'dM');
  assert.deepStrictEqual([done.status, done.familyId, done.agency, done.action.note], ['done', 'F1', 'municipal', 'lifted']);
  assert.strictEqual(CM.writable(mun, {id: 'r1', col: 'reports', rev: 3, status: 'closed'}, checked, 'dM'), null, 'only the volunteer confirms');
  assert.strictEqual(CM.writable(shop, {id: 'g', col: 'shopgrade', shopId: 'S1', grade: 'A', rev: 1}, null, 'dS'), null, 'shops cannot grade themselves');
  assert.strictEqual(CM.writable(fam, {id: 'p', col: 'people', familyId: 'F1', rev: 1}, null, 'dF'), null);
});

test('shop helpers: grade, credit book, sales, order total, order becomes a purchase, nearby shops', () => {
  assert.strictEqual(CM.shopGrade({inspected: '2026-12-01', checks: ['none']}).grade, 'A');
  assert.strictEqual(CM.shopGrade({inspected: '2026-12-01', checks: ['a', 'b']}).grade, 'B');
  assert.strictEqual(CM.shopGrade({inspected: '2026-12-01', checks: ['a', 'b', 'c']}).grade, 'C');
  assert.strictEqual(CM.shopGrade({checks: []}).grade, null);
  const book = CM.creditBook([{who: 'F:1', label: 'A', amount: 500, date: '2026-12-01'}, {who: 'F:1', amount: -200, date: '2026-12-05'}, {who: 'N:b', label: 'B', amount: -50, date: '2026-12-02'}]);
  assert.deepStrictEqual([book.list[0].balance, book.owed, book.list[1].balance], [300, 300, -50]);
  const sm = CM.salesSummary([{date: '2026-12-18', total: 100, pay: 'UPI', familyId: 'a'}, {date: '2026-12-10', total: 50, familyId: 'b'}, {date: '2026-10-01', total: 999}], [{status: 'placed'}, {status: 'delivered', deliveredOn: '2026-12-17'}], '2026-12-18');
  assert.deepStrictEqual([sm.today.value, sm.week.value, sm.month.value, sm.month.upi, sm.orders.open, sm.orders.delivered30], [100, 100, 150, 1, 1, 1]);
  assert.strictEqual(CM.orderTotal([{key: 'rice', qty: 2}, {key: 'x', qty: 1, price: 30}], {items: [{key: 'rice', price: 45}]}), 120);
  const pu = CM.orderToPurchase({id: 'o', familyId: 'F', shopId: 'S', pay: 'UPI', total: 90, billTotal: 95, lines: [{food: 'rice', qty: 2, price: 45}, {food: null, name: 'Soap', qty: 1}]}, '2026-12-18');
  assert.deepStrictEqual([pu.familyId, pu.shopId, pu.placeId, pu.total, pu.items.length, pu.items[0].price, pu.orderId], ['F', 'S', 'S', 95, 1, 90, 'o']);
  const C = require('../www/js/core.js');
  const list = CM.shopsFor({lat: 16.3632, lon: 80.5568}, [{shopId: 'far', name: 'Far', lat: 16.40, lon: 80.56, delivers: true, radiusM: 1000}, {shopId: 'near', name: 'Near', lat: 16.3635, lon: 80.557}, {shopId: 'off', active: false}],
    [{shopId: 'near', grade: 'A'}], [{shopId: 'near', items: [{key: 'rice', inStock: true}, {key: 'dal', inStock: false}]}], C.hasPoint, C.distance);
  assert.deepStrictEqual(list.map((x) => x.info.shopId), ['near', 'far']);
  assert.deepStrictEqual([list[0].items, list[0].grade.grade, list[1].delivers], [1, 'A', false]);
  const q = CM.agencyQueue([{id: 1, agency: 'municipal', status: 'accepted', kind: 'garbage', acceptedOn: '2026-12-10'}, {id: 2, agency: 'municipal', status: 'new', kind: 'garbage'}, {id: 3, agency: 'municipal', status: 'done', kind: 'drain', acceptedOn: '2026-12-01'}], 'municipal', '2026-12-18');
  assert.deepStrictEqual(q.map((x) => [x.report.id, x.overdue]), [[1, true], [3, false]]);
});

test('server: join, volunteer approval, scoped sync, department update, admin', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-'));
  const port = 18000 + Math.floor(Math.random() * 1000);
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'server.js')], {env: Object.assign({}, process.env, {PORT: port, DATA_DIR: dir, SYNC_TOKEN: 'team-token-123456', ADMIN_TOKEN: 'admin-token-123456', OLLAMA_URL: 'http://127.0.0.1:9'}), stdio: 'ignore'});
  const base = 'http://127.0.0.1:' + port;
  try {
    for (let i = 0; i < 50; i++) { try { await fetch(base + '/api/health'); break; } catch (e) { await new Promise((r) => setTimeout(r, 100)); } }
    const J = async (p, body, tok, method) => { const r = await fetch(base + p, {method: method || (body ? 'POST' : 'GET'), headers: Object.assign({'Content-Type': 'application/json'}, tok ? {Authorization: 'Bearer ' + tok} : {}), body: body ? JSON.stringify(body) : undefined}); return {status: r.status, j: await r.json()}; };
    const sync = (tok, device, changes, since) => J('/api/sync', {device, since: since || 0, changes: changes || []}, tok);
    const team = 'team-token-123456';
    await sync(team, 'T', [{id: 'pe1', col: 'people', rev: 1, familyId: 'FAM1', name: 'Test A'}, {id: 'cr0', col: 'credit', rev: 1, shopId: 'S1', amount: 5}]);
    // family asks to join
    assert.strictEqual((await J('/api/join', {mode: 'family', name: 'Test Mother', phone: '12'})).status, 400);
    const jf = (await J('/api/join', {mode: 'family', name: 'Test Mother', phone: '9876543210', familyCode: 'CG:F:FAM1'})).j;
    assert.strictEqual((await J('/api/join/' + jf.id + '?s=wrong')).status, 404);
    assert.strictEqual((await J('/api/join/' + jf.id + '?s=' + jf.secret)).j.status, 'pending');
    // team sees the join (and not the credit book), approves it
    const t1 = (await sync(team, 'T2')).j.records;
    const join = t1.find((r) => r.col === 'joins');
    assert.ok(join && join.familyId === 'FAM1' && !t1.some((r) => r.col === 'credit'));
    await sync(team, 'T2', [Object.assign({}, join, {status: 'approved', rev: 2})]);
    const got = (await J('/api/join/' + jf.id + '?s=' + jf.secret)).j;
    assert.ok(got.status === 'approved' && /^cgd_/.test(got.token) && got.scope.familyId === 'FAM1');
    assert.ok((await J('/api/join/' + jf.id + '?s=' + jf.secret)).j.collected, 'token handed out only once');
    const ft = got.token;
    // family sends a report, a request, an order, and a forged record; receives none of the health data
    const fs1 = await sync(ft, 'dF', [
      {id: 'rp1', col: 'reports', rev: 1, familyId: 'FAM1', kind: 'garbage', status: 'accepted', lat: 16.3, lon: 80.5, photo: 'data:image/jpeg;base64,AA'},
      {id: 'od1', col: 'orders', rev: 1, familyId: 'FAM1', shopId: 'S1', status: 'placed', lines: [{name: 'Rice', qty: 1}], total: 50},
      {id: 'pe1', col: 'people', rev: 9, familyId: 'FAM1', name: 'Hacked'},
      {id: 'rq9', col: 'requests', rev: 1, familyId: 'OTHER', kind: 'bp_sugar'}]);
    assert.strictEqual(fs1.j.accepted, 2);
    assert.ok(!fs1.j.records.some((r) => r.col === 'people' || r.col === 'joins'));
    // team: sees the report as new, not the order; accepts the report for the municipality
    const t2 = (await sync(team, 'T2', [], 0)).j.records;
    assert.strictEqual(t2.find((r) => r.id === 'rp1').status, 'new');
    assert.ok(!t2.some((r) => r.col === 'orders'));
    assert.strictEqual(t2.find((r) => r.id === 'pe1').name, 'Test A');
    await sync(team, 'T2', [Object.assign({}, t2.find((r) => r.id === 'rp1'), {status: 'accepted', agency: 'municipal', rev: 2})]);
    // admin makes a municipal phone and a shop phone
    assert.strictEqual((await J('/api/admin/status', null, 'nope')).status, 401);
    const mt = (await J('/api/admin/devices', {mode: 'agency', agency: 'municipal', name: 'Test SI'}, 'admin-token-123456')).j.token;
    const st = (await J('/api/admin/devices', {mode: 'shop', shopId: 'CG:L:S1', name: 'Test shop'}, 'admin-token-123456')).j.token;
    const m1 = (await sync(mt, 'dM')).j.records;
    assert.deepStrictEqual(m1.map((r) => [r.id, r.familyId]), [['rp1', undefined]]);
    await sync(mt, 'dM', [Object.assign({}, m1[0], {status: 'done', action: {note: 'lifted'}, rev: 3})]);
    // shop sees the order and its own credit book, accepts the order
    const s1 = (await sync(st, 'dS')).j.records;
    assert.deepStrictEqual(s1.map((r) => r.id), ['od1'], 'the team could not write into a shop credit book');
    await sync(st, 'dS', [Object.assign({}, s1.find((r) => r.id === 'od1'), {status: 'accepted', rev: 2, total: 1})]);
    // family sees the shop's answer and the department's fix
    const f2 = (await sync(ft, 'dF', [], 0)).j.records;
    assert.deepStrictEqual([f2.find((r) => r.id === 'od1').status, f2.find((r) => r.id === 'od1').total, f2.find((r) => r.id === 'rp1').status], ['accepted', 50, 'done']);
    const stt = (await J('/api/admin/status', null, 'admin-token-123456')).j;
    assert.deepStrictEqual([stt.devices.family, stt.devices.shop, stt.devices.agency, stt.aiTodo], [1, 1, 1, 0]);
    const ai = (await J('/api/admin/ai', null, 'admin-token-123456')).j;
    assert.strictEqual(ai.reachable, false);
    const dvs = (await J('/api/admin/devices', null, 'admin-token-123456')).j.devices;
    assert.ok(dvs.every((d) => d.hash === undefined));
    await J('/api/admin/devices/' + dvs.find((d) => d.mode === 'shop').id + '/revoke', {}, 'admin-token-123456');
    assert.strictEqual((await sync(st, 'dS')).status, 401);
    assert.ok(!fs.readFileSync(path.join(dir, 'devices.json'), 'utf8').includes(st), 'tokens stored only as hashes');
  } finally { srv.kill(); fs.rmSync(dir, {recursive: true, force: true}); }
});

test('all kinds of food sellers, ready-made food, and purchases kept only as a photo', async () => {
  const FD = require('../www/js/food.js'), Q = require('../www/js/questions.js');
  for (const k of ['grocery', 'veg_shop', 'meat_shop', 'dairy', 'restaurant', 'cloud_kitchen', 'street_food', 'bakery']) {
    assert.ok(FD.SHOPS[k] && Q.PLACE_TYPES[k] && FD.isShop(k) && FD.SHOPS[k].checks.length >= 5, k);
    assert.ok(FD.sellsOf(k).length >= 3, k + ' sells something');
  }
  assert.ok(FD.sellsOf('restaurant').every((f) => f.ready) && !FD.sellsOf('grocery').some((f) => f.ready));
  // a hotel meal counts its food groups; a purchase kept as a photo counts the money but flags the missing items
  const mem = [{dob: '1990-01-01', sex: 'F'}];
  const r = FD.familyFood(mem, [{date: '2026-12-10', items: [{food: 'd_biryani', qty: 2, price: 300}]}, {date: '2026-12-12', items: [], total: 250, photo: 'x'}], '2026-12-18', 30);
  assert.ok(r.groups.length >= 3 && r.groups.some((g) => /meat/i.test(g)));
  assert.strictEqual(r.noItems, 1);
  assert.ok(r.flags.some((f) => /photo or amount/.test(f[0])));
  assert.strictEqual(r.eatenOut, 1);
  // the AI's bill reading keeps only known foods and sensible quantities
  const AI = require('../server/ai.js');
  const real = globalThis.fetch;
  globalThis.fetch = async () => ({ok: true, json: async () => ({message: {content: JSON.stringify({photo: 'bill', items: [{food: 'rice', qty: 5, price: 260, text: 'Sona rice 5kg'}, {food: 'caviar', qty: 1, price: 9}, {food: 'oil', qty: -1}, {food: 'other', qty: 1, price: 40, text: 'soap'}], total: 300, confidence: 0.8})}})});
  try {
    const b = await AI.askBill('http://x', 'm', 'data:image/jpeg;base64,AA');
    assert.deepStrictEqual(b.items.map((i) => [i.food, i.qty, i.price]), [['rice', 5, 260], ['other', 1, 40]]);
    assert.strictEqual(b.total, 300);
    const saved = [];
    const res = await AI.runAll([{id: 'p', col: 'purchases', rev: 1, items: [], photo: 'AA'}, {id: 'q', col: 'purchases', rev: 1, items: [{food: 'rice', qty: 1}], photo: 'AA'}], (x) => saved.push(x), {url: 'http://x', model: 'm'});
    assert.deepStrictEqual([res.purchases, saved.length, saved[0].rev, saved[0].ai.items.length], [1, 1, 2, 2]);
  } finally { globalThis.fetch = real; }
  // after the AI has written to it, the family phone that made the purchase can still accept the list; another phone cannot
  const cur = {rec: {id: 'p', col: 'purchases', familyId: 'F1', device: 'dF', rev: 2}, from: 'nas'};
  assert.ok(CM.writable({mode: 'family', familyId: 'F1'}, {id: 'p', col: 'purchases', familyId: 'F1', rev: 3, items: [{food: 'rice', qty: 5}]}, cur, 'dF'));
  assert.strictEqual(CM.writable({mode: 'family', familyId: 'F1'}, {id: 'p', col: 'purchases', familyId: 'F1', rev: 3}, cur, 'dOther'), null);
});
