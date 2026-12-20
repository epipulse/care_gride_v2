/* Health records: one person's record (printable), and registers for a school, a workplace and an Anganwadi.
   Everything comes from what is already recorded (screenings, forms, vaccines, growth, medicines given, illness reports),
   whichever place it was done at. Nothing is entered twice.
   Confidentiality: the workplace register for the EMPLOYER shows fitness status and next exam only (employerView);
   diagnoses and test values stay in the health team's view. */
(function (root, factory) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const api = isNode ? factory(require('./core.js'), require('./vaccines.js'), require('./growth.js'), require('./stock.js'))
    : factory(root.CG.core, root.CG.vaccines, root.CG.growth, root.CG.stock);
  if (isNode) module.exports = api; else { root.CG = root.CG || {}; root.CG.records = api; }
})(typeof window !== 'undefined' ? window : globalThis, function (core, vaccines, growth, stock) {
  'use strict';
  const byDateDesc = (a, b) => (a.date < b.date ? 1 : -1);
  /** Everything about one person, newest first. d = {responses, visits, events, moves} (all records; filtered here). */
  function personRecord(p, d, on) {
    on = on || core.today();
    const resp = (d.responses || []).filter((r) => r.targetType === 'person' && r.targetId === p.id).sort(byDateDesc);
    const scr = resp.filter((r) => r.formId === 'screening');
    const lastTest = (id) => scr.find((r) => r.values && r.values.test === id) || null;
    const latest = (formId) => resp.find((r) => r.formId === formId) || null;
    const meds = (d.moves || []).filter((m) => m.type === 'dispense' && m.personId === p.id && !m.deleted).sort(byDateDesc);
    const lastMed = (ids) => meds.find((m) => ids.includes(m.itemId)) || null;
    const ageD = p.dob ? core.ageDays(p.dob, on) : null;
    const gr = (p.growth || []).slice().sort(byDateDesc)[0] || null;
    let nutrition = '';
    if (gr && ageD != null) {
      if (ageD < 5 * 365.25) { const a = growth.assess({ageDays: core.ageDays(p.dob, gr.date), sex: p.sex, weightKg: gr.weightKg, heightCm: gr.heightCm, measured: gr.measured, muacCm: gr.muacCm}); nutrition = ['WAZ ' + (a.waz ?? '-'), 'HAZ ' + (a.haz ?? '-'), 'WHZ ' + (a.whz ?? '-')].join(' · '); }
      else if (gr.weightKg && gr.heightCm) nutrition = 'BMI ' + (Math.round((gr.weightKg / Math.pow(gr.heightCm / 100, 2)) * 10) / 10);
    }
    // under 7: the full UIP schedule; 7-18: only the Td doses still ahead; adults: none (not "missed")
    const vs = !p.dob || ageD >= 19 * 365.25 ? [] : vaccines.status(p, on).filter((v) => ageD < 7 * 365.25 || /^Td/.test(v.id));
    return {
      person: p, ageDays: ageD, responses: resp, growth: gr, nutrition,
      vaccinesGiven: vs.filter((v) => v.state === 'given').length, vaccinesDue: vs.filter((v) => v.state === 'overdue' || v.state === 'due').map((v) => v.label), vaccinesMissed: vs.filter((v) => v.state === 'missed').map((v) => v.label),
      screenings: scr.map((r) => ({date: r.date, test: r.values.test, label: (r.formTitle || '').replace('Screening: ', ''), result: r.values.result, value: r.values.value || '', at: r.setting || ''})),
      lastTest, latest,
      forms: resp.filter((r) => r.formId !== 'screening').map((r) => ({date: r.date, id: r.id, title: r.formTitle, label: r.result && (r.result.label || r.result.band), band: r.result && r.result.band, at: r.setting || ''})),
      medicines: meds.map((m) => ({date: m.date, item: stock.item(m.itemId).name, qty: m.qty, batch: m.batch, at: m.setting || ''})), lastMed,
      illness: (d.events || []).filter((e) => e.personId === p.id).sort((a, b) => (a.onset < b.onset ? 1 : -1)).map((e) => ({date: e.onset, what: core.syndrome(e.syndrome).label, lab: e.lab || '', outcome: e.outcome || '', referredTo: e.referredTo || ''})),
      conditions: (p.conditions || []).filter((c) => c !== 'none'),
      visits: (d.visits || []).filter((v) => v.targetId === p.id).length
    };
  }
  /** Latest of a screening result or the same test recorded on the MO's work fitness exam. */
  function testOrExam(rec, testId, field) {
    const t = rec.lastTest(testId);
    const f = rec.responses.find((x) => x.formId === 'work_fitness' && x.values[field] && x.values[field] !== 'Not done');
    if (f && (!t || f.date >= t.date)) return {date: f.date, values: {result: /^Normal/.test(f.values[field]) ? 'Normal' : f.values[field]}};
    return t;
  }
  const fmtR = (r) => (r ? r.date + ': ' + (r.values.result || '') + (r.values.value ? ' (' + r.values.value + ')' : '') : '-');
  const flag = (r) => (r && r.values.result && r.values.result !== 'Normal' ? 'red' : '');
  const due = (r, days, on) => (!r || core.daysBetween(r.date, on) >= days);

  /** Columns of each register. Each: {key, label, get(rec, link, on) → {text, flag}}; employer: shown to the employer. */
  const REGISTERS = {
    school: {title: 'School health register', cols: [
      {key: 'roll', label: 'Class / roll', get: (r, l) => ({text: l.idNo || ''})},
      {key: 'age', label: 'Age / sex', get: (r) => ({text: (r.person.sex || '') + ' ' + core.ageText(r.person.dob)})},
      {key: 'nut', label: 'Height / weight', get: (r) => ({text: r.growth ? `${r.growth.heightCm || '-'} cm, ${r.growth.weightKg || '-'} kg${r.nutrition ? ' · ' + r.nutrition : ''} (${r.growth.date})` : 'not measured', flag: r.growth ? '' : 'warn'})},
      {key: 'vision', label: 'Vision', get: (r) => { const t = r.lastTest('vision'); return {text: fmtR(t), flag: flag(t) || (t ? '' : 'warn')}; }},
      {key: 'hb', label: 'Haemoglobin', get: (r) => { const t = r.lastTest('hb'); return {text: fmtR(t), flag: flag(t)}; }},
      {key: 'deworm', label: 'Deworming (6-monthly)', get: (r, l, on) => { const m = r.lastMed(['albendazole']); return {text: m ? m.date : 'not given', flag: !m || core.daysBetween(m.date, on) > 183 ? 'warn' : ''}; }},
      {key: 'ifa', label: 'Weekly IFA (last 30 d)', get: (r, l, on) => { const m = r.lastMed(['ifa_wifs', 'ifa_child']); return {text: m ? m.date : '-', flag: !m || core.daysBetween(m.date, on) > 30 ? 'warn' : ''}; }},
      {key: 'td', label: 'Td 10 / 16 y', get: (r) => ({text: (r.person.vaccines || {}).Td16 ? 'Td16 ✓' : (r.person.vaccines || {}).Td10 ? 'Td10 ✓' : r.vaccinesDue.filter((x) => /Td/.test(x)).join(', ') || '-', flag: r.vaccinesDue.some((x) => /Td/.test(x)) ? 'warn' : ''})},
      {key: 'ref', label: 'Referred / follow-up', get: (r) => { const a = r.screenings.filter((s) => /referred/i.test(s.result || '')); return {text: a.map((s) => s.label + ' ' + s.date).join('; ') || '-', flag: a.length ? 'red' : ''}; }}]},
    anganwadi: {title: 'Anganwadi child health register', cols: [
      {key: 'age', label: 'Age / sex', get: (r) => ({text: (r.person.sex || '') + ' ' + core.ageText(r.person.dob)})},
      {key: 'nut', label: 'Last growth', get: (r, l, on) => ({text: r.growth ? r.growth.date + ' · ' + r.nutrition : 'not measured', flag: !r.growth || core.daysBetween(r.growth.date, on) > 31 ? 'warn' : /-[23]\./.test(r.nutrition) ? 'red' : ''})},
      {key: 'vax', label: 'Vaccines', get: (r) => ({text: r.vaccinesGiven + ' given' + (r.vaccinesDue.length ? ' · due: ' + r.vaccinesDue.join(', ') : '') + (r.vaccinesMissed.length ? ' · missed: ' + r.vaccinesMissed.length : ''), flag: r.vaccinesMissed.length ? 'red' : r.vaccinesDue.length ? 'warn' : ''})},
      {key: 'vita', label: 'Vitamin A', get: (r) => { const m = r.lastMed(['vita']); return {text: m ? m.date : '-'}; }},
      {key: 'ifa', label: 'IFA syrup', get: (r, l, on) => { const m = r.lastMed(['ifa_syrup']); return {text: m ? m.date : '-', flag: r.ageDays >= 182 && (!m || core.daysBetween(m.date, on) > 31) ? 'warn' : ''}; }},
      {key: 'deworm', label: 'Deworming', get: (r) => { const m = r.lastMed(['albendazole']); return {text: m ? m.date : '-'}; }},
      {key: 'ill', label: 'Illness (3 months)', get: (r, l, on) => { const i = r.illness.filter((x) => core.daysBetween(x.date, on) <= 90); return {text: i.map((x) => x.what + ' ' + x.date).join('; ') || '-', flag: i.length ? 'warn' : ''}; }}]},
    workplace: {title: 'Worker health register (OSH)', cols: [
      {key: 'id', label: 'Role / ID', employer: true, get: (r, l) => ({text: l.role + (l.idNo ? ' · ' + l.idNo : '')})},
      {key: 'age', label: 'Age / sex', employer: true, get: (r) => ({text: (r.person.sex || '') + ' ' + core.ageText(r.person.dob)})},
      {key: 'exp', label: 'Exposures / years', get: (r) => { const w = r.latest('work_exposure'); return {text: w ? (w.result.exposures || []).join(', ') + (w.values.years ? ' · ' + w.values.years + ' y' : '') : 'no exposure history', flag: w ? '' : 'warn'}; }},
      {key: 'pre', label: 'Pre-placement exam', employer: true, get: (r) => { const w = r.responses.find((x) => (x.formId === 'work_fitness' && x.values.examType === 'Pre-placement') || (x.formId === 'work_exposure' && /Pre-placement/.test(x.values.purpose || ''))); return {text: w ? w.date : 'none recorded', flag: w ? '' : 'warn'}; }},
      {key: 'spiro', label: 'Spirometry', get: (r, l, on) => { const t = testOrExam(r, 'spiro', 'spiroResult'); return {text: fmtR(t), flag: flag(t) || (due(t, 365, on) ? 'warn' : '')}; }},
      {key: 'audio', label: 'Audiometry', get: (r, l, on) => { const t = testOrExam(r, 'audio', 'audioResult'); return {text: fmtR(t), flag: flag(t) || (due(t, 365, on) ? 'warn' : '')}; }},
      {key: 'cxr', label: 'Chest X-ray (ILO)', get: (r, l, on) => { const t = testOrExam(r, 'cxr', 'cxrResult'); return {text: fmtR(t), flag: flag(t)}; }},
      {key: 'bp', label: 'BP / sugar', get: (r) => { const a = r.lastTest('bp'), b = r.lastTest('sugar'); return {text: [a && 'BP ' + (a.values.value || a.values.result), b && 'Sugar ' + (b.values.value || b.values.result)].filter(Boolean).join(' · ') || '-', flag: flag(a) || flag(b)}; }},
      {key: 'fit', label: 'Fitness', employer: true, get: (r) => { const f = r.latest('work_fitness'); return {text: f ? f.values.fitness + (f.values.restrictions ? ': ' + f.values.restrictions : '') + ' (' + f.date + ')' : 'not certified', flag: !f ? 'warn' : /Unfit|Temporarily/.test(f.values.fitness) ? 'red' : /restrict/i.test(f.values.fitness) ? 'warn' : ''}; }},
      {key: 'next', label: 'Next exam due', employer: true, get: (r, l, on) => { const f = r.latest('work_fitness'); const nd = f && f.values.nextDue ? f.values.nextDue : f ? core.addDays(f.date, 365) : ''; return {text: nd || 'now', flag: !nd || nd <= on ? 'red' : ''}; }},
      {key: 'ppe', label: 'Respirator given', get: (r) => { const m = r.lastMed(['n95']); return {text: m ? m.date : '-'}; }},
      {key: 'notif', label: 'Notifiable disease', get: (r) => { const f = r.latest('work_fitness'); return {text: f && f.values.notifiable && f.values.notifiable !== 'None' ? f.values.notifiable + (f.values.reported === 'Yes' ? ' (reported)' : ' (NOT reported)') : '-', flag: f && f.values.notifiable && f.values.notifiable !== 'None' ? 'red' : ''}; }}]}
  };
  /** Rows of a register for a place. members: [{link, person}] (links.roster). */
  function register(type, members, d, on, opts) {
    on = on || core.today();
    const R = REGISTERS[type];
    if (!R) return null;
    const cols = R.cols.filter((c) => !(opts && opts.employerView) || c.employer);
    const rows = members.map(({link, person}) => { const rec = personRecord(person, d, on); return {person, link, cells: cols.map((c) => { try { return c.get(rec, link, on); } catch (e) { return {text: '?'}; } })}; });
    const flagged = (k) => rows.filter((r) => r.cells[cols.findIndex((c) => c.key === k)] && r.cells[cols.findIndex((c) => c.key === k)].flag).length;
    return {title: R.title + (opts && opts.employerView ? ' (employer copy: fitness only)' : ''), cols, rows, summary: cols.map((c) => ({label: c.label, flagged: flagged(c.key)})).filter((s) => s.flagged)};
  }
  /** CSV text of a register (formula-safe). */
  function toCsv(reg) {
    const safe = (v) => { let s = String(v == null ? '' : v); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    return [['Name'].concat(reg.cols.map((c) => c.label)).map(safe).join(',')].concat(reg.rows.map((r) => [r.person.name].concat(r.cells.map((c) => c.text)).map(safe).join(','))).join('\n');
  }
  return {personRecord, REGISTERS, register, toCsv};
});
