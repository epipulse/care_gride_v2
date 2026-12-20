/* Teams, kits and the manager's monthly plan.
   Five field teams, each with an equipment kit (reusable, checked / calibrated) and supplies used per unit of work:
     enumerator     house-to-house visits (1 person)                         per house / per person tested
     environment    environment surveillance (2 people)                     per measurement point / water source / breeding site
     occupational   occupational hygiene and worker screening (2-3 people)   per workplace / per worker tested
     camp           screening camp (CHO + 2-3 helpers)                       per person screened, by test
     response       field response / vector control (2 people)              from the open incidents (respond.js)
   plan() turns what is due (house visits, measurement rounds, water tests, breeding rechecks, workplaces, worker tests,
   camps, open incidents) into team-days and supplies, and compares supplies with a store's stock: shortfall → indent.
   Rates (houses a day, people a camp day, tests per item) are planning values; change them in RATES. */
(function (root, factory) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const api = isNode ? factory(require('./core.js'), require('./assess.js'), require('./vector.js'), require('./respond.js'), require('./stock.js'))
    : factory(root.CG.core, root.CG.assess, root.CG.vector, root.CG.respond, root.CG.stock);
  if (isNode) module.exports = api; else { root.CG = root.CG || {}; root.CG.logistics = api; }
})(typeof window !== 'undefined' ? window : globalThis, function (core, assess, vector, respond, stock) {
  'use strict';
  // consumables used by field teams (added to the stock catalogue so they can be stocked, issued and indented)
  const MORE = [
    {id: 'lancet', name: 'Lancet (single use)', unit: 'piece', cat: 'Consumable', use: 'Finger prick'},
    {id: 'swab', name: 'Alcohol swab', unit: 'piece', cat: 'Consumable', use: 'Skin cleaning'},
    {id: 'gloves', name: 'Examination gloves', unit: 'pair', cat: 'Consumable', use: 'Examination, VIA, sharps'},
    {id: 'via_set', name: 'VIA consumables (3-5% acetic acid, cotton, disposable speculum)', unit: 'woman', cat: 'Consumable', use: 'Cervical screening'},
    {id: 'tongue_dep', name: 'Tongue depressor', unit: 'piece', cat: 'Consumable', use: 'Oral examination'},
    {id: 'sickle_test', name: 'Sickle cell point-of-care test', unit: 'test', cat: 'Diagnostic', use: 'Sickle cell screening'},
    {id: 'mouthpiece', name: 'Spirometer mouthpiece with filter + nose clip', unit: 'piece', cat: 'Consumable', use: 'Spirometry (one per person)'},
    {id: 'h2s_vial', name: 'H2S strip / vial (water bacteria field test)', unit: 'test', cat: 'Water', use: 'Faecal contamination of water'},
    {id: 'chlorine_test', name: 'Residual chlorine test (OT / DPD)', unit: 'test', cat: 'Water', use: 'Chlorine at the tap'},
    {id: 'larva_vial', name: 'Larva collection vial with label', unit: 'piece', cat: 'Vector control', use: 'Sending larvae for identification'},
    {id: 'battery', name: 'Battery (AA)', unit: 'piece', cat: 'Consumable', use: 'Meters, torches'},
    {id: 'qr_card', name: 'QR health card (printed, laminated / sticker)', unit: 'card', cat: 'Stationery', use: 'One per new person'},
    {id: 'consent_form', name: 'Consent / information sheet (printed)', unit: 'sheet', cat: 'Stationery', use: 'One per new family'}
  ];
  for (const m of MORE) if (!stock.ITEMS.some((x) => x.id === m.id)) stock.ITEMS.push(m);

  const RATES = {housesPerDay: 15, campPerDay: 50, workersPerDay: 30, pointsPerRound: 4, envPointsPerDay: 8, waterPerDay: 10, sitesPerDay: 15, workplacesPerDay: 2, ringHousesPerDay: 20};

  /** Teams: who, equipment kit (with checks), supplies per unit of work. */
  const TEAMS = {
    enumerator: {label: 'House-to-house enumerator', icon: '🚶', who: 'ASHA / volunteer / enumerator (1)',
      kit: ['Android phone with CareGrid, GPS on, power bank', 'ID card, consent sheets, QR cards for new people', 'Digital thermometer', 'Validated automatic BP monitor (adult and large cuffs)', 'Glucometer', 'Digital weighing scale (mother-child tare), infantometer / measuring tape, MUAC tapes', 'Torch and larva dipper / pipette with vials (container check)', 'ORS, zinc, paracetamol, IFA, condoms / pills (ASHA drug kit)', 'Sharps box and waste bag', 'IEC flip book and leaflets'],
      checks: ['BP monitor: compare with a mercury / reference device every 6 months', 'Weighing scale: check with a known weight every month', 'Glucometer: control solution when a new strip box is opened'],
      perUnit: {house: {iec_leaflet: 1}, newPerson: {qr_card: 1}, newFamily: {consent_form: 1}}},
    environment: {label: 'Environment surveillance team', icon: '🌫', who: 'Health inspector / MPW + volunteer (2)',
      kit: ['Sound level meter, Class 2, with acoustic calibrator', 'Low-cost PM2.5 sensor (co-located with a reference monitor once a season)', 'Thermo-hygrometer in a shade (or WBGT meter)', 'Water test kit: H2S vials, residual chlorine (OT / DPD) kit, sample bottles, cool box', 'Larva dipper (350 ml), pipettes, white tray, torch, labelled vials', 'GPS phone with CareGrid; measuring tape; camera'],
      checks: ['Sound meter: field-calibrate before and after each round (calibrator)', 'PM sensor: replace / zero as per the maker; compare with CPCB station each season', 'Thermometer and hygrometer: compare with a reference once a year'],
      perUnit: {point: {battery: 0.25}, water: {h2s_vial: 1, chlorine_test: 1}, site: {larva_vial: 0.5}}},
    occupational: {label: 'Occupational hygiene team', icon: '🦺', who: 'Occupational health MO / industrial hygienist + technician (2-3)',
      kit: ['Sound level meter (Class 2) and, if available, noise dosimeter', 'PM2.5 / dust monitor; lux meter (phone app for screening)', 'Thermo-hygrometer / WBGT meter (heat stress)', 'Portable spirometer (ATS/ERS standard) with calibration syringe', 'Screening audiometer with headphones (quiet room needed)', 'BP monitor, glucometer, weighing scale, stadiometer, Snellen and colour-vision (Ishihara) charts', 'N95 / P2 respirators for the team; demonstration respirators', 'Exposure history forms on the phone; camera'],
      checks: ['Spirometer: 3-litre syringe calibration check every day of use', 'Audiometer: biological check daily, full calibration yearly', 'Sound meter: calibrator before and after each survey'],
      perUnit: {workplace: {iec_leaflet: 10, n95: 5}, spiro: {mouthpiece: 1}, audio: {}, cxr: {}, worker: {}}},
    camp: {label: 'Screening camp team', icon: '🏕', who: 'CHO / MO + ANM + 2 helpers',
      kit: ['Tables, chairs, screen / curtain for privacy, registration desk with phone / laptop', 'BP monitors (2), glucometer, haemoglobinometer', 'VIA set: light source, speculums (sterilised), trays', 'Snellen / E chart with 6 m rope', 'Tongue depressors and torch (oral)', 'Sharps box, waste bags (colour-coded), hand rub', 'Referral slips; drugs for treating what is found (as per MO)'],
      checks: ['Speculums sterilised (count in, count out)', 'Haemoglobinometer: control cuvette daily'],
      perTest: {sugar: {glucose_strip: 1, lancet: 1, swab: 1}, hb: {hb_strip: 1, lancet: 1, swab: 1}, cervix: {via_set: 1, gloves: 1}, oral: {tongue_dep: 1, gloves: 0.2}, sickle: {sickle_test: 1, lancet: 1, swab: 1}, bp: {}, breast: {}, vision: {}, spiro: {mouthpiece: 1}, audio: {}, cxr: {}}},
    response: {label: 'Field response / vector control team', icon: '🚨', who: 'MPW / insect collector + volunteer (2)',
      kit: ['Larva dippers, torch, labelled vials', 'Hand compression sprayer / measuring cups for larvicide; gloves, mask', 'Malaria RDTs, slides and lancets (malaria areas)', 'ORS, zinc, chlorine tablets, bleaching powder', 'IEC leaflets; house marking chalk / stickers'],
      checks: ['Larvicide stored away from food, in labelled containers; check expiry'],
      perUnit: {}}
  };
  const addTo = (t, per, n) => { for (const [k, q] of Object.entries(per || {})) t[k] = (t[k] || 0) + Math.ceil(q * n); };
  /** Measurement rounds in a window: one round per interval (by month). */
  function rounds(on, days) {
    let n = 0, d = on;
    const end = core.addDays(on, days);
    while (d < end) { n++; d = core.addDays(d, assess.measureInterval(+d.slice(5, 7))); }
    return n;
  }

  /**
   * Manager plan for one grid bundle over `days` (default 30).
   * Returns {activities: [{team, what, count, unit, teamDays, note}], supplies: {itemId: qty}, teamDays: {team: days}, incidents}.
   */
  function plan(b, on, days, opts) {
    on = on || core.today(); days = days || 30; opts = opts || {};
    const R = Object.assign({}, RATES, opts.rates || {});
    const acts = [], sup = {};
    const act = (team, what, count, unit, perDay, note, supplies) => { if (!count) return; const td = perDay >= 1e8 ? 0 : Math.ceil((count / perDay) * 10) / 10; acts.push({team, what, count, unit, teamDays: td, note: note || ''}); if (supplies) for (const [k, q] of Object.entries(supplies)) sup[k] = (sup[k] || 0) + q; };
    const resp = b.responses || [];

    // house-to-house: houses not visited in the last 90 days, plus new people / families expected
    const lastHouse = (id) => (b.visits || []).filter((v) => v.targetType === 'house' && v.targetId === id).map((v) => v.date).sort().slice(-1)[0];
    const dueHouses = (b.houses || []).filter((h) => { const l = lastHouse(h.id); return !l || core.daysBetween(l, on) >= 90 - days; });
    const noCard = (b.people || []).filter((p) => !p.cardIssued).length;
    const s1 = {}; addTo(s1, TEAMS.enumerator.perUnit.house, dueHouses.length); addTo(s1, TEAMS.enumerator.perUnit.newPerson, noCard);
    act('enumerator', 'House visits due (not visited in 90 days)', dueHouses.length, 'houses', R.housesPerDay, noCard ? noCard + ' people still need a QR card' : '', s1);

    // environment: measurement rounds × points, water sources, breeding sites, Aedes survey
    const pts = new Set(resp.filter((r) => r.formId === 'env_measure').map((r) => (r.values.zone || '') + '|' + (r.values.pointName || (r.lat ? r.lat.toFixed(4) + ',' + r.lon.toFixed(4) : '')))).size || R.pointsPerRound;
    const nr = rounds(on, days);
    const m = +on.slice(5, 7);
    const s2 = {}; addTo(s2, TEAMS.environment.perUnit.point, pts * nr);
    act('environment', `Noise / PM2.5 / heat rounds (${nr} round${nr > 1 ? 's' : ''} × ${pts} points; ${m >= 3 && m <= 6 ? 'heat season: daily heat readings' : m >= 10 || m <= 2 ? 'winter: weekly PM2.5' : 'monthly'})`, pts * nr, 'readings', R.envPointsPerDay, 'Same fixed points every round', s2);
    const water = (b.places || []).filter((p) => p.type === 'water' && p.status !== 'closed');
    const waterDue = water.filter((p) => !p.inspected || core.daysBetween(p.inspected, on) >= 30 - days / 2);
    const s3 = {}; addTo(s3, TEAMS.environment.perUnit.water, waterDue.length);
    act('environment', 'Water source checks with H2S and residual chlorine tests (monthly for each mapped source)', waterDue.length, 'sources', R.waterPerDay, '', s3);
    const re = vector.rechecks(b.places, core.addDays(on, Math.min(days, 7)));
    const s4 = {}; addTo(s4, TEAMS.environment.perUnit.site, re.length);
    act('environment', 'Breeding site rechecks (7 days if positive, 14-30 if negative)', re.length * Math.max(1, Math.floor(days / 14)), 'site visits', R.sitesPerDay, re.filter((x) => x.positive).length + ' positive sites', s4);
    const rainy = m >= 6 && m <= 11;
    act('environment', `Aedes larval survey (house, container, Breteau index) ${rainy ? 'every 2 weeks in the rainy season' : 'monthly'}`, rainy ? Math.ceil(days / 14) : 1, 'survey rounds', 1, 'Sample of houses, the same each round');

    // occupational: workplaces due, worker tests due
    const wps = (b.places || []).filter((p) => p.type === 'workplace' && p.status !== 'closed');
    const lastOf = (formId, id) => resp.filter((r) => r.formId === formId && r.targetId === id).sort((a, c) => (a.date < c.date ? 1 : -1))[0];
    const wpDue = wps.filter((p) => { const r = lastOf('workplace_osh', p.id); return !r || core.daysBetween(r.date, on) >= (r.result.band === 'high' ? 90 : 365) - days; });
    const s5 = {}; addTo(s5, TEAMS.occupational.perUnit.workplace, wpDue.length);
    act('occupational', 'Workplace OSH checklist + industrial hygiene walk-through (with noise, dust, heat, light readings)', wpDue.length, 'workplaces', R.workplacesPerDay, wpDue.map((p) => p.name).slice(0, 4).join(', '), s5);
    const sp = assess.screeningPlan(b.people || [], resp, b.grid, on);
    for (const t of sp.filter((x) => ['spiro', 'audio', 'cxr'].includes(x.id))) {
      const s = {}; addTo(s, TEAMS.occupational.perUnit[t.id], t.due.length);
      act('occupational', `Worker ${t.label.split(' (')[0].toLowerCase()} (exposure-based)`, t.due.length, 'workers', t.id === 'cxr' ? 1e9 : R.workersPerDay, t.id === 'cxr' ? 'Refer to the X-ray facility; no team-days' : '', s);
    }

    // screening camps (non-home tests); home tests go with the enumerator
    const campTests = sp.filter((x) => !x.home && !['spiro', 'audio', 'cxr'].includes(x.id) && x.due.length);
    const people = new Set([].concat(...campTests.map((t) => t.due)));
    const s6 = {};
    for (const t of campTests) addTo(s6, TEAMS.camp.perTest[t.id] || {}, t.due.length);
    act('camp', 'Screening camps: ' + campTests.map((t) => `${t.label.split(' (')[0]} ${t.due.length}`).join(', '), people.size, 'people', R.campPerDay, 'One camp day covers about ' + R.campPerDay + ' people; hold at the Anganwadi / school / AAM', s6);
    const homeTests = sp.filter((x) => x.home && x.due.length);
    for (const t of homeTests) act('enumerator', `${t.label.split(' (')[0]} during house visits`, t.due.length, 'people', 1e9, 'No extra team-days', {});

    // response: open incidents
    const inc = respond.incidents(b, on).filter((i) => i.status !== 'verified');
    const need = respond.needs(inc);
    const ring = inc.reduce((s, i) => s + i.houses.length, 0);
    act('response', `Open field responses: ${inc.length} (${inc.map((i) => i.kind).join(', ')})`, ring, 'ring houses', R.ringHousesPerDay, inc.map((i) => i.title).slice(0, 3).join('; '), need);

    const teamDays = {};
    for (const a of acts) teamDays[a.team] = Math.round(((teamDays[a.team] || 0) + a.teamDays) * 10) / 10;
    return {from: on, to: core.addDays(on, days), activities: acts, supplies: sup, teamDays, incidents: inc};
  }
  /** Compare plan supplies with a store: [{itemId, name, need, soh, short}] (short > 0 → add to indent). */
  function shortfall(supplies, store, moves, on) {
    const st = Object.fromEntries(stock.storeStatus(store, moves, on).map((r) => [r.itemId, r]));
    return Object.entries(supplies).map(([id, need]) => ({itemId: id, name: stock.item(id).name, unit: stock.item(id).unit, need, soh: st[id] ? st[id].soh : 0, short: Math.max(0, need - (st[id] ? st[id].soh : 0))}))
      .sort((a, b) => b.short - a.short);
  }
  return {TEAMS, RATES, MORE, rounds, plan, shortfall};
});
