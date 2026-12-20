'use strict';
const test = require('node:test');
const assert = require('node:assert');
const PN = require('../www/js/pin.js');

test('PIN: weak PINs refused, hash checks, nothing stored in clear', async () => {
  for (const p of ['123', '1234', '0000', '987654', '2024', '12a4', '1234567']) assert.ok(PN.weak(p), p + ' should be refused');
  assert.strictEqual(PN.weak('482913'), '');
  const f = await PN.make('482913', '2026-12-20T00:00:00Z');
  assert.ok(!JSON.stringify(f).includes('482913'), 'the PIN itself is never stored');
  assert.ok(await PN.check(f, '482913'));
  assert.ok(!(await PN.check(f, '482914')));
  const g = await PN.make('482913');
  assert.notStrictEqual(g.pinHash, f.pinHash, 'a new salt each time');
  assert.ok(!(await PN.check({}, '482913')), 'no PIN set: never unlocks');
  await assert.rejects(PN.make('1111'));
});

test('PIN: lockout after 5 wrong tries, longer each time; idle lock; who may reset', () => {
  let s = {};
  for (let i = 0; i < 4; i++) s = PN.fail(s, 0);
  assert.strictEqual(PN.waitMs(s, 0), 0);
  s = PN.fail(s, 0); assert.strictEqual(PN.waitMs(s, 0), 60000);
  for (let i = 0; i < 5; i++) s = PN.fail(s, 0);
  assert.strictEqual(PN.waitMs(s, 0), 120000);
  assert.ok(PN.idle(0, 11 * 60000)); assert.ok(!PN.idle(0, 9 * 60000));
  assert.ok(PN.canReset({role: 'Supervisor'})); assert.ok(!PN.canReset({role: 'Field staff'}));
});
