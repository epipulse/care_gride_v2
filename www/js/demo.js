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
    await S.save('staff', {name: 'Test Supervisor', role: 'Supervisor'});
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
      {h: 13, syndrome: 'dogbite', onset: d(-1)}, {h: 7, syndrome: 'cough2w', onset: d(-20), outcome: 'Under treatment'}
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
    return {grid: g, staff: me};
  }
  root.CG = root.CG || {};
  root.CG.demo = {load};
})(window);
