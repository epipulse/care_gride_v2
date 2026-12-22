/* Demo grid with MADE-UP people, for training and trying the app. Never mix with real data:
   load it in Training mode (Settings), which uses a separate database that never syncs. */
(function (root) {
  'use strict';
  async function load(S) {
    const C = root.CG.core;
    const on = C.today();
    const d = (n) => C.addDays(on, n);
    const base = {lat: 16.3632, lon: 80.5568};
    const me = await S.save('staff', {name: 'Test Field Staff', role: 'Field staff', phone: ''});
    await S.save('staff', {name: 'Test Supervisor', role: 'Supervisor', envEntry: true, envGrantedOn: on, envGrantedBy: 'demo', envNote: 'Demo: environment team'});
    const g = await S.save('grids', {code: 'NU-G01', name: 'Demo grid (made-up data)', village: 'Nuthakki', villageCode: 'NU', ward: 4, targetHouseholds: 60,
      staffId: me.id, volunteerName: 'Test Volunteer', volunteerPhone: '', centre: {lat: base.lat, lon: base.lon}});
    await S.save('envs', {gridId: g.id, updated: d(-30), population: 240, strayDogs: 25, ownedDogs: 8, dogsVaccinated: 'No', ponds: 1, openWells: 2, canal: 'Yes', paddy: 'Yes',
      waterlogging: 'Yes', openDrainsMetres: 600, pipedWater: 40, openDefecation: 'No', wasteCollection: 'Irregular', constructionSites: 1, tyreScrapShops: 1, pigs: 6});
    const fac = [
      {name: 'Demo Sub-centre (AAM)', level: 'sc', dlat: 0.004, dlon: 0.003, services: ['ANC', 'Immunisation', 'NCD screening and drugs', 'Free medicines']},
      {name: 'Demo PHC', level: 'phc', dlat: -0.03, dlon: 0.02, services: ['ANC', 'Delivery 24x7', 'Immunisation', 'NCD screening and drugs', 'Malaria / dengue test', 'Lab', 'Anti-rabies vaccine', 'Free medicines']},
      {name: 'Demo CHC', level: 'chc', dlat: 0.08, dlon: -0.05, services: ['ANC', 'Delivery 24x7', 'C-section', 'Newborn care (SNCU / NBSU)', 'TB testing (NAAT)', 'X-ray', 'Emergency 24x7', 'Anti-rabies vaccine', 'Anti-snake venom']},
      {name: 'Demo tertiary hospital', level: 'tertiary', dlat: 0.05, dlon: 0.15, services: ['Emergency 24x7', 'Specialist OPD', 'Blood bank', 'Mental health', 'DEIC (child development)']}
    ];
    for (const f of fac) await S.save('facilities', {name: f.name, level: f.level, services: f.services, lat: base.lat + f.dlat, lon: base.lon + f.dlon});
    const names = [['Test Ravi', 'M'], ['Test Lakshmi', 'F'], ['Test Suresh', 'M'], ['Test Padma', 'F'], ['Test Kumar', 'M'], ['Test Anitha', 'F'], ['Test Raju', 'M'], ['Test Sita', 'F']];
    const houses = [];
    for (let i = 1; i <= 16; i++) {
      const h = await S.save('houses', {gridId: g.id, houseNo: i, lat: base.lat + (Math.floor((i - 1) / 4) - 1.5) * 0.0006, lon: base.lon + (((i - 1) % 4) - 1.5) * 0.0007, gpsAcc: 6,
        houseType: i % 5 === 0 ? 'Kutcha' : 'Pucca', areaSqft: 250 + (i % 4) * 100, rooms: 1 + (i % 3), water: i % 3 ? 'Public tap' : 'Hand pump / borewell', toilet: i % 7 ? 'Own toilet, used' : 'Open defecation',
        wastewater: i % 4 ? 'Open drain' : 'Collects near house', fuel: i % 4 ? 'LPG / electric' : 'Wood / dung / crop waste',
        containersWet: 3 + (i % 3), containersPositive: i % 6 === 0 ? 2 : 0, entoDate: d(-(i % 10)), formVersion: 'demo'});
      houses.push(h);
      const ring = (lat, lon, s) => [[lat - s, lon - s], [lat - s, lon + s], [lat + s, lon + s], [lat + s, lon - s]];
      await S.save('buildings', {gridId: g.id, lat: h.lat, lon: h.lon, areaM2: 60 + i * 4, conf: 0.85, ring: ring(h.lat, h.lon, 0.00005), houseId: h.id, source: 'demo'});
      if (i % 4 === 0) await S.save('buildings', {gridId: g.id, lat: h.lat + 0.0003, lon: h.lon + 0.00035, areaM2: 48, conf: 0.8, ring: ring(h.lat + 0.0003, h.lon + 0.00035, 0.00004), source: 'demo'});
      await S.save('visits', {gridId: g.id, kind: 'house', targetType: 'house', targetId: h.id, date: d(-(i % 10)), ento: {wet: h.containersWet, positive: h.containersPositive}});
      const fam = await S.save('families', {gridId: g.id, houseId: h.id, head: names[i % 8][0] + ' ' + i, phone: '', consent: 'Yes', rationCard: i % 3 ? 'Priority household (PHH)' : 'Antyodaya (AAY)', pmjay: i % 2 ? 'Yes' : 'No'});
      const add = (o) => S.save('people', Object.assign({gridId: g.id, houseId: h.id, familyId: fam.id, status: 'active'}, o, {hdssId: C.hdss({village: 'NU', ward: 4, house: i, person: o.personNo, sex: o.sex})}));
      await add({name: fam.head, sex: names[i % 8][1] === 'F' ? 'F' : 'M', relation: 'Head', personNo: 1, dob: d(-(30 + i) * 365), conditions: i % 4 === 0 ? ['Hypertension'] : i % 5 === 0 ? ['Diabetes'] : ['none']});
      const headF = names[i % 8][1] === 'F';
      if (headF) await add({name: 'Test Husband ' + i, sex: 'M', relation: 'Husband', personNo: 2, dob: d(-(28 + (i % 6)) * 365), conditions: ['none']});
      else await add({name: 'Test Spouse ' + i, sex: 'F', relation: 'Wife', personNo: 2, dob: d(-(24 + (i % 6)) * 365),
        lmp: i === 2 || i === 9 ? d(-(10 + i) * 7) : undefined, pregnant: i === 2 || i === 9 ? 'Yes' : 'No', delivered: i === 5 ? d(-4) : undefined, conditions: ['none']});
      if (i % 2 === 0) await add({name: 'Test Child ' + i, sex: i % 4 ? 'F' : 'M', relation: i % 4 ? 'Daughter' : 'Son', personNo: 3, dob: d(-(60 + i * 40)),
        vaccines: i === 6 ? {} : {BCG: d(-(60 + i * 40) + 1), OPV0: d(-(60 + i * 40) + 1)},
        growth: [{date: d(-20), weightKg: i === 8 ? 6.1 : 4 + i * 0.4, heightCm: 55 + i * 1.6, measured: 'lying', muacCm: i === 8 ? 11.2 : 13.5}]});
    }
    const P = [
      {type: 'breeding', name: 'Tyre heap behind shop', dlat: 0.0009, dlon: 0.001, fields: {site: 'Tyres', larvae: 'Aedes (dengue, chikungunya)', action: ['Reported to panchayat']}, inspected: d(-9)},
      {type: 'drain', name: 'Main road drain', dlat: -0.0011, dlon: 0, fields: {kind: 'Open, unlined (kutcha)', flow: 'Blocked'}, checks: ['Stagnant water', 'Garbage dumped in drain'], inspected: d(-20)},
      {type: 'water', name: 'Hand pump near temple', dlat: 0.0002, dlon: -0.0016, fields: {kind: 'Hand pump', chlorine: 'Nil / low', households: 30}, checks: ['Water pooling around (no platform)'], inspected: d(-5)},
      {type: 'eatery', name: 'Roadside tiffin centre', dlat: -0.0013, dlon: 0.0012, fields: {kind: 'Tea / snack stall', handlers: 2, fssai: 'Not available'}, checks: ['Uncovered food / flies'], inspected: d(-40)},
      {type: 'market', name: 'Weekly shandy', dlat: 0.0016, dlon: -0.0005, fields: {kind: 'Weekly haat / shandy', days: 'Thursday'}, checks: ['none'], inspected: d(-60)},
      {type: 'food', name: 'Ration shop', dlat: -0.0003, dlon: 0.0018, fields: {kind: 'PDS ration shop', availability: 'Regular', fortified: 'Available'}, checks: ['none'], inspected: d(-30)},
      {type: 'anganwadi', name: 'AWC Nuthakki-2', dlat: 0.0005, dlon: 0.0006, fields: {code: 'DEMO-02', children: 28}, checks: ['none'], inspected: d(-15)},
      {type: 'animal', name: 'Pig sty', dlat: -0.0018, dlon: -0.0014, fields: {kind: ['Pigs']}, checks: ['Less than 50 m from houses'], inspected: d(-45)},
      {type: 'waste', name: 'Open dump by canal', dlat: -0.002, dlon: 0.0005, fields: {kind: 'Open dump'}, checks: ['Not cleared for more than a week', 'Rats / stray animals'], inspected: d(-12)}
    ];
    for (const p of P) await S.save('places', {gridId: g.id, type: p.type, name: p.name, lat: base.lat + p.dlat, lon: base.lon + p.dlon, fields: p.fields, checks: p.checks || [], inspected: p.inspected, status: 'open'});
    const people = S.list('people', {gridId: g.id});
    const ev = [
      {h: 1, syndrome: 'diarrhoea', onset: d(-2)}, {h: 2, syndrome: 'diarrhoea', onset: d(-1)},
      {h: 10, syndrome: 'fever', onset: d(-3), lab: 'Dengue', referredTo: 'Demo PHC', outcome: 'Under treatment'},
      {h: 13, syndrome: 'dogbite', onset: d(-1)}, {h: 6, syndrome: 'snakebite', onset: d(0)}, {h: 11, syndrome: 'snakebite', onset: d(-5), outcome: 'Under treatment'}, {h: 4, syndrome: 'scorpion', onset: d(-200), outcome: 'Recovered'}, {h: 7, syndrome: 'cough2w', onset: d(-20), outcome: 'Under treatment'}
    ];
    for (const e of ev) {
      const h = houses[e.h - 1];
      const p = people.find((x) => x.houseId === h.id);
      await S.save('events', {gridId: g.id, houseId: h.id, personId: p.id, syndrome: e.syndrome, onset: e.onset, date: e.onset, lab: e.lab || '', referredTo: e.referredTo || '', outcome: e.outcome || ''});
    }
    // ---- assessments, measurements, more breeding sites (made-up) ----
    const A = root.CG.assess, L = A.library([]);
    const resp = async (formId, tType, target, values, ctx, date) => {
      const f = A.findForm(L, formId);
      const at = (date || on) + 'T11:00:00';
      const result = JSON.parse(JSON.stringify(f.score(values, Object.assign({when: at}, ctx || {}))));
      return S.save('responses', Object.assign({formId, formTitle: f.title, targetType: tType, targetId: target.id, gridId: g.id, date: date || on, at, values, result, personName: target.name || ''}, values.gps ? {lat: values.gps.lat, lon: values.gps.lon} : {}));
    };
    const E = A.ENV_ITEMS;
    for (const [i, items] of [[1, [E[0].text, E[3].text, E[6].text]], [2, [E[1].text, E[2].text]], [3, ['none']], [5, [E[0].text, E[10].text, E[11].text]], [8, [E[8].text]], [10, [E[0].text]]]) {
      await resp('house_env', 'house', houses[i - 1], {items}, {}, d(-20 + i));
    }
    for (const [i, v] of [[1, {hwToilet: 'Never', hwFood: 'Sometimes', treat: 'No', store: 'No', dryDay: 'No', smokeIn: 'Yes', salt: 'Yes'}], [2, {hwToilet: 'Always', hwFood: 'Always', treat: 'Yes', store: 'Yes', dryDay: 'Yes', smokeIn: 'No'}], [5, {hwToilet: 'Sometimes', treat: 'No', dryDay: 'No', net: 'No', chew: 'Yes'}]]) {
      await resp('house_behav', 'house', houses[i - 1], v, {}, d(-18 + i));
    }
    for (const [i, v] of [[1, {groups: ['Cereals (rice, wheat, ragi, jowar)', 'Vegetables', 'Pulses, legumes, nuts', 'Oils and fats', 'Sugar, jaggery, honey', 'Miscellaneous (tea, coffee, condiments)'], members: 5, oilLitres: 6, saltKg: 1.5, sugarKg: 3, oilTypes: ['Palm / palmolein'], reuse: 'Always', fry: 'Weekly', pickle: 'Yes'}],
      [4, {groups: ['Cereals (rice, wheat, ragi, jowar)', 'Vegetables', 'Fruits', 'Eggs', 'Pulses, legumes, nuts', 'Milk and milk products', 'Oils and fats'], members: 4, oilLitres: 3, saltKg: 0.6, sugarKg: 1, oilTypes: ['Groundnut', 'Rice bran'], reuse: 'Never', fry: 'Rarely', pickle: 'No'}]]) {
      await resp('household_diet', 'house', houses[i - 1], v, {}, d(-10));
    }
    const adults = people.filter((p) => C.ageDays(p.dob) > 30 * 365.25);
    const M = A.MDDW;
    for (const [k, p] of adults.slice(0, 6).entries()) {
      const ctx = {ageDays: C.ageDays(p.dob), age: C.ageDays(p.dob) / 365.25, sex: p.sex};
      await resp('diet24', 'person', p, {usual: 'Yes', groups: M.slice(0, 2 + k), meals: 3, junk: k % 2 ? ['Packaged chips / biscuits / instant noodles'] : ['none']}, ctx, d(-k * 3));
      if (k < 3) await resp('personal', 'person', p, p.sex === 'M' ? {smoke: 'Bidi', perDay: 15, years: 20, firstUse: '6-30 minutes', chew: 'Never', a1: '2-3 times a week', a2: '3 or 4', a3: 'Monthly', drugs: ['none'], phq1: 'Not at all', phq2: 'Several days', sleep: 7} : {smoke: 'Never', chew: 'Khaini / zarda', firstUse: '31-60 minutes', a1: 'Never', drugs: ['none'], phq1: 'More than half the days', phq2: 'More than half the days', sleep: 5}, ctx, d(-k * 2));
      if (k < 4) await resp('cbac', 'person', p, {tobacco: k % 2 ? 'Daily' : 'Never', alcohol: 'No', waist: p.sex === 'F' ? 84 + k * 4 : 96, activity: k % 2 ? 'No' : 'Yes', family: k < 2 ? 'Yes' : 'No'}, ctx, d(-k * 5));
      if (k < 3) await S.save('responses', {formId: 'screening', formTitle: 'Screening: Blood pressure', targetType: 'person', targetId: p.id, gridId: g.id, date: d(-k * 7), values: {test: 'bp', result: k === 0 ? 'Abnormal: referred' : 'Normal', value: k === 0 ? '156/98' : '124/80'}, result: {band: k === 0 ? 'high' : 'low', label: 'Blood pressure', items: [], actions: []}, personName: p.name});
    }
    const pts = [['P1 grid centre', 0, 0, 'Residential', 58, 48, 29, 62], ['P2 main road', -0.0011, 0.0003, 'Commercial', 71, 96, 31, 60], ['P3 school / AWC gate', 0.0005, 0.0006, 'Silence zone (school / hospital within 100 m)', 61, 62, 30, 58], ['P4 dump by canal', -0.002, 0.0005, 'Residential', 52, 135, 33, 70]];
    for (const [point, dla, dlo, zone, noise, pm25, temp, rh] of pts) {
      await resp('env_measure', 'grid', g, {point, gps: {lat: base.lat + dla, lon: base.lon + dlo, acc: 5}, zone, noise, pm25, pm10: Math.round(pm25 * 1.7), temp, rh, device: 'Demo meter', note: ''}, {}, d(-2));
    }
    const B = [
      {name: 'Overhead tank, house 6', dlat: 0.0001, dlon: 0.0004, fields: {site: 'Overhead tank', larvae: 'Aedes (dengue, chikungunya)', wet: 1, positive: 1, stage: 'Pupae seen (adults within 1-2 days)', permanence: 'Permanent', action: ['Owner educated']}, inspected: d(-2)},
      {name: 'Pool near canal', dlat: -0.0024, dlon: 0.0009, fields: {site: 'Stagnant pool / pit', larvae: 'Anopheles (malaria)', wet: 1, positive: 1, stage: 'Larvae only', permanence: 'Temporary (after rain / use)', action: []}, inspected: d(-4)},
      {name: 'Blocked drain, east lane', dlat: -0.0009, dlon: 0.0016, fields: {site: 'Drain', larvae: 'Culex (filaria, JE)', wet: 3, positive: 2, stage: 'Larvae only', permanence: 'Permanent', action: ['Reported to panchayat']}, inspected: d(-6)},
      {name: 'Coconut shells, house 12', dlat: 0.0008, dlon: -0.0006, fields: {site: 'Coconut shells / scrap', larvae: 'No larvae', wet: 6, positive: 0, stage: 'None', permanence: 'Temporary (after rain / use)', action: ['Emptied / source removed']}, inspected: d(-3)}
    ];
    for (const p of B) {
      const r = await S.save('places', {gridId: g.id, type: 'breeding', name: p.name, lat: base.lat + p.dlat, lon: base.lon + p.dlon, fields: p.fields, checks: [], inspected: p.inspected, status: 'open'});
      await S.save('visits', {gridId: g.id, kind: 'place', targetType: 'place', targetId: r.id, date: p.inspected, fields: p.fields});
    }
    const sch = await S.save('places', {gridId: g.id, type: 'school', name: 'MPP School Nuthakki (demo)', lat: base.lat + 0.0012, lon: base.lon + 0.0011, fields: {}, checks: ['none'], inspected: d(-50), status: 'open'});
    await resp('school_screen', 'place', sch, {date: d(-400), enrolled: 120, screened: 96, defects: 1, diseases: 9, deficiencies: 14, delays: 2, referred: 6}, {}, d(-400));
    // workplace, workers, school and Anganwadi links (one person, many settings)
    const LK = root.CG.links, W = root.CG.work;
    const wp = await S.save('places', {gridId: g.id, type: 'workplace', name: 'Stone crusher unit (demo)', lat: base.lat - 0.0015, lon: base.lon + 0.0018, fields: {kind: 'Stone crusher', workers: 34}, checks: ['Dust / chemical exposure', 'No protective equipment'], inspected: d(-12), status: 'open'});
    const ex = (ids) => ids.map((i) => W.EXPOSURES.find((e) => e.id === i).label);
    await resp('workplace_osh', 'place', wp, {sector: 'Stone quarry / crusher', workers: 34, women: 6, contract: 20, children: 'No', hazardous: 'Yes', exposures: ex(['silica', 'noise', 'heat']), have: [W.PROVISIONS[0].text, W.PROVISIONS[3].text], ppeUsed: 'Some', injuries: 3}, {}, d(-12));
    await resp('ind_hygiene', 'place', wp, {process: 'crushing, screening, loading', dustVisible: 'Heavy', noiseDb: 94, temp: 34, rh: 45, controls: ['Masks / respirators'], problems: [W.IH_PROBLEMS[0], W.IH_PROBLEMS[7], W.IH_PROBLEMS[10]]}, {}, d(-12));
    const men = S.list('people', {gridId: g.id}).filter((p) => p.sex === 'M' && C.ageDays(p.dob) > 20 * 365.25 && C.ageDays(p.dob) < 60 * 365.25).slice(0, 3);
    for (const [k, p] of men.entries()) {
      await S.save('links', LK.makeLink(p, wp, k === 2 ? 'Contract / migrant worker' : 'Worker', {idNo: 'DEMO-W' + (k + 1)}));
      await resp('work_exposure', 'person', p, {purpose: k === 2 ? 'Pre-placement (before starting a job)' : 'Periodic (exposed worker)', job: 'Crusher operator', sector: 'Stone quarry / crusher', workplaceName: wp.name, years: k === 2 ? 0 : 6 + k * 4, hours: 9, exposures: ex(['silica', 'noise']), ppe: ['Dust mask (cloth / surgical)'], cough: k === 1 ? 'Yes' : 'No', breath: k === 1 ? 'Yes' : 'No', wheeze: 'No', hearing: k === 0 ? 'Yes' : 'No', lastExam: 'Never', esi: 'No'}, {age: 35}, d(-12));
    }
    const awc = S.list('places', {gridId: g.id}).find((p) => p.type === 'anganwadi');
    if (awc) {
      const P = root.CG.programs;
      await resp('anganwadi', 'place', awc, {enrolled: 28, present: 15, infra: P.AWC_INFRA.slice(0, 3), equip: P.AWC_EQUIP.slice(0, 4), services: P.AWC_SERVICES.slice(0, 4), problems: [P.AWC_PRACTICE_PROBLEMS[0], P.AWC_PRACTICE_PROBLEMS[5]], sam: 1}, {}, d(-30));
      await resp('session_site', 'place', awc, {date: d(-9), vaccinator: 'Test ANM', due: 14, came: 10, good: P.SESSION_GOOD.filter((x, i) => i !== 9 && i !== 13)}, {}, d(-9));
      for (const c of S.list('people', {gridId: g.id}).filter((p) => p.dob && C.ageDays(p.dob) < 6 * 365.25).slice(0, 4)) await S.save('links', LK.makeLink(c, awc, 'Child enrolled (0-6)'));
    }
    const h4 = houses[3], f4 = S.list('families', {houseId: h4.id})[0];
    const kid = await S.save('people', {name: 'Test Lakshmi 4', relation: 'Daughter', sex: 'F', dob: d(-Math.round(10.3 * 365.25)), personNo: 9, gridId: g.id, houseId: h4.id, familyId: f4 && f4.id, status: 'active', vaccines: {BCG: d(-3760), MR1: d(-3480)}});
    if (kid) {
      await S.save('links', LK.makeLink(kid, sch, 'Student', {idNo: 'Class 5 A, roll 12'}));
      // the same child entered again at school, house not known: the app suggests a merge
      const dup = await S.save('people', {name: 'Laxmi Test', sex: kid.sex, dob: C.addDays(kid.dob, 40), dobApprox: true, gridId: g.id, houseId: null, familyId: null, status: 'active', unlocated: true, metAt: sch.name});
      await S.save('links', LK.makeLink(dup, sch, 'Student', {idNo: 'Class 5 A, roll 12'}));
    }
    // medicines and supplies: PHC store → sub-centre → volunteer kit (made-up stock)
    const SKm = root.CG.stock, STYm = root.CG.sitetypes;
    const facs = S.list('facilities');
    const phcS = await S.save('stores', {name: 'Demo PHC store', level: 'phc', facilityId: (facs.find((f) => /PHC/.test(f.name)) || {}).id || ''});
    const scS = await S.save('stores', {name: 'Demo sub-centre store', level: 'sc', parentId: phcS.id, facilityId: (facs.find((f) => /Sub-centre/.test(f.name)) || {}).id || ''});
    const kitS = await S.save('stores', {name: 'Test Volunteer kit (NU-G01)', level: 'kit', parentId: scS.id, gridId: g.id, staffId: me.id});
    const rc = (st, item, qty, batch, expiry, date) => S.save('stockmoves', {storeId: st.id, itemId: item, qty, batch, expiry, type: 'receipt', supplier: 'Demo district store', date});
    for (const [item, qty, exp] of [['paracetamol', 2000, d(400)], ['ors', 600, d(500)], ['zinc', 1400, d(300)], ['ifa_adult', 3000, d(60)], ['ifa_adult', 3000, d(520)], ['albendazole', 400, d(200)], ['calcium', 1200, d(300)], ['rdt_malaria', 50, d(250)], ['temephos', 40, d(365)], ['chlorine_tab', 900, d(700)], ['glucose_strip', 100, d(150)], ['lancet', 300, d(900)], ['h2s_vial', 10, d(120)], ['n95', 40, d(900)]]) await rc(phcS, item, qty, 'DEMO-' + item.slice(0, 3).toUpperCase(), exp, d(-75));
    let mvAll = S.list('stockmoves');
    const send = async (from, to, item, qty, date, received) => { const t = SKm.transfer(mvAll, from, to, item, qty, date); for (const m of t.moves) await S.save('stockmoves', Object.assign(m, received && m.type === 'transfer_in' ? {pending: false, receivedOn: date} : {})); mvAll = S.list('stockmoves'); };
    for (const [item, qty] of [['paracetamol', 300], ['ors', 120], ['zinc', 280], ['ifa_adult', 600], ['albendazole', 80], ['calcium', 200], ['temephos', 10], ['chlorine_tab', 150]]) await send(phcS, scS, item, qty, d(-60), true);
    for (const [item, qty] of [['paracetamol', 60], ['ors', 20], ['zinc', 28], ['ifa_adult', 120], ['albendazole', 20], ['temephos', 4], ['chlorine_tab', 60]]) await send(scS, kitS, item, qty, d(-40), true);
    await send(scS, kitS, 'ors', 20, d(-2), false); // still arriving
    const give = async (item, qty, target, date, reason) => { const c = SKm.consume(mvAll, kitS, item, qty, target, date, {gridId: g.id, reason, setting: 'Home visit'}); for (const m of c.moves) await S.save('stockmoves', m); mvAll = S.list('stockmoves'); };
    const ppl = S.list('people', {gridId: g.id});
    for (const p of ppl.filter((x) => x.lmp && !x.delivered).slice(0, 3)) await give('ifa_adult', 30, {type: 'person', id: p.id}, d(-10), 'Pregnancy (Anemia Mukt Bharat)');
    for (const p of ppl.filter((x) => x.dob && C.ageDays(x.dob) > 365.25 && C.ageDays(x.dob) < 19 * 365.25).slice(0, 2)) await give('albendazole', 1, {type: 'person', id: p.id}, d(-20), 'Deworming');
    const dCase = S.list('events', {gridId: g.id}).find((e) => /diarr/.test(e.syndrome || ''));
    if (dCase) { await give('ors', 4, {type: 'person', id: dCase.personId}, dCase.onset, 'Diarrhoea'); }
    const posSite = S.list('places', {gridId: g.id}).find((p) => p.type === 'breeding' && p.fields && p.fields.larvae && p.fields.larvae !== 'No larvae');
    if (posSite) await give('temephos', 2, {type: 'place', id: posSite.id}, d(-3), 'Larvicide in water drums');
    for (const k of [0, 1]) for (const p of ppl.filter((x) => x.lmp && !x.delivered).slice(0, 2)) await give('paracetamol', 3 + k, {type: 'person', id: p.id}, d(-30 + k * 15), 'Fever');
    // a worker's fitness exam by the MO (pre-placement), so the workplace register has something
    if (men && men[2]) await resp('work_fitness', 'person', men[2], {examType: 'Pre-placement', examiner: 'Test MO (demo)', spiroResult: 'Normal', audioResult: 'Normal', cxrResult: 'Normal (category 0)', fitness: 'Fit', notifiable: 'None', nextDue: d(365)}, {age: 30}, d(-11));
    if (men && men[1]) await resp('work_fitness', 'person', men[1], {examType: 'Periodic', examiner: 'Test MO (demo)', spiroResult: 'Obstructive (FEV1/FVC below normal)', audioResult: 'Notch at 4 kHz (early noise damage)', cxrResult: 'Small opacities 1/0 or more', fitness: 'Fit with restrictions', restrictions: 'no work in silica dust', notifiable: 'Silicosis', reported: 'No', nextDue: d(180)}, {age: 31}, d(-5));
    // open-ended site types: garbage bins and a ration shop
    const binDef = await S.save('placetypes', Object.assign({}, STYm.PRESETS.find((p) => p.key === 'garbage_bin'), {status: 'active'}));
    const shopDef = await S.save('placetypes', Object.assign({}, STYm.PRESETS.find((p) => p.key === 'ration_shop'), {status: 'active'}));
    STYm.register(S.list('placetypes'));
    const binT = root.CG.questions.PLACE_TYPES[STYm.typeKey(binDef)], key = (re) => binT.fields.find((f) => re.test(f.label)).key;
    for (const [i, dl, dn, cond, kgs] of [[1, 0.0003, -0.0004, 'Good', [35, 42]], [2, -0.0009, 0.0007, 'Overflowing', [60, 75]], [3, 0.0011, 0.0012, 'Broken / no lid', [20]]]) {
      const fields = {[key(/Bin type/)]: i === 3 ? 'Open dump' : 'Community bin', [key(/Capacity/)]: 240, [key(/frequency/)]: i === 2 ? 'Irregular' : 'Every 2-3 days', [key(/kg/)]: kgs[kgs.length - 1], [key(/Collected by/)]: 'Panchayat / municipality', [key(/Condition/)]: cond};
      const pl = await S.save('places', {gridId: g.id, type: STYm.typeKey(binDef), name: 'Bin ' + i + ' (demo)', lat: base.lat + dl, lon: base.lon + dn, fields, checks: i === 2 ? ['Animals feeding on waste'] : ['none'], inspected: d(-2), status: 'open'});
      for (const [j, kg] of kgs.entries()) await S.save('visits', {gridId: g.id, kind: 'place', targetType: 'place', targetId: pl.id, date: d(-2 - (kgs.length - 1 - j) * 7), fields: Object.assign({}, fields, {[key(/kg/)]: kg})});
    }
    const shopT = root.CG.questions.PLACE_TYPES[STYm.typeKey(shopDef)], sk = (re) => shopT.fields.find((f) => re.test(f.label)).key;
    await S.save('places', {gridId: g.id, type: STYm.typeKey(shopDef), name: 'Fair price shop (demo)', lat: base.lat + 0.002, lon: base.lon - 0.001, fields: {[sk(/Open on/)]: 'Yes', [sk(/Days open/)]: 4, [sk(/Items/)]: ['Rice', 'Fortified rice', 'Sugar'], [sk(/Stock-out/)]: 'Yes', [sk(/Card holders/)]: 410}, checks: ['none'], inspected: d(-6), status: 'open'});
    // ---- animals (One Health), food shops, family food records (made-up) ----
    const FDm = root.CG.food;
    const H = (n) => houses[n - 1];
    const hold = [
      [1, {species: 'cattle', count: 2, kept: 'Separate shed in the compound', distanceM: 15, vaccines: {fmd: d(-100), hsbq: d(-200)}, sick: 0, deaths: 0, signs: [], rawMilk: 'Yes', dung: 'Dung cakes for cooking fuel', vet: 'Not needed'}],
      [2, {species: 'dog', count: 1, kept: 'Attached to the house (shared wall / verandah)', vaccines: {arv: d(-400)}, sick: 0, deaths: 0, signs: [], vet: 'Not needed'}],
      [3, {species: 'poultry', count: 12, kept: 'Attached to the house (shared wall / verandah)', vaccines: {}, sick: 2, deaths: 4, signs: ['Twisted neck / cannot stand (birds)'], slaughter: 'Yes', vet: 'No'}],
      [4, {species: 'goat', count: 5, kept: 'Free-roaming / grazing in the open', vaccines: {ppr: d(-500)}, sick: 0, deaths: 0, signs: [], rawMilk: 'No', slaughter: 'No', vet: 'Not needed'}],
      [6, {species: 'pig', count: 4, kept: 'Shed away from the house', distanceM: 30, vaccines: {}, sick: 0, deaths: 0, signs: [], slaughter: 'No', vet: 'Not needed'}],
      [9, {species: 'dog', count: 1, kept: 'Attached to the house (shared wall / verandah)', vaccines: {arv: d(-100)}, sick: 0, deaths: 0, signs: [], vet: 'Not needed'}],
      [9, {species: 'cat', count: 1, kept: 'Inside the living house', vaccines: {}, sick: 0, deaths: 0, signs: [], vet: 'Not needed'}],
      [11, {species: 'poultry', count: 6, kept: 'Separate shed in the compound', distanceM: 10, vaccines: {rd: d(-60)}, sick: 0, deaths: 1, signs: [], slaughter: 'Yes', vet: 'Not needed'}]
    ];
    for (const [n, x] of hold) await S.save('animals', Object.assign({gridId: g.id, houseId: H(n).id, updated: d(-3)}, x));
    const spot = (name, dl, dn, fields, checks) => S.save('places', {gridId: g.id, type: 'roaming', name, lat: base.lat + dl, lon: base.lon + dn, fields, checks: checks || ['none'], inspected: d(-4), status: 'open'});
    await spot('Dogs at the canal dump', -0.0019, 0.0006, {species: 'Street dogs', count: 9, dead: 0, behaviour: ['Pups / young'], notched: 2, vaccinated: 3, food: ['Garbage', 'Meat / fish shop waste'], bites: 1}, ['Garbage / meat waste feeding animals']);
    await spot('Dogs at the bus stop', 0.0012, -0.0012, {species: 'Street dogs', count: 6, dead: 0, behaviour: ['Aggressive / chasing / biting'], notched: 1, vaccinated: 1, food: ['People feed them'], bites: 1}, ['Near a school or Anganwadi']);
    await spot('Rats at the canal dump', -0.0021, 0.0004, {species: 'Rats / bandicoots', count: 8, dead: 0, behaviour: ['Normal'], food: ['Garbage']});
    const bitten = people.find((x) => x.houseId === H(13).id);
    await resp('animal_bite', 'person', bitten, {date: d(-1), animal: 'Dog', owner: 'Stray / street', category: 'III: bite or scratch through the skin, lick on broken skin or mouth / eyes, any bat contact', washed: 'Briefly', prior: 'No', route: 'Intradermal (4 visits: days 0, 3, 7, 28)', doses: 1, rig: 'Not given', animalOutcome: 'Not known / ran away'}, {}, d(-1));
    const snakebit = people.find((x) => x.houseId === H(11).id);
    await resp('snakebite', 'person', snakebit, {date: d(-5), time: 'Evening (dusk)', place: 'Farm / field', reached: 'Yes, treated and sent home', hours: 3, before: ['Tied tightly (tourniquet)'], signs: ['none'], asv: 'Yes', observed: 48, late: 'No', wound: 'Healing', disability: ['none'], outcome: 'Still under treatment'}, {}, d(-2));
    const BR = root.CG.bites.HOUSE_RISKS;
    await resp('bite_risk', 'house', H(6), {items: [BR[0][0], BR[1][0], BR[3][0], BR[6][0], BR[10][0]]}, {}, d(-3));
    await resp('bite_risk', 'house', H(8), {items: ['none']}, {}, d(-3));
    await S.save('places', {gridId: g.id, type: 'wildlife', name: 'Woodpile by the field path', lat: base.lat + 0.0014, lon: base.lon + 0.0013, fields: {animal: 'Snake', seen: 3, hurt: 1}, checks: ['On a path used at night', 'Woodpile, rubble or tall grass'], inspected: d(-4), status: 'open'});
    const shop = (type, name, dl, dn, fields, checks) => S.save('places', {gridId: g.id, type, name, lat: base.lat + dl, lon: base.lon + dn, fields, checks, inspected: d(-6), status: 'open'});
    const meat = await shop('meat_shop', 'Chicken centre (demo)', -0.0008, 0.0014, {kinds: ['Broiler chicken', 'Eggs', 'Fish'], liveBirds: 'Yes', birdDeaths: 1, slaughter: 'At the shop', fssai: 'Seen', chickenPrice: 240, eggPrice: 7, upiId: 'demo.chicken@example'}, ['Waste thrown in the open (dogs, crows, rats)']);
    const kirana = await shop('grocery', 'Kirana store (demo)', 0.0004, 0.0011, {staples: ['Rice', 'Atta', 'Dals', 'Oil', 'Iodised salt', 'Milk', 'Eggs'], fortified: ['Rice', 'Oil'], fssai: 'Seen', ricePrice: 52, dalPrice: 160, oilPrice: 150, upiId: 'demo.kirana@example'}, ['none']);
    await shop('veg_shop', 'Vegetable cart (demo)', 0.0, -0.0009, {kinds: ['Green leafy vegetables', 'Other vegetables', 'Potato / onion', 'Fruits'], days: 6, fssai: 'Not asked', onionPrice: 35, tomatoPrice: 30, greensPrice: 10}, ['Fruit ripened with carbide (packets seen)']);
    const famOf = (n) => S.list('families', {houseId: H(n).id})[0];
    const buy = (n, date, items, extra) => S.save('purchases', Object.assign({familyId: famOf(n).id, houseId: H(n).id, gridId: g.id, date, source: 'Bought', items, total: FDm.total(items), pay: 'Cash', placeId: kirana.id, shopName: kirana.name, by: 'team'}, extra || {}));
    // family 1: steady shopping, ration, stock checks, meal log
    await S.save('pantry', {familyId: famOf(1).id, gridId: g.id, date: d(-28), left: {rice: 1, oil: 0.3}, discarded: {}, reason: '', by: 'team'});
    await buy(1, d(-28), [{food: 'rice_f', qty: 10, price: 0}], {source: 'PDS ration', pay: 'Free / ration', placeId: null, shopName: 'Ration shop'});
    for (const w of [-28, -21, -14]) await buy(1, d(w), [{food: 'rice', qty: 2, price: 104}, {food: 'toor', qty: 0.5, price: 80}, {food: 'oil', qty: 0.5, price: 75}, {food: 'milk', qty: 3.5, price: 196}, {food: 'gleafy', qty: 0.5, price: 20}, {food: 'veg', qty: 2, price: 80}, {food: 'egg', qty: 6, price: 42}, {food: 'sugar', qty: 0.4, price: 18}], w === -14 ? {pay: 'UPI'} : {});
    await S.save('pantry', {familyId: famOf(1).id, gridId: g.id, date: d(-7), left: {rice_f: 2, rice: 0.5, oil: 0.2}, discarded: {veg: 0.3, milk: 0.5}, reason: 'Spoiled / insects', by: 'team'});
    await buy(1, d(-7), [{food: 'rice', qty: 2, price: 104}, {food: 'dal', qty: 0.5, price: 70}, {food: 'chicken', qty: 0.5, price: 120}], {placeId: meat.id, shopName: meat.name, pay: 'UPI'});
    const G12 = root.CG.assess.HDDS12;
    for (const k of [1, 2, 3, 4, 5]) await S.save('meals', {familyId: famOf(1).id, gridId: g.id, date: d(-k), meal: 'Lunch', dishes: 'Rice, dal, greens, curd', groups: [G12[0], G12[2], G12[7], G12[8], G12[9]], photo: null, ai: null, by: 'family'});
    // family 2 (pregnant woman, child): little food bought, mostly rice, oil, sugar and snacks
    await S.save('pantry', {familyId: famOf(2).id, gridId: g.id, date: d(-28), left: {rice: 0.5}, discarded: {}, reason: '', by: 'team'});
    for (const w of [-28, -21, -14]) await buy(2, d(w), [{food: 'rice', qty: 2, price: 104}, {food: 'oil', qty: 0.5, price: 75}, {food: 'sugar', qty: 1, price: 45}, {food: 'snacks', qty: 0.5, price: 100}, {food: 'softdrink', qty: 1, price: 40}, {food: 'tomato', qty: 0.5, price: 15}]);
    await S.save('pantry', {familyId: famOf(2).id, gridId: g.id, date: d(-7), left: {rice: 0.5, sugar: 0.5}, discarded: {}, reason: '', by: 'team'});
    for (const k of [1, 3, 5]) await S.save('meals', {familyId: famOf(2).id, gridId: g.id, date: d(-k), meal: 'Dinner', dishes: 'Rice, tomato rasam', groups: [G12[0], G12[2]], photo: null, ai: null, by: 'family'});
    // family 3: one sale recorded at the shop counter (shop phone: card code only)
    await S.save('purchases', {familyId: famOf(3).id, date: d(-2), source: 'Bought', items: [{food: 'chicken', qty: 1, price: 240}, {food: 'egg', qty: 12, price: 84}], total: 324, pay: 'UPI', placeId: meat.id, shopName: meat.name, by: 'shop'});
    // a woman screened at a health camp, house not known: the house 6 page lists her (husband's name matches)
    const camp = await S.save('places', {gridId: g.id, type: 'camp', name: 'NCD camp at the temple (demo)', lat: base.lat + 0.0002, lon: base.lon - 0.0015, fields: {kind: 'NCD screening camp', date: d(-3), organiser: 'Demo PHC'}, checks: ['none'], inspected: d(-3), status: 'open'});
    const venk = await S.save('people', {name: 'Test Venkamma', sex: 'F', dob: d(-50 * 365), dobApprox: true, gridId: g.id, houseId: null, familyId: null, status: 'active', unlocated: true, metAt: camp.name, metAtId: camp.id, metOn: d(-3), parentName: 'Test Raju 6', area: 'Nuthakki'});
    await S.save('links', root.CG.links.makeLink(venk, camp, 'Attendee', {idNo: 'T-114'}));
    // community side: shops on CareGrid (details, price list, grade), a family's report, request and order, a shop asking to join
    const CMx = root.CG.community;
    for (const [pl, extra] of [[meat, {hours: '6 am - 1 pm', delivers: false}], [kirana, {hours: '7 am - 9 pm', delivers: true, radiusM: 800}]]) {
      await S.save('shopinfo', Object.assign({id: 'si_' + pl.id, shopId: pl.id, kind: pl.type, name: pl.name, phone: '90000 00000', upi: pl.fields.upiId, lat: pl.lat, lon: pl.lon, landmark: 'Main road', active: true}, extra));
      await S.save('shopgrade', Object.assign({id: 'sg_' + pl.id, shopId: pl.id, inspected: pl.inspected}, CMx.shopGrade(pl)));
    }
    const item = (id, price) => { const f = root.CG.food.food(id); return {key: id, food: id, name: f.name, unit: f.unit, price, inStock: true}; };
    await S.save('catalog', {id: 'cat_' + kirana.id, shopId: kirana.id, items: [item('rice', 52), item('atta', 45), item('toor', 160), item('oil', 150), item('milk', 56), item('egg', 7), Object.assign(item('sugar', 46), {inStock: false}), {key: 'c_soap', food: null, name: 'Bathing soap', unit: 'piece', price: 35, inStock: true}], updatedOn: d(-2)});
    await S.save('catalog', {id: 'cat_' + meat.id, shopId: meat.id, items: [item('chicken', 240), item('egg', 7), item('fish', 200)], updatedOn: d(-1)});
    const f5 = famOf(5), f7 = famOf(7);
    await S.save('reports', {familyId: f5.id, kind: 'breeding', placeType: 'breeding', agency: 'municipal', name: '', landmark: 'Behind the community hall', fields: {}, checks: [], note: 'Old tyres full of water, many mosquitoes in the evening', status: 'new', reportedOn: d(-1), date: d(-1), lat: base.lat + 0.0011, lon: base.lon + 0.0004});
    await S.save('reports', {familyId: f7.id, kind: 'garbage', placeType: 'waste', agency: 'municipal', landmark: 'Near the bus stop', checks: [], note: 'Not lifted for a week', status: 'accepted', acceptedOn: d(-4), reportedOn: d(-5), date: d(-5), lat: base.lat + 0.0012, lon: base.lon - 0.0011});
    await S.save('reports', {familyId: f5.id, kind: 'family_change', agency: 'health', change: 'Baby born', who: 'Baby of Test Spouse 5', when: d(-3), note: 'Born at the PHC', status: 'new', reportedOn: d(-2), date: d(-2)});
    await S.save('requests', {familyId: f7.id, kind: 'bp_sugar', forWhom: 'Grandfather, 68', urgency: 'This week', phone: '90000 00001', when: 'after 5 pm', note: 'He feels dizzy in the mornings', status: 'new', date: d(0)});
    await S.save('requests', {familyId: f5.id, kind: 'home_visit', forWhom: 'Mother, after delivery', urgency: 'Today', phone: '90000 00002', status: 'new', date: d(0)});
    await S.save('joins', {mode: 'shop', name: 'Test Owner', phone: '90000 00003', status: 'pending', requestedOn: d(0), shop: {name: 'Milk and eggs stall (demo)', kind: 'grocery', owner: 'Test Owner', landmark: 'Temple street', lat: base.lat - 0.0004, lon: base.lon + 0.0016, upi: 'demo.milk@example', delivers: true, hours: '5 am - 9 am'}});
    // more kinds of food seller, and what families recorded themselves when the seller did not
    const tiffin = await shop('street_food', 'Tiffin and tea stall at the bus stop (demo)', 0.0013, -0.0010, {kind: ['Tiffin (idli / dosa / puri)', 'Tea / coffee', 'Fried snacks'], fixed: 'Fixed place', water: 'Can from home', teaPrice: 12, fssai: 'Not available'}, ['Cooking oil reused many times (dark, thick, foamy)', 'Plates and utensils washed in dirty or standing water']);
    await shop('restaurant', 'Mess on the main road (demo)', 0.0006, 0.0018, {food: 'Both', meals: ['Lunch meals', 'Dinner', 'Parcel / home delivery'], mealPrice: 90, fssai: 'Seen', rating: 'No'}, ['none']);
    await shop('dairy', 'Milk booth (demo)', -0.0002, 0.0009, {milk: ['Packet milk', 'Loose milk'], milkPrice: 56, fssai: 'Seen'}, ['Loose milk kept in open cans']);
    await S.save('purchases', {familyId: f7.id, date: d(-2), source: 'Bought', items: [{food: 'd_tiffin', qty: 3, price: 90}, {food: 'd_tea', qty: 3, price: 36}], total: 126, pay: 'Cash', placeId: tiffin.id, shopName: tiffin.name, sellerKind: 'street_food', by: 'family'});
    await S.save('purchases', {familyId: f7.id, date: d(-1), source: 'Bought', items: [], total: 410, pay: 'UPI', sellerKind: 'grocery', shopName: 'Supermarket in town', photoKind: 'bill', photo: null, by: 'family',
      ai: {photo: 'bill', items: [{food: 'atta', qty: 5, price: 230}, {food: 'oil', qty: 1, price: 150}, {food: 'snacks', qty: 0.2, price: 30}], total: 410, confidence: 0.7, note: '', model: 'demo', at: d(-1)}});
    // reminders, points, gifts, and the doctor / ANM link
    const elder = S.list('people', {familyId: f7.id}).find((p) => C.ageDays(p.dob) > 40 * 365.25) || S.list('people', {familyId: f7.id})[0];
    const phc = S.list('facilities').find((f) => f.level === 'phc') || S.list('facilities')[0];
    await S.save('reminders', {familyId: f7.id, kind: 'medicine', who: elder.name, title: 'BP tablet (amlodipine)', times: ['08:00', '20:30'], repeat: 'daily', start: d(-10), food: 'after', note: '', byName: me.name, log: {[d(-1)]: ['08:00', '20:30'], [d(-2)]: ['08:00']}});
    await S.save('reminders', {familyId: f7.id, kind: 'appointment', who: elder.name, title: 'BP review at ' + phc.name, times: ['10:00'], repeat: 'once', date: d(5), note: 'Bring the BP card', log: {}});
    await S.save('reports', {familyId: f5.id, kind: 'nb_bite', placeType: null, agency: 'health', who: 'Boy near the temple, house with blue gate', when: d(0), event: {animal: 'Street dog', bleeding: 'Yes'}, urgent: true, note: 'Bitten on the leg this morning', landmark: 'Temple street', status: 'new', reportedOn: d(0), date: d(0)});
    await S.save('reports', {familyId: f7.id, kind: 'nb_birth', placeType: null, agency: 'health', who: 'Neighbour daughter-in-law (demo)', when: d(-3), event: {where: 'Home', babySex: 'Girl'}, landmark: 'Next house', status: 'accepted', acceptedOn: d(-2), acceptedBy: me.id, reportedOn: d(-3), date: d(-3)});
    await S.save('rewards', {familyId: f7.id, level: 2, gift: 'Certificate + soap and hand-wash kit', points: 120, status: 'asked', askedOn: d(0), name: 'Test family 7'});
    await S.save('consults', {personId: elder.id, familyId: f7.id, houseId: elder.houseId, gridId: g.id, facilityId: phc.id, facilityName: phc.name, to: 'Medical Officer', urgency: 'This week',
      question: 'BP 168/102 and 172/100 on two visits, on amlodipine 5 mg once daily. Increase the dose or send to the PHC?', findings: 'No chest pain or breathlessness. Ankles not swollen.', consent: true, direction: 'field-to-facility',
      status: 'advised', fromStaff: me.id, fromName: me.name, sentOn: d(-3), patient: {name: elder.name, sexAge: (elder.sex || '') + ', ' + Math.floor(C.ageDays(elder.dob) / 365.25), hdssId: elder.hdssId || '', village: g.village || '', conditions: ['Hypertension'], medicines: ['Amlodipine 5 mg']},
      advice: 'Increase amlodipine to 10 mg once daily. Less salt; walk 30 minutes a day. Come to the PHC if BP stays above 160/100.', action: 'advice', rx: 'Amlodipine 10 mg once daily, 1 month', doctor: 'Dr Test MO', regNo: 'TEST-000', seenBy: 'Dr Test MO (Medical Officer)', seenOn: d(-2), repliedAt: new Date(Date.now() - 864e5).toISOString(),
      followUp: {date: d(1), what: 'Check BP twice after 2 weeks on the new dose'}});
    await S.save('consults', {personId: null, facilityId: phc.id, facilityName: phc.name, direction: 'facility-to-field', status: 'advised', urgency: 'This week', reason: 'New TB patient started on treatment', question: 'New TB patient started on treatment',
      patient: {name: 'Test Ramesh (demo)', sexAge: '45 M', village: g.village || '', phone: ''}, followUp: {date: d(2), what: 'Check he takes the TB tablets daily; screen the family for cough'}, fromName: 'Test ANM (ANM)', sentOn: d(-1), seenOn: d(-1), repliedAt: new Date().toISOString()});
    // the PHC: pharmacy stock, OPD, lab, nursing, monthly checklist (made-up)
    const CLm = (typeof module !== 'undefined' && module.exports) ? require('./clinic.js') : window.CG.clinic;
    const phcStore = S.list('stores').find((x) => x.level === 'phc');
    for (const [item, qty, batch, exp] of [['amlodipine10', 300, 'AM10-26', d(200)], ['amlodipine10', 60, 'AM10-25', d(40)], ['paracetamol_syr', 40, 'PCS-1', d(300)], ['ors', 200, 'ORS-9', d(400)], ['zinc', 140, 'ZN-3', d(250)], ['amoxicillin', 200, 'AMX-7', d(180)], ['glucose_strip', 100, 'GS-2', d(120)], ['dressing', 50, 'DR-1', d(500)], ['povidone', 20, 'PV-4', d(60)], ['arv', 10, 'ARV-2', d(90)]])
      await S.save('stockmoves', {storeId: phcStore.id, facilityId: phc.id, itemId: item, qty, batch, expiry: exp, type: 'receipt', supplier: 'Demo district store', date: d(-20)});
    const pat = {name: elder.name, sexAge: (elder.sex || '') + ' ' + Math.floor(C.ageDays(elder.dob) / 365.25), phone: '', village: g.village || ''};
    const o1 = await S.save('opd', {facilityId: phc.id, facilityName: phc.name, date: d(-1), personId: elder.id, familyId: f7.id, patient: pat, visit: 'follow-up', complaint: 'Headache on and off', vitals: {bp: '158/96', pulse: '84'}, diag: ['hypertension'], diagnosis: 'Hypertension, not controlled',
      rx: [{itemId: 'amlodipine10', dose: 1, freq: 'OD', days: 30, food: 'after', qty: 30}], labs: ['rbs'], advice: 'Less salt; walk daily; take the tablet every morning', followUp: {date: d(29), what: 'BP check'}, shareWithFamily: true, doctor: 'Dr Test MO', regNo: 'TEST-000', pharmacy: 'waiting', dispensed: []});
    const mvNow = S.list('stockmoves');
    const plan = CLm.dispensePlan(o1.rx, mvNow, phcStore, d(-1));
    for (const m of CLm.dispenseMoves(plan, phcStore, o1, d(-1))) await S.save('stockmoves', m);
    await S.save('opd', {id: o1.id, pharmacy: 'dispensed', dispensed: [{itemId: 'amlodipine10', want: 30, given: 30}], short: [], givenOn: d(-1), givenBy: 'Test Pharmacist'});
    const lab1 = await S.save('labs', {facilityId: phc.id, opdId: o1.id, personId: elder.id, patientName: elder.name, testId: 'rbs', value: '132', unit: 'mg/dl', flag: '', date: d(-1), by: 'Test Lab Technician'});
    for (const m of CLm.reagentMoves('rbs', S.list('stockmoves'), phcStore, lab1.id, d(-1))) await S.save('stockmoves', m);
    await S.save('opd', {facilityId: phc.id, facilityName: phc.name, date: d(0), personId: null, patient: {name: 'Test Baby Kiran (demo)', sexAge: '2 M', phone: '', village: g.village || ''}, visit: 'new', complaint: 'Loose motions 2 days, no blood', vitals: {temp: '99.4', weight: '11'}, diag: ['diarrhoea'], diagnosis: 'Acute watery diarrhoea, some dehydration',
      rx: [{itemId: 'ors', dose: 1, freq: 'STAT', days: 1, qty: 6}, {itemId: 'zinc', dose: 1, freq: 'OD', days: 14, qty: 14}, {itemId: 'paracetamol_syr', dose: 1, freq: 'SOS', days: 3, qty: 1}], labs: [], advice: 'ORS after every loose stool; continue breastfeeding and food; come back if blood in stool or not drinking', shareWithFamily: true, doctor: 'Dr Test MO', regNo: 'TEST-000', pharmacy: 'waiting', dispensed: []});
    await S.save('opd', {facilityId: phc.id, facilityName: phc.name, date: d(0), personId: null, patient: {name: 'Test Ravi (demo)', sexAge: '34 M', phone: '', village: g.village || ''}, visit: 'new', complaint: 'Dog bite on the leg this morning', diag: ['animal_bite'], diagnosis: 'Category III bite', rx: [{itemId: 'arv', dose: 1, freq: 'STAT', days: 1, qty: 1}], labs: [], advice: 'Next doses on day 3, 7 and 28', followUp: {date: d(3), what: 'ARV dose 2'}, doctor: 'Dr Test MO', pharmacy: 'waiting', dispensed: []});
    await S.save('nursing', {facilityId: phc.id, kind: 'dressing', date: d(0), patientName: 'Test Ravi (demo)', sexAge: '34 M', woundSite: 'Left calf', woundType: 'Animal bite', size: '2 × 1', exudate: 'Blood-stained', signs: [], material: 'Soap-water wash 15 min, povidone-iodine, loose dressing', nextOn: d(2), consent: true, by: 'Test Nursing Officer (Staff nurse)'});
    await S.save('faccheck', {id: 'fc_' + phc.id + '_' + d(0).slice(0, 7), facilityId: phc.id, facilityName: phc.name, month: d(0).slice(0, 7), answers: {'0.0': 'yes', '0.1': 'yes', '0.2': 'partly', '2.0': 'no', '2.2': 'yes', '3.0': 'partly', '3.1': 'yes', '4.0': 'yes', '4.2': 'yes', '5.4': 'no'}, actions: 'Indent tracer medicines; clear water stagnation behind the labour room', by: 'Dr Test MO (Medical Officer)', date: d(0)});
    // every stock move carries the facility of its store (so the facility's phone receives it)
    for (const m of S.list('stockmoves')) { const st = S.get('stores', m.storeId); if (st && st.facilityId && !m.facilityId) await S.save('stockmoves', {id: m.id, facilityId: st.facilityId}); }
    return {grid: g, staff: me};
  }
  root.CG = root.CG || {};
  root.CG.demo = {load};
})(window);
