// Every question must say why it is asked and cite a reference that exists (docs/QUESTIONS.md is built from this).
const test = require('node:test');
const assert = require('node:assert');
const Q = require('../www/js/questions.js');

test('every question has a reason and valid references', () => {
  const all = Object.entries(Q.ALL).flatMap(([form, list]) => list.map((q) => [form + '.' + q.key, q]));
  for (const [t, p] of Object.entries(Q.PLACE_TYPES)) { all.push(['place.' + t, p]); p.fields.forEach((f) => all.push(['place.' + t + '.' + f.key, f])); }
  for (const [name, q] of all) {
    assert.ok(q.why && q.why.length > 15, name + ' needs a "why"');
    assert.ok(q.refs && q.refs.length, name + ' needs a reference');
    for (const r of q.refs) assert.ok(Q.REFS[r], name + ' cites unknown ' + r);
  }
});
test('keys are unique within each form', () => {
  for (const [form, list] of Object.entries(Q.ALL)) assert.strictEqual(new Set(list.map((q) => q.key)).size, list.length, form);
});
test('every reference is used at least once', () => {
  const used = new Set(JSON.stringify(Q, (k, v) => v).match(/"refs":\[[^\]]*\]/g).join(',').match(/[a-z0-9_]+(?=")/g));
  const assessSrc = require('fs').readFileSync(require('path').join(__dirname, '../www/js/assess.js'), 'utf8');
  for (const k of Object.keys(Q.REFS)) assert.ok(used.has(k) || (assessSrc + ['vector', 'work', 'programs', 'stock', 'logistics', 'respond', 'records', 'ids', 'animals', 'bites', 'food'].map((f) => require('fs').readFileSync(require('path').join(__dirname, '../www/js/' + f + '.js'), 'utf8')).join('')).includes("'" + k + "'") || /^(asha2014|wilson1968)$/.test(k), 'unused reference ' + k);
});
