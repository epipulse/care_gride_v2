/* Builds docs/QUESTIONS.md from www/js/questions.js: every question, why it is asked (public-health relevance
   in the Indian setting), when it is asked, how it is prefilled, and the references. Run: npm run docs */
'use strict';
const fs = require('fs');
const path = require('path');
const Q = require('../www/js/questions.js');

const refNo = {};
Object.keys(Q.REFS).forEach((k, i) => { refNo[k] = i + 1; });
const cite = (refs) => (refs || []).map((r) => `[${refNo[r]}]`).join('');
const PRE = {next: 'next number', gps: 'GPS taken when the form opens', grid: 'copied from the last house in the grid (marked "check")', family: 'copied from the family', relation: 'from relation', remember: 'same as the last form'};
const cell = (s) => String(s == null ? '' : s).replace(/\|/g, '/').replace(/\n/g, ' ');

function table(list) {
  const rows = list.map((q) => `| ${cell(q.label)} | ${q.vital ? 'Vital' : 'More details'}${q.whenText ? ', ' + cell(q.whenText) : ''} | ${cell(PRE[q.prefill] || '')} | ${cell(q.why)} | ${cite(q.refs)} |`);
  return '| Question | Shown | Prefill | Why it is asked (public-health relevance) | Refs |\n|---|---|---|---|---|\n' + rows.join('\n');
}
const sections = [
  ['1. Grid set-up', 'Filled once per grid by the supervisor or field staff.', Q.GRID.map((x) => Object.assign({vital: true}, x))],
  ['2. Grid environment profile', 'Once a year and after the monsoon, walking the grid with the volunteer.', Q.ENV.map((x) => Object.assign({vital: true}, x))],
  ['3. House (building and housing environment)', 'At the first visit; at revisits one tap "No change" or edit what changed.', Q.HOUSE],
  ['4. Family', 'One family = one kitchen / ration card. A house can have several.', Q.FAMILY],
  ['5. Person', 'Asked once. Questions appear only for the ages and sexes they apply to.', Q.PERSON],
  ['6. Illness report (surveillance)', 'Whenever a case is found or reported by the volunteer.', Q.CASE.map((x) => Object.assign({vital: true}, x))],
  ['7. Health facility', 'Shared across grids.', Q.FACILITY.map((x) => Object.assign({vital: true}, x))]
];
let md = `# CareGrid questions: why each one is asked

Generated from \`www/js/questions.js\` by \`npm run docs\`. Do not edit by hand: change the question file and run the script again.
The same reasons appear in the app under the ⓘ button next to each question.

**How the forms stay short.** Only *vital* questions are on the main form; the rest sit under "More details".
Questions appear only when they apply (for example, pregnancy only for women aged 15-49).
Numbers, GPS and answers shared by neighbouring houses are prefilled and marked "check".
Tick lists ask only for what is wrong, with one tap for "None" (the rule used in the CRHA follow-up form).

`;
for (const [title, note, list] of sections) md += `## ${title}\n\n${note}\n\n${table(list)}\n\n`;
md += '## 8. Places mapped in each grid\n\nEach place has a few questions and a tick list of problems (tick only what is wrong).\n\n';
for (const [k, t] of Object.entries(Q.PLACE_TYPES)) {
  md += `### ${t.icon} ${t.label}\n\n${t.why} ${cite(t.refs)}\n\n`;
  md += table(t.fields.map((f) => Object.assign({vital: true}, f)));
  if (t.checks.length) md += `\n\nProblems to tick: ${t.checks.join('; ')}.`;
  md += '\n\n';
}
md += '## References\n\nCheck for newer editions before use.\n\n' + Object.entries(Q.REFS).map(([k, v]) => `${refNo[k]}. ${v}`).join('\n') + '\n';
fs.mkdirSync(path.join(__dirname, '../docs'), {recursive: true});
fs.writeFileSync(path.join(__dirname, '../docs/QUESTIONS.md'), md);
console.log('Wrote docs/QUESTIONS.md');
