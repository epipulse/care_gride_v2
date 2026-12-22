/* The sub-centre / PHC / CHC: OPD register, prescriptions, pharmacy dispensing, laboratory, stock and the daily report.
   - OPD (collection 'opd'): one record per visit. Patient by CareGrid card (CG:P:<id>) or name / age / sex / phone.
     Complaint, vitals, diagnosis group (syndromic groups follow IHIP's S-form spirit), prescription lines and lab tests.
   - Prescription line: item, dose (units each time), how often, days -> quantity to give (qtyFor).
   - Pharmacy: dispensing uses the stock ledger in stock.js (earliest expiry first). Short quantities are recorded as
     stock-outs on the OPD record and in the daily report. Every move carries the facility id.
   - Laboratory (collection 'labs'): ordered from OPD or walk-in; result entry uses one reagent / kit unit per test
     (LAB_TESTS[].reagent), recorded as a 'use' move so reagent stock is counted like medicines.
   - Daily report: OPD by sex and age, diagnosis groups, prescriptions, items dispensed, stock-outs, lab tests and
     positives, near-expiry and below-minimum stock, consultations. Saved as 'facreports' for the district.
   Medicine list: a common subset of the national / state essential medicines lists for PHCs; extend as needed. */
(function (root, factory) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const api = isNode ? factory(require('./core.js'), require('./stock.js')) : factory(root.CG.core, root.CG.stock);
  if (isNode) module.exports = api; else { root.CG = root.CG || {}; root.CG.clinic = api; }
})(typeof window !== 'undefined' ? window : globalThis, function (core, SK) {
  'use strict';

  /** Extra items a PHC pharmacy and lab keep (added to the stock catalogue). */
  const PHC_ITEMS = [
    {id: 'amoxicillin', name: 'Amoxicillin 500 mg capsule', unit: 'capsule', cat: 'Medicine', use: 'Bacterial infections (on prescription)'},
    {id: 'amox_syr', name: 'Amoxicillin syrup 125 mg/5 ml', unit: 'bottle', cat: 'Medicine', use: 'Children (on prescription)'},
    {id: 'azithromycin', name: 'Azithromycin 500 mg tablet', unit: 'tablet', cat: 'Medicine', use: 'On prescription'},
    {id: 'ciprofloxacin', name: 'Ciprofloxacin 500 mg tablet', unit: 'tablet', cat: 'Medicine', use: 'On prescription'},
    {id: 'metronidazole', name: 'Metronidazole 400 mg tablet', unit: 'tablet', cat: 'Medicine', use: 'On prescription'},
    {id: 'ibuprofen', name: 'Ibuprofen 400 mg tablet', unit: 'tablet', cat: 'Medicine', use: 'Pain, inflammation'},
    {id: 'cetirizine', name: 'Cetirizine 10 mg tablet', unit: 'tablet', cat: 'Medicine', use: 'Allergy'},
    {id: 'pantoprazole', name: 'Pantoprazole 40 mg tablet', unit: 'tablet', cat: 'Medicine', use: 'Acidity'},
    {id: 'domperidone', name: 'Domperidone 10 mg tablet', unit: 'tablet', cat: 'Medicine', use: 'Vomiting'},
    {id: 'salbutamol', name: 'Salbutamol 4 mg tablet', unit: 'tablet', cat: 'Medicine', use: 'Wheeze'},
    {id: 'telmisartan', name: 'Telmisartan 40 mg tablet', unit: 'tablet', cat: 'Medicine', use: 'Hypertension (on MO prescription)'},
    {id: 'atenolol', name: 'Atenolol 50 mg tablet', unit: 'tablet', cat: 'Medicine', use: 'Hypertension (on MO prescription)'},
    {id: 'amlodipine10', name: 'Amlodipine 10 mg tablet', unit: 'tablet', cat: 'Medicine', use: 'Hypertension (on MO prescription)'},
    {id: 'glimepiride', name: 'Glimepiride 1 mg tablet', unit: 'tablet', cat: 'Medicine', use: 'Diabetes (on MO prescription)'},
    {id: 'atorvastatin', name: 'Atorvastatin 10 mg tablet', unit: 'tablet', cat: 'Medicine', use: 'On MO prescription'},
    {id: 'povidone', name: 'Povidone-iodine ointment / solution', unit: 'tube', cat: 'Medicine', use: 'Wounds'},
    {id: 'dressing', name: 'Dressing pack (gauze, bandage)', unit: 'pack', cat: 'Consumable', use: 'Wounds'},
    {id: 'arv', name: 'Anti-rabies vaccine (ID / IM dose)', unit: 'dose', cat: 'Vaccine', use: 'Animal bite: day 0, 3, 7 (28)'},
    {id: 'td', name: 'Td vaccine', unit: 'dose', cat: 'Vaccine', use: 'Wounds, pregnancy'},
    {id: 'urine_strip', name: 'Urine dipstick (albumin / sugar)', unit: 'test', cat: 'Diagnostic', use: 'ANC, diabetes'},
    {id: 'hiv_kit', name: 'HIV rapid test kit', unit: 'test', cat: 'Diagnostic', use: 'ANC, ICTC'},
    {id: 'syphilis_kit', name: 'Syphilis rapid test kit', unit: 'test', cat: 'Diagnostic', use: 'ANC'},
    {id: 'hbsag_kit', name: 'HBsAg rapid test kit', unit: 'test', cat: 'Diagnostic', use: 'ANC, jaundice'},
    {id: 'dengue_kit', name: 'Dengue NS1 / IgM rapid test kit', unit: 'test', cat: 'Diagnostic', use: 'Fever (confirm by ELISA)'},
    {id: 'typhoid_kit', name: 'Typhoid rapid test kit', unit: 'test', cat: 'Diagnostic', use: 'Fever over 5 days (culture preferred)'},
    {id: 'blood_group', name: 'Blood grouping antisera (per test)', unit: 'test', cat: 'Diagnostic', use: 'ANC'},
    {id: 'slide', name: 'Glass slide (smear)', unit: 'piece', cat: 'Diagnostic', use: 'Malaria smear'}
  ];
  for (const x of PHC_ITEMS) if (!SK.ITEMS.some((y) => y.id === x.id)) SK.ITEMS.push(x);

  /** Lab tests: kind 'num' (value + unit + normal range), 'posneg', or 'text'. reagent: stock item used per test. */
  const LAB_TESTS = [
    {id: 'hb', name: 'Haemoglobin', kind: 'num', unit: 'g/dl', low: 11, high: 18, reagent: 'hb_strip'},
    {id: 'rbs', name: 'Random blood sugar', kind: 'num', unit: 'mg/dl', low: 70, high: 140, reagent: 'glucose_strip'},
    {id: 'fbs', name: 'Fasting blood sugar', kind: 'num', unit: 'mg/dl', low: 70, high: 100, reagent: 'glucose_strip'},
    {id: 'urine', name: 'Urine albumin / sugar', kind: 'text', reagent: 'urine_strip'},
    {id: 'upt', name: 'Pregnancy test', kind: 'posneg', reagent: 'preg_kit'},
    {id: 'malaria_rdt', name: 'Malaria RDT', kind: 'posneg', reagent: 'rdt_malaria', notify: true},
    {id: 'malaria_smear', name: 'Malaria smear', kind: 'posneg', reagent: 'slide', notify: true},
    {id: 'dengue', name: 'Dengue NS1 / IgM', kind: 'posneg', reagent: 'dengue_kit', notify: true},
    {id: 'typhoid', name: 'Typhoid rapid test', kind: 'posneg', reagent: 'typhoid_kit'},
    {id: 'hiv', name: 'HIV (screening)', kind: 'posneg', reagent: 'hiv_kit', confidential: true},
    {id: 'syphilis', name: 'Syphilis (RPR / rapid)', kind: 'posneg', reagent: 'syphilis_kit'},
    {id: 'hbsag', name: 'HBsAg', kind: 'posneg', reagent: 'hbsag_kit'},
    {id: 'blood_group', name: 'Blood group and Rh', kind: 'text', reagent: 'blood_group'},
    {id: 'sputum', name: 'Sputum sent for TB (NAAT / smear)', kind: 'text', reagent: 'sputum_cup', notify: true}
  ];
  const test = (id) => LAB_TESTS.find((t) => t.id === id) || {id, name: id, kind: 'text'};

  /** Diagnosis groups for the daily report (syndromic, in the spirit of IHIP's S-form, plus common PHC work). */
  const DIAG = [
    ['fever', 'Fever (less than 7 days)'], ['fever_long', 'Fever 7 days or more'], ['fever_rash', 'Fever with rash'], ['diarrhoea', 'Acute diarrhoea'],
    ['dysentery', 'Bloody diarrhoea'], ['ari', 'Cough / cold / ARI'], ['pneumonia', 'Pneumonia / breathing difficulty'], ['jaundice', 'Jaundice'],
    ['tb_suspect', 'Cough over 2 weeks (TB suspect)'], ['animal_bite', 'Animal / dog bite'], ['snake_bite', 'Snake bite'], ['scorpion_sting', 'Scorpion sting'], ['injury', 'Injury'],
    ['hypertension', 'Hypertension'], ['diabetes', 'Diabetes'], ['anc', 'Antenatal check-up'], ['pnc', 'Postnatal / newborn'], ['skin', 'Skin'],
    ['eye_ent', 'Eye / ENT'], ['mental', 'Mental health'], ['other', 'Other']
  ];
  const NOTIFY = ['fever_rash', 'dysentery', 'jaundice', 'animal_bite', 'snake_bite', 'tb_suspect'];
  /** How often: doses per day. SOS / STAT give the quantity written. */
  const FREQ = {OD: 1, BD: 2, TDS: 3, QID: 4, HS: 1, Weekly: 1 / 7, STAT: 0, SOS: 0};

  /** Quantity to give for one prescription line. */
  function qtyFor(line) {
    const f = FREQ[line.freq];
    if (!f) return Math.max(0, Math.ceil(+line.qty || +line.dose || 1));
    return Math.max(1, Math.ceil((+line.dose || 1) * f * (+line.days || 1)));
  }
  /** What can be given now, from this store (earliest expiry first), for every prescription line. */
  function dispensePlan(rx, moves, store, on, given) {
    const lines = (rx || []).map((l, i) => {
      const want = l.qty != null && l.qty !== '' ? +l.qty : qtyFor(l);
      const ask = given && given[i] != null ? Math.max(0, Math.min(+given[i] || 0, want)) : want; // the pharmacist may give less (stock, or part now)
      const p = SK.pick(moves, store.id, l.itemId, ask, on);
      return {itemId: l.itemId, want, give: ask - p.short, short: want - (ask - p.short), noStock: p.short, picks: p.picks};
    });
    return {lines, complete: lines.every((l) => !l.short), anyStock: lines.some((l) => l.give > 0)};
  }
  /** Move records for a dispensing (all lines), tagged with the facility, OPD visit and person. */
  function dispenseMoves(plan, store, opd, on) {
    const out = [];
    for (const l of plan.lines) for (const b of l.picks) out.push({storeId: store.id, facilityId: store.facilityId, itemId: l.itemId, qty: b.qty, batch: b.batch, expiry: b.expiry, type: 'dispense', opdId: opd.id, personId: opd.personId || null, date: on || core.today(), reason: 'Prescription'});
    return out;
  }
  /** Reagent use for one lab result (one unit per test), or [] when out of stock / no reagent. */
  function reagentMoves(testId, moves, store, labId, on) {
    const t = test(testId); if (!t.reagent || !store) return [];
    const p = SK.pick(moves, store.id, t.reagent, 1, on);
    return p.picks.map((b) => ({storeId: store.id, facilityId: store.facilityId, itemId: t.reagent, qty: b.qty, batch: b.batch, expiry: b.expiry, type: 'use', labId, date: on || core.today(), reason: 'Lab test: ' + t.name}));
  }
  /** Flag for a result: 'high', 'low', 'positive' or ''. */
  function flag(testId, value) {
    const t = test(testId);
    if (t.kind === 'num' && value !== '' && value != null) return +value < t.low ? 'low' : +value > t.high ? 'high' : '';
    if (t.kind === 'posneg') return /^pos/i.test(String(value)) ? 'positive' : '';
    return '';
  }
  /** Lab tests ordered but without a result. */
  function labQueue(opd, labs) {
    const done = new Set((labs || []).filter((l) => !l.deleted).map((l) => l.opdId + ':' + l.testId));
    const out = [];
    for (const o of opd || []) if (!o.deleted) for (const t of o.labs || []) if (!done.has(o.id + ':' + t)) out.push({opd: o, testId: t});
    return out;
  }
  /** OPD visits whose prescription is not yet (fully) dispensed. */
  const pharmacyQueue = (opd) => (opd || []).filter((o) => !o.deleted && (o.rx || []).length && !['dispensed', 'not_collected'].includes(o.pharmacy));

  const ageGroup = (sexAge) => { const m = String(sexAge || '').match(/(\d+)\s*(m|mo|month)/i); if (m) return 'u5'; const y = +(String(sexAge || '').match(/\d+/) || [NaN])[0]; return isNaN(y) ? '' : y < 5 ? 'u5' : y >= 60 ? 'o60' : 'adult'; };
  const sexOf = (sexAge) => (/\bF\b|female|^F|F$/i.test(String(sexAge || '')) ? 'F' : /\bM\b|male|^M|M$/i.test(String(sexAge || '')) ? 'M' : '');

  /** The day's report for one facility. */
  function dailyReport(d, facilityId, on) {
    const mine = (x) => !x.deleted && x.facilityId === facilityId;
    const opd = (d.opd || []).filter((o) => mine(o) && o.date === on);
    const labs = (d.labs || []).filter((l) => mine(l) && l.date === on);
    const myStores = (d.stores || []).filter(mine);
    const ids = new Set(myStores.map((s) => s.id));
    const moves = (d.moves || []).filter((m) => ids.has(m.storeId));
    const today = moves.filter((m) => m.date === on);
    const sum = (list) => { const o = {}; for (const m of list) o[m.itemId] = (o[m.itemId] || 0) + (+m.qty || 0); return Object.entries(o).map(([itemId, qty]) => ({itemId, name: SK.item(itemId).name, unit: SK.item(itemId).unit, qty})).sort((a, b) => b.qty - a.qty); };
    const diag = {}; for (const o of opd) for (const g of o.diag || []) diag[g] = (diag[g] || 0) + 1;
    const short = {}; for (const o of opd) for (const s of o.short || []) short[s.itemId] = (short[s.itemId] || 0) + s.qty;
    const labBy = {}; for (const l of labs) { const k = labBy[l.testId] = labBy[l.testId] || {testId: l.testId, name: test(l.testId).name, done: 0, positive: 0, abnormal: 0}; k.done++; if (l.flag === 'positive') k.positive++; else if (l.flag) k.abnormal++; }
    const stock = [];
    for (const s of myStores) for (const r of SK.storeStatus(s, d.moves || [], on)) if (['stockout', 'low'].includes(r.state) || r.expiringSoon || r.expired) stock.push({store: s.name, itemId: r.itemId, name: r.item.name, soh: r.soh, state: r.state, mos: r.mos, expiringSoon: r.expiringSoon, nextExpiry: r.nextExpiry, expired: r.expired});
    const cons = (d.consults || []).filter(mine);
    return {
      date: on, facilityId,
      opd: {total: opd.length, newCases: opd.filter((o) => o.visit !== 'follow-up').length, followUp: opd.filter((o) => o.visit === 'follow-up').length,
        male: opd.filter((o) => sexOf(o.patient && o.patient.sexAge) === 'M').length, female: opd.filter((o) => sexOf(o.patient && o.patient.sexAge) === 'F').length,
        under5: opd.filter((o) => ageGroup(o.patient && o.patient.sexAge) === 'u5').length, over60: opd.filter((o) => ageGroup(o.patient && o.patient.sexAge) === 'o60').length,
        referred: opd.filter((o) => o.referTo).length, toField: opd.filter((o) => o.toField).length},
      diagnoses: DIAG.filter(([k]) => diag[k]).map(([k, label]) => ({id: k, label, n: diag[k], notify: NOTIFY.includes(k)})),
      prescriptions: opd.filter((o) => (o.rx || []).length).length,
      dispensed: sum(today.filter((m) => m.type === 'dispense')),
      shortages: Object.entries(short).map(([itemId, qty]) => ({itemId, name: SK.item(itemId).name, qty})),
      received: sum(today.filter((m) => ['receipt', 'transfer_in'].includes(m.type) && !m.pending)),
      issued: sum(today.filter((m) => m.type === 'transfer_out')),
      lab: Object.values(labBy), labTotal: labs.length, reagentsUsed: sum(today.filter((m) => m.type === 'use' && m.labId)),
      stock,
      consults: {received: cons.filter((c) => c.sentOn === on && c.direction !== 'facility-to-field').length, answered: cons.filter((c) => c.seenOn === on && c.advice).length, toField: cons.filter((c) => c.sentOn === on && c.direction === 'facility-to-field').length}
    };
  }
  /** Monthly utilisation for one store: per item opening, received, dispensed / used, issued, closing. */
  function utilisation(moves, store, from, to) {
    const mv = (moves || []).filter((m) => m.storeId === store.id && !(m.type === 'transfer_in' && m.pending));
    const sign = (m) => SK.MOVE_TYPES[m.type] || 0;
    const items = [...new Set(mv.map((m) => m.itemId))];
    return items.map((itemId) => {
      const x = mv.filter((m) => m.itemId === itemId);
      const before = x.filter((m) => m.date < from).reduce((s, m) => s + sign(m) * m.qty, 0);
      const inP = x.filter((m) => m.date >= from && m.date <= to);
      const got = inP.filter((m) => sign(m) > 0).reduce((s, m) => s + m.qty, 0);
      const by = (t) => inP.filter((m) => t.includes(m.type)).reduce((s, m) => s + m.qty, 0);
      const used = by(['dispense', 'use']), issued = by(['transfer_out']), lost = by(['expired', 'damaged', 'adjust_minus', 'return_out']);
      return {itemId, name: SK.item(itemId).name, unit: SK.item(itemId).unit, opening: before, received: got, used, issued, lost, closing: before + got - used - issued - lost};
    }).sort((a, b) => b.used - a.used);
  }

  /* ---------- nursing station, OT and the monthly facility checklist ---------- */
  /** Nursing procedures (collection 'nursing'). Dressings keep a photo before and after (wound only, no face). */
  const NURSING = {
    injection: {label: 'Injection', icon: '💉', fields: ['item', 'route', 'site', 'dose', 'testDose', 'reaction']},
    dressing: {label: 'Dressing', icon: '🩹', fields: ['woundSite', 'woundType', 'size', 'exudate', 'signs', 'material', 'photoBefore', 'photoAfter', 'nextOn']},
    suturing: {label: 'Suturing / suture removal', icon: '🪡', fields: ['woundSite', 'stitches', 'photoBefore', 'photoAfter', 'nextOn']},
    nebulisation: {label: 'Nebulisation', icon: '🌫', fields: ['item', 'dose', 'spo2Before', 'spo2After']},
    iv: {label: 'IV fluids / cannula', icon: '🩸', fields: ['item', 'volume', 'site', 'reaction']},
    other: {label: 'Other procedure', icon: '🧑‍⚕️', fields: ['note']}
  };
  const ROUTES = ['IM', 'IV', 'SC', 'ID (intradermal)', 'Oral'];
  const WOUND_TYPES = ['Clean cut', 'Lacerated', 'Abrasion', 'Burn', 'Animal bite', 'Ulcer (diabetic / pressure)', 'Abscess (after drainage)', 'Surgical wound'];
  const WOUND_SIGNS = ['Redness spreading', 'Swelling', 'Pus', 'Foul smell', 'Fever', 'Healing well', 'Slough / dead tissue'];

  /** OT checklists. Major OT follows the WHO Surgical Safety Checklist (sign in, time out, sign out); minor OT a short form. */
  const OT = {
    preop: {label: 'Before surgery (ward / pre-op)', items: ['Informed written consent signed', 'Identity band / name confirmed', 'Nil by mouth since (time recorded)', 'Allergies checked', 'Investigations seen (Hb, sugar, HIV / HBsAg as per policy)', 'Site marked', 'Pre-medication / antibiotic prophylaxis given as advised', 'Jewellery, dentures removed', 'Bladder emptied']},
    signin: {label: 'Sign in (before anaesthesia)', major: true, items: ['Patient confirmed identity, site, procedure and consent', 'Site marked', 'Anaesthesia machine and medicines checked', 'Pulse oximeter on and working', 'Known allergy asked', 'Difficult airway / aspiration risk assessed, equipment available', 'Risk of blood loss over 500 ml (7 ml/kg in children) assessed, IV access and fluids planned']},
    timeout: {label: 'Time out (before skin incision)', major: true, items: ['All team members introduced by name and role', 'Patient, site and procedure confirmed aloud', 'Antibiotic prophylaxis given in the last 60 minutes', 'Critical steps, duration and blood loss anticipated (surgeon)', 'Patient-specific concerns (anaesthetist)', 'Sterility confirmed, equipment issues (nurse)', 'Essential imaging displayed']},
    signout: {label: 'Sign out (before the patient leaves the OT)', major: true, items: ['Name of the procedure recorded', 'Instrument, sponge and needle counts correct', 'Specimen labelled (with the patient\'s name)', 'Equipment problems noted', 'Key concerns for recovery and management discussed']},
    minor: {label: 'Minor OT / procedure room', items: ['Consent taken', 'Identity and site confirmed', 'Allergy asked', 'Sterile instruments (autoclave indicator seen)', 'Hand hygiene and sterile gloves', 'Local anaesthetic dose recorded', 'Sharps disposed in the puncture-proof container', 'Biomedical waste segregated by colour']},
    postop: {label: 'After surgery (recovery / post-op)', items: ['Vital signs every 15 minutes until stable', 'Pain assessed and treated', 'Wound / dressing dry', 'Bleeding checked', 'Urine passed', 'Fit to discharge or shift (criteria met)', 'Discharge advice and follow-up date given', 'Dressing / suture removal date given']}
  };
  /** OT record helper: which lists apply. */
  const otLists = (kind) => (kind === 'major' ? ['preop', 'signin', 'timeout', 'signout', 'postop'] : ['minor', 'postop']);
  const otComplete = (rec) => otLists(rec.kind).every((k) => OT[k].items.every((_, i) => ((rec.checks || {})[k] || [])[i]));

  /** Monthly facility checklist (MO or nursing officer). Themes follow Kayakalp, NQAS and IPHS 2022 (summary items;
      use the full official assessment toolkits for certification). Answer: yes / partly / no; score = yes 2, partly 1. */
  const FACILITY_CHECKS = [
    ['Services', ['OPD runs on all working days at the posted hours', '24x7 delivery / emergency services as per facility level', 'Essential medicines list displayed; free medicines given', 'Essential lab tests available as per IPHS', 'Teleconsultation / e-Sanjeevani working', 'Referral transport (108 / 102) reachable']],
    ['Staff', ['MO in position and present', 'Staff nurses / nursing officers as sanctioned', 'Pharmacist present', 'Lab technician present', 'Staff trained in infection prevention this year']],
    ['Medicines and lab', ['No stock-out of tracer medicines this month', 'Expiry checked; nothing expired on the shelf', 'Cold chain: ILR / deep freezer temperature logged twice daily', 'Lab quality control done (internal)', 'Drug storage clean, off the floor, away from sunlight']],
    ['Infection prevention', ['Hand-wash stations with soap and water at every point of care', 'Autoclave working; indicator strips used', 'Instruments decontaminated and sterilised as per protocol', 'Labour room and OT cleaned and fumigated as per schedule', 'PPE available (gloves, masks, aprons)', 'Needle-stick injury protocol and PEP available']],
    ['Biomedical waste (BMW Rules 2016)', ['Colour-coded bins with liners at every point', 'Sharps in puncture-proof containers', 'Waste handed to the authorised CBWTF daily; records kept', 'Liquid waste pre-treated', 'Staff immunised against hepatitis B']],
    ['Upkeep and environment', ['Building clean; no leaks, cracks or seepage', 'Toilets clean and working (separate for women, accessible)', 'Safe drinking water for patients', 'Power backup (generator / inverter / solar) working', 'No stagnant water or breeding sites on the campus', 'Garden / premises free of garbage and stray animals', 'Adequate lighting and fans in wards']],
    ['Patient rights and safety', ['Citizen charter and signage displayed', 'Privacy screens in examination and labour areas', 'Grievance / feedback system working', 'Fire extinguishers filled and staff know how to use them', 'Emergency tray / crash cart checked this month']],
    ['Records', ['OPD, IPD, lab, pharmacy and stock registers up to date', 'HMIS / portal reports sent on time', 'Deaths reviewed (maternal, infant) as per guideline']]
  ];
  function facilityScore(answers) {
    const sections = FACILITY_CHECKS.map(([name, items], si) => {
      const a = items.map((_, i) => (answers || {})[si + '.' + i]);
      const got = a.reduce((s, x) => s + (x === 'yes' ? 2 : x === 'partly' ? 1 : 0), 0), done = a.filter(Boolean).length;
      return {name, score: done ? Math.round((got / (2 * done)) * 100) : null, done, total: items.length, gaps: items.filter((_, i) => a[i] === 'no')};
    });
    const all = sections.filter((x) => x.score != null);
    return {sections, overall: all.length ? Math.round(all.reduce((s, x) => s + x.score, 0) / all.length) : null};
  }

  /** Reminder times by how often (Dawai Dost style slots). */
  const TIMES = {OD: ['08:00'], BD: ['08:00', '20:30'], TDS: ['08:00', '14:00', '20:30'], QID: ['07:00', '12:00', '17:00', '21:30'], HS: ['21:30'], Weekly: ['08:00']};
  /** Reminders for the family from a shared prescription: one per medicine actually given, until the course ends,
      plus a refill reminder 3 days before a long course (28 days or more) runs out, and the follow-up date. */
  function remindersFromRx(o) {
    const out = [], given = new Map((o.dispensed || []).map((x) => [x.itemId, x.given]));
    const who = (o.patient || {}).name || '';
    for (const l of o.rx || []) {
      if (!TIMES[l.freq]) continue;
      const g = given.has(l.itemId) ? given.get(l.itemId) : null;
      if (g === 0) continue; // not given: nothing to remind about yet
      const days = +l.days || 1, until = core.addDays(o.date, days - 1);
      out.push({opdId: o.id, kind: 'medicine', who, title: SK.item(l.itemId).name, times: TIMES[l.freq], repeat: l.freq === 'Weekly' ? 'weekly' : 'daily', weekday: l.freq === 'Weekly' ? new Date(o.date).getDay() : null,
        start: o.date, until, food: l.food || '', note: [(+l.dose || 1) + ' ' + SK.item(l.itemId).unit + '(s) each time', l.note].filter(Boolean).join(' · '), byName: o.doctor || o.facilityName || '', log: {}});
      if (days >= 28) out.push({opdId: o.id, kind: 'refill', who, title: 'Refill: ' + SK.item(l.itemId).name, times: ['10:00'], repeat: 'once', date: core.addDays(until, -3), note: 'Collect from ' + (o.facilityName || 'the facility') + ' before the tablets run out', log: {}});
    }
    if (o.followUp && o.followUp.date) out.push({opdId: o.id, kind: 'appointment', who, title: 'Review at ' + (o.facilityName || 'the facility'), times: ['09:00'], repeat: 'once', date: o.followUp.date, note: o.followUp.what || '', log: {}});
    return out;
  }
  /** Days of medicine left for each line of a prescription, from the date given. */
  function daysLeft(o, on) {
    return (o.rx || []).map((l) => ({itemId: l.itemId, name: SK.item(l.itemId).name, left: Math.max(0, (+l.days || 0) - core.daysBetween(o.date, on || core.today()))}));
  }

  return {NURSING, ROUTES, WOUND_TYPES, WOUND_SIGNS, OT, otLists, otComplete, FACILITY_CHECKS, facilityScore, TIMES, remindersFromRx, daysLeft, PHC_ITEMS, LAB_TESTS, test, DIAG, NOTIFY, FREQ, qtyFor, dispensePlan, dispenseMoves, reagentMoves, flag, labQueue, pharmacyQueue, dailyReport, utilisation};
});
