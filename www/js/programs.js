/* Programme checklists: Anganwadi centre (Saksham Anganwadi and Poshan 2.0), immunisation session site practices (UIP),
   reasons for missed vaccines (WHO SAGE "3 Cs"), and a grid vaccination coverage survey computed from people's vaccine records.
   Registers forms into assess.FORMS. */
(function (root, factory) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const api = isNode ? factory(require('./core.js'), require('./assess.js'), require('./vaccines.js')) : factory(root.CG.core, root.CG.assess, root.CG.vaccines);
  if (isNode) module.exports = api; else { root.CG = root.CG || {}; root.CG.programs = api; }
})(typeof window !== 'undefined' ? window : globalThis, function (core, assess, vaccines) {
  'use strict';
  const fq = (key, label, type, options, why, refs, extra) => Object.assign({key, label, type, options, why, refs, vital: true}, extra || {});
  const gaps = (v, key) => (v[key] || []).filter((x) => x !== 'none');

  /* ---------- Anganwadi centre ---------- */
  const AWC_INFRA = ['Own pucca building', 'Safe drinking water', 'Child-friendly toilet in use', 'Clean separate cooking area', 'Electricity', 'Enough indoor and outdoor space'];
  const AWC_EQUIP = ['Infant weighing scale', 'Child weighing scale', 'Infantometer (length board)', 'Stadiometer (height)', 'MUAC tapes', 'Growth charts / Poshan Tracker phone working', 'Preschool learning kit', 'Medicine kit (ORS, IFA, deworming)'];
  const AWC_SERVICES = ['Hot cooked meal daily for 3-6 years', 'Take-home ration for pregnant, lactating and 6-36 month children', 'Growth monitoring of all under-5 this month', 'Village Health, Sanitation and Nutrition Day (VHSND) / immunisation session held', 'Preschool sessions daily', 'Home visits to pregnant women and newborns'];
  const AWC_PRACTICE_PROBLEMS = ['Children not washing hands with soap before the meal', 'Food not covered / stored on the floor', 'Fortified rice / double-fortified salt not used', 'Menu not displayed or not followed', 'Food quantity or quality poor', 'Water stored uncovered (mosquito breeding)', 'Records not up to date', 'AWW absent today', 'Helper absent today'];
  const AWC = {title: 'Anganwadi centre checklist', icon: '👶', target: 'place', placeTypes: ['anganwadi'], interval: 90, refs: ['poshan', 'nfsa2013'],
    why: 'Infrastructure, equipment, services and daily practices of the Anganwadi under Saksham Anganwadi and Poshan 2.0. The AWC is where nutrition, growth monitoring, preschool and immunisation meet.',
    questions: () => [
      fq('enrolled', 'Children 3-6 years enrolled', 'number', null, 'Denominator for attendance.', ['poshan']),
      fq('present', 'Children present today', 'number', null, 'Attendance shows whether preschool and meals reach children.', ['poshan']),
      fq('infra', 'Infrastructure present (tick what you saw)', 'multi', ['none'].concat(AWC_INFRA), 'Saksham Anganwadis are to have a pucca building, water, toilet, kitchen and electricity.', ['poshan', 'jmp']),
      fq('equip', 'Equipment present and working', 'multi', ['none'].concat(AWC_EQUIP), 'Accurate growth monitoring needs working scales, length / height boards and MUAC tapes.', ['poshan', 'who_mgrs2006']),
      fq('services', 'Services given in the last month', 'multi', ['none'].concat(AWC_SERVICES), 'The six ICDS services: supplementary nutrition, growth monitoring, preschool, immunisation, health check-up, referral and nutrition-health education.', ['poshan']),
      fq('problems', 'Practice problems seen (tick only what is wrong)', 'multi', ['none'].concat(AWC_PRACTICE_PROBLEMS), 'Daily practices decide whether children get safe, nutritious food.', ['poshan', 'who_5keys2006'], {required: true}),
      fq('sam', 'Children with SAM / MAM in the register', 'number', null, 'They need monthly follow-up and referral (NRC for complicated SAM).', ['who_sam2013', 'poshan']),
      fq('note', 'What the AWW needs most', 'text', null, 'Feedback to the CDPO / supervisor.', ['poshan'])],
    score: (v) => {
      const miss = (list, key) => list.filter((x) => !(v[key] || []).includes(x));
      const mi = miss(AWC_INFRA, 'infra'), me = miss(AWC_EQUIP, 'equip'), ms = miss(AWC_SERVICES, 'services'), pp = gaps(v, 'problems');
      const att = v.enrolled > 0 && v.present !== '' && v.present != null ? Math.round((v.present / v.enrolled) * 100) : null;
      const total = AWC_INFRA.length + AWC_EQUIP.length + AWC_SERVICES.length + AWC_PRACTICE_PROBLEMS.length;
      const g = mi.length + me.length + ms.length + pp.length;
      const pct = Math.round((g / total) * 100);
      const items = [].concat(mi.map((x) => 'No: ' + x), me.map((x) => 'Missing / broken: ' + x), ms.map((x) => 'Not done last month: ' + x), pp, att != null && att < 60 ? ['Attendance ' + att + '%'] : []);
      const acts = [];
      if (me.length) acts.push({text: 'Ask the CDPO / supervisor for: ' + me.join(', '), refs: ['poshan']});
      if (ms.some((x) => /Growth/.test(x))) acts.push({text: 'Growth monitoring day this month with the volunteer; enter in Poshan Tracker', refs: ['poshan', 'who_mgrs2006']});
      if (ms.some((x) => /VHSND/.test(x))) acts.push({text: 'Fix the VHSND / immunisation session date with the ANM; share the due list', refs: ['uip2017']});
      if (pp.some((x) => /hands|covered|Water stored/.test(x))) acts.push({text: 'Hygiene demonstration: hand-washing before meals, covered food and water, weekly dry day', refs: ['curtis2003', 'who_5keys2006']});
      if (mi.some((x) => /water|toilet/i.test(x))) acts.push({text: 'Raise water / toilet with the panchayat (convergence with Jal Jeevan Mission and SBM-G)', refs: ['jmp', 'sbm2020']});
      if (att != null && att < 60) acts.push({text: 'Home visits to absent children; check for illness and family reasons', refs: ['poshan']});
      return {score: g, max: total, pct, band: band(pct, 20, 40), label: 'AWC gaps ' + pct + '%' + (att != null ? ' · attendance ' + att + '%' : ''), items, actions: acts};
    }};

  /* ---------- immunisation session site ---------- */
  const SESSION_GOOD = [
    'Vaccine carrier with 4 conditioned ice packs',
    'No vaccine frozen (shake test done if freezing suspected)',
    'All vials with usable VVM (stage 1 or 2)',
    'Opened vials labelled with date and time (open vial policy)',
    'Reconstituted vaccines (BCG, MR, JE) used within 4 hours or by end of session, then discarded',
    'Diluent from the same manufacturer, cooled before mixing',
    'Auto-disable (AD) syringes only',
    'Hub cutter used right after each injection',
    'Waste segregated (red / black bags, sharps)',
    'AEFI kit with unexpired adrenaline at the site',
    'Due list / tracking bag used to call children',
    'Four key messages given to every caregiver',
    'Child observed for 30 minutes after vaccination',
    'MCP card filled and record entered in U-WIN',
    'Shade, seating and privacy for mothers',
    'Hand hygiene before and after vaccinating'];
  const CRITICAL = [0, 1, 2, 4, 6, 9]; // cold chain, VVM, reconstitution, AD syringes, AEFI kit: a miss is a safety risk
  const SESSION = {title: 'Immunisation session site practices', icon: '💉', target: 'place', placeTypes: ['anganwadi', 'school', 'gathering', 'other'], interval: 90, refs: ['uip2017', 'mohfw_coldchain2016', 'mohfw_aefi2015'],
    why: 'Observe one session (VHSND / outreach) against the UIP standards for cold chain, safe injection, AEFI preparedness, counselling and recording.',
    questions: () => [
      fq('date', 'Session date', 'date', null, 'Sessions are on fixed days; record which one you saw.', ['uip2017'], {required: true}),
      fq('vaccinator', 'Vaccinator (ANM name)', 'text', null, 'For supportive supervision feedback.', ['uip2017']),
      fq('due', 'Children on the due list', 'number', null, 'Denominator for session completion.', ['uip2017']),
      fq('came', 'Children vaccinated', 'number', null, 'Session completion = vaccinated / due.', ['uip2017']),
      fq('good', 'Practices seen (tick what was done correctly)', 'multi', ['none'].concat(SESSION_GOOD), 'Each is a UIP standard; cold-chain, reconstitution, syringe and AEFI items are safety-critical.', ['uip2017', 'mohfw_coldchain2016', 'mohfw_aefi2015'], {required: true}),
      fq('stockout', 'Any vaccine or logistics out of stock', 'text', null, 'Stock-outs are a top reason for missed doses.', ['uip2017', 'who_vccs2018']),
      fq('aefi', 'Any adverse event after vaccination seen / reported', 'select', ['No', 'Minor (fever, local swelling)', 'Serious / severe: reported to MO'], 'Serious AEFI must be reported to the MO the same day and investigated.', ['mohfw_aefi2015'])],
    score: (v) => {
      const done = v.good || [];
      const missed = SESSION_GOOD.filter((x) => !done.includes(x));
      const critical = CRITICAL.map((i) => SESSION_GOOD[i]).filter((x) => !done.includes(x));
      const comp = v.due > 0 && v.came !== '' && v.came != null ? Math.round((v.came / v.due) * 100) : null;
      const pct = Math.round((missed.length / SESSION_GOOD.length) * 100);
      const items = critical.map((x) => 'Safety-critical: ' + x).concat(missed.filter((x) => !critical.includes(x)).map((x) => 'Not done: ' + x), comp != null && comp < 80 ? ['Session completion ' + comp + '%'] : [], v.stockout ? ['Stock-out: ' + v.stockout] : []);
      const acts = [];
      if (critical.length) acts.push({text: 'Same-day feedback to the ANM and MO on: ' + critical.join('; ') + '. Recheck at the next session.', refs: ['mohfw_coldchain2016', 'mohfw_aefi2015']});
      if (comp != null && comp < 80) acts.push({text: 'Volunteer to mobilise drop-outs from the due list before the next session; check reasons for missed doses', refs: ['uip2017', 'sage2015']});
      if (v.stockout) acts.push({text: 'Report the stock-out to the PHC cold-chain point / MO', refs: ['uip2017']});
      if (/Serious/.test(v.aefi || '')) acts.push({text: 'AEFI: ensure the case was reported and the child followed up', refs: ['mohfw_aefi2015']});
      return {score: missed.length, max: SESSION_GOOD.length, pct, band: critical.length ? 'high' : pct >= 25 || (comp != null && comp < 80) ? 'moderate' : 'low', label: (SESSION_GOOD.length - missed.length) + '/' + SESSION_GOOD.length + ' practices' + (comp != null ? ' · completion ' + comp + '%' : ''), items, actions: acts};
    }};

  /* ---------- reasons for missed vaccines ---------- */
  const REASONS = {
    Confidence: ['Fear of side effects / fever', 'Heard vaccines are harmful (rumour, social media)', 'Bad experience with an earlier dose', 'Religious or family objection', 'Does not trust the health worker'],
    Complacency: ['Did not think it was needed', 'Child looked healthy', 'Did not know the date or the next dose'],
    Convenience: ['Session not held / vaccinator absent', 'Vaccine out of stock', 'Session too far or at a bad time', 'Mother busy / at work', 'Child was ill on the day', 'Family away / migrated', 'Card lost']
  };
  const HESITANCY = {title: 'Reasons for missed vaccines', icon: '❓', target: 'person', interval: 90, refs: ['sage2015', 'who_vccs2018'],
    why: 'For a child with a due or missed vaccine: why it was missed, using the WHO SAGE groups (confidence, complacency, convenience). The answer decides the fix: counselling, reminders or better sessions.',
    eligible: (c) => c.ageDays >= 42 && c.ageDays < 5 * 365.25 && !!c.vaccineGap,
    questions: () => [
      fq('reasons', 'Why was the vaccine missed (tick all)', 'multi', [].concat(...Object.values(REASONS)), 'Grouped as confidence, complacency and convenience (WHO SAGE Working Group).', ['sage2015'], {required: true}),
      fq('decider', 'Who decides about vaccination in the family', 'select', ['Mother', 'Father', 'Grandparent', 'Together'], 'Counsel the person who decides.', ['sage2015']),
      fq('willing', 'Will they bring the child to the next session', 'select', ['Yes', 'Not sure', 'No'], 'Refusals need a visit by the ANM / MO and a trusted community member.', ['sage2015'])],
    score: (v) => {
      const r = v.reasons || [];
      const by = Object.fromEntries(Object.entries(REASONS).map(([k, list]) => [k, r.filter((x) => list.includes(x)).length]));
      const acts = [];
      if (by.Confidence) acts.push({text: 'Counsel on safety with the person who decides; involve a trusted local person; explain mild fever is expected and paracetamol use', refs: ['sage2015', 'mohfw_aefi2015']});
      if (by.Complacency) acts.push({text: 'Explain the schedule; give the next date on the MCP card; reminder call / volunteer visit the day before', refs: ['uip2017']});
      if (by.Convenience) acts.push({text: 'Raise with the MO: session regularity, stock, timing; plan a catch-up / mop-up session; for migrants, give the card and nearest session place', refs: ['uip2017', 'who_vccs2018']});
      if (v.willing === 'No') acts.push({text: 'Refusal: home visit by the ANM / MO within 2 weeks', refs: ['sage2015']});
      const main = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
      return {score: r.length, max: 15, pct: v.willing === 'No' ? 100 : v.willing === 'Not sure' ? 60 : 30, band: v.willing === 'No' || by.Confidence ? 'high' : 'moderate', label: 'Mainly ' + (main && main[1] ? main[0].toLowerCase() : 'not stated') + (v.willing ? ' · will come: ' + v.willing : ''), items: r, actions: acts, groups: by};
    }};

  Object.assign(assess.FORMS, {anganwadi: AWC, session_site: SESSION, vax_reasons: HESITANCY});
  function band(pct, lo, hi) { return pct >= hi ? 'high' : pct >= lo ? 'moderate' : 'low'; }

  /* ---------- grid vaccination coverage survey (from people's vaccine records) ---------- */
  function coverage(people, on) {
    on = on || core.today();
    const kids = (people || []).filter((p) => p.dob);
    const age = (p) => core.ageDays(p.dob, on);
    const c1223 = kids.filter((p) => age(p) >= 365 && age(p) < 730);
    const c2435 = kids.filter((p) => age(p) >= 730 && age(p) < 1096);
    const has = (p, id) => !!(p.vaccines && p.vaccines[id]);
    const pct = (list, f) => (list.length ? Math.round((list.filter(f).length / list.length) * 100) : null);
    const p1 = c1223.filter((p) => has(p, 'Penta1')).length, p3 = c1223.filter((p) => has(p, 'Penta3')).length;
    const reasons = {};
    return {
      children12to23: c1223.length,
      BCG: pct(c1223, (p) => has(p, 'BCG')), Penta1: pct(c1223, (p) => has(p, 'Penta1')), Penta3: pct(c1223, (p) => has(p, 'Penta3')), MR1: pct(c1223, (p) => has(p, 'MR1')),
      fullyImmunised: pct(c1223, (p) => vaccines.fullyImmunised(p)),
      dropoutPenta1to3: p1 ? Math.round(((p1 - p3) / p1) * 100) : null,
      zeroDose: kids.filter((p) => vaccines.zeroDose(p, on)).length,
      cardSeen: pct(c1223.filter((p) => p.vaccines && Object.keys(p.vaccines).length), (p) => !p.vaccinesApprox),
      children24to35: c2435.length, MR2: pct(c2435, (p) => has(p, 'MR2')), reasons
    };
  }
  /** Add the most common missed-vaccine reasons (latest per child) to a coverage result. */
  function withReasons(cov, responses) {
    const latest = Object.values((responses || []).filter((r) => r.formId === 'vax_reasons').reduce((m, r) => { if (!m[r.targetId] || m[r.targetId].date < r.date) m[r.targetId] = r; return m; }, {}));
    const count = {};
    for (const r of latest) for (const x of r.values.reasons || []) count[x] = (count[x] || 0) + 1;
    cov.reasons = Object.entries(count).sort((a, b) => b[1] - a[1]);
    cov.reasonGroups = Object.fromEntries(Object.entries(REASONS).map(([k, list]) => [k, latest.filter((r) => (r.values.reasons || []).some((x) => list.includes(x))).length]));
    cov.asked = latest.length;
    return cov;
  }
  /** Suggestions from coverage and checklists. */
  function suggest(b, on) {
    on = on || core.today();
    const out = [];
    const add = (s) => out.push(Object.assign({level: 'routine', targets: [], refs: [], actions: [], dueDays: 30}, s, {due: core.addDays(on, s.dueDays || 30)}));
    const cov = coverage(b.people, on);
    if (cov.dropoutPenta1to3 != null && cov.dropoutPenta1to3 > 10) add({key: 'dropout_' + on.slice(0, 7), level: 'high', title: `Penta-1 to Penta-3 drop-out ${cov.dropoutPenta1to3}% (over 10%)`, why: 'Children start but do not finish the series: an access / tracking problem.', actions: ['Due-list tracking with the volunteer before each session', 'Ask reasons (Reasons for missed vaccines form) for each drop-out'], refs: ['uip2017', 'who_vccs2018'], dueDays: 14});
    for (const p of (b.places || []).filter((x) => x.type === 'anganwadi')) {
      const r = assess.latest(b.responses || [], 'anganwadi', p.id);
      if (!r || core.daysBetween(r.date, on) >= 90) add({key: 'awc_' + p.id + '_' + (r ? r.date : 'never'), title: `Anganwadi checklist due: ${p.name || ''}`, why: r ? 'Last checked ' + r.date : 'Never checked.', actions: ['Visit during the meal time; fill the Anganwadi checklist'], refs: ['poshan'], targets: [{type: 'place', id: p.id}], dueDays: 14});
      else if (r.result.band === 'high') add({key: 'awcgap_' + r.id, level: 'high', title: `${p.name || 'Anganwadi'}: ${r.result.label}`, why: r.result.items.slice(0, 5).join('; '), actions: r.result.actions.map((a) => a.text), refs: ['poshan'], targets: [{type: 'place', id: p.id}], dueDays: 14});
      const s = assess.latest(b.responses || [], 'session_site', p.id);
      if (s && s.result.band === 'high' && core.daysBetween(s.date, on) <= 30) add({key: 'sess_' + s.id, level: 'high', title: `Session site safety gaps at ${p.name || ''}`, why: s.result.items.slice(0, 4).join('; '), actions: s.result.actions.map((a) => a.text), refs: ['uip2017', 'mohfw_coldchain2016'], targets: [{type: 'place', id: p.id}], dueDays: 7});
    }
    return out;
  }
  return {AWC_INFRA, AWC_EQUIP, AWC_SERVICES, AWC_PRACTICE_PROBLEMS, SESSION_GOOD, REASONS, coverage, withReasons, suggest};
});
