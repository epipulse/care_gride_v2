/* Surveillance for one grid, and the interventions it suggests.
   Input is a "bundle" of plain data: {grid, env, households, people, places, events, visits, facilities}.
   Output is plain data too, so it can be tested, shown, exported or later scored by a trained model.
   Every suggestion says WHY (the rule that fired and the numbers) and cites the guideline in questions.js REFS.
   Thresholds are starting points. Agree them with the district surveillance officer before use. */
(function (root, factory) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const api = isNode ? factory(require('./core.js'), require('./vaccines.js'), require('./growth.js'))
    : factory(root.CG.core, root.CG.vaccines, root.CG.growth);
  if (isNode) module.exports = api; else { root.CG = root.CG || {}; root.CG.surveillance = api; }
})(typeof window !== 'undefined' ? window : globalThis, function (core, vax, growth) {
  'use strict';
  const T = {
    entoWindow: 30,          // days a container survey counts toward the indices
    houseIndexHigh: 5,       // % houses with larvae: WHO/PAHO use HI > 5 % as transmission risk
    breteauHigh: 20,         // positive containers per 100 houses: BI > 20 = high risk
    clusterDays: 7,          // cases in the same 7 days ...
    clusterGrid: 3,          // ... 3 or more in the grid, or
    clusterNear: 2,          // ... 2 or more within
    clusterMetres: 100,      // ... 100 m of each other
    coverageTarget: 90,      // % fully immunised at 12-23 months
    unvisitedDays: 90
  };

  const inLast = (date, on, days) => date && core.daysBetween(date, on) >= 0 && core.daysBetween(date, on) < days;

  /** Aedes larval indices from the household container surveys of the last 30 days. */
  function entoIndices(list, on) {
    on = on || core.today();
    const done = (list || []).filter((h) => h.entoDate && inLast(h.entoDate, on, T.entoWindow) && h.containersWet != null);
    const houses = done.length;
    const pos = done.filter((h) => +h.containersPositive > 0).length;
    const wet = done.reduce((s, h) => s + (+h.containersWet || 0), 0);
    const posC = done.reduce((s, h) => s + (+h.containersPositive || 0), 0);
    const r1 = (x) => Math.round(x * 10) / 10;
    return {houses, HI: houses ? r1((pos / houses) * 100) : null, CI: wet ? r1((posC / wet) * 100) : null, BI: houses ? r1((posC / houses) * 100) : null};
  }

  /** Recent events with their household location attached. */
  function locate(events, houses) {
    const byId = Object.fromEntries(houses.map((h) => [h.id, h]));
    return events.map((e) => Object.assign({}, e, {lat: (byId[e.houseId] || {}).lat, lon: (byId[e.houseId] || {}).lon}));
  }
  /** Cases of one syndrome group (or a test) in a window, and the biggest group within 100 m. */
  function cluster(events, on, match, days) {
    const recent = events.filter((e) => match(e) && inLast(e.onset || e.date, on, days || T.clusterDays));
    let near = [];
    for (const e of recent) {
      const n = recent.filter((x) => core.distance(e, x) <= T.clusterMetres);
      if (n.length > near.length) near = n;
    }
    return {count: recent.length, near: near.length, events: recent};
  }
  const group = (g) => (e) => core.syndrome(e.syndrome).group === g;
  const lab = (re) => (e) => re.test(e.lab || '');

  /** Grid summary numbers (used by the overview, the suggestions and the training export). */
  function indicators(b, on) {
    on = on || core.today();
    const ppl = b.people || [];
    const kids = ppl.filter((p) => p.dob && core.ageDays(p.dob, on) < 5 * 365.25);
    const k1223 = ppl.filter((p) => { const a = core.ageDays(p.dob, on); return a >= 365 && a < 730; });
    const fic = k1223.filter(vax.fullyImmunised).length;
    const zero = kids.filter((k) => vax.zeroDose(k, on));
    const nutrition = kids.map((k) => ({k, g: lastGrowth(k)})).filter((x) => x.g);
    const ev = b.events || [];
    const fever7 = ev.filter((e) => group('fever')(e) && inLast(e.onset, on, 7)).length;
    const diar7 = ev.filter((e) => group('diarrhoea')(e) && inLast(e.onset, on, 7)).length;
    const visited = new Set((b.visits || []).filter((v) => v.targetType === 'house' && inLast(v.date, on, T.unvisitedDays)).map((v) => v.targetId));
    return {
      houses: (b.houses || []).length, people: ppl.length, under5: kids.length,
      pregnant: ppl.filter((p) => isPregnant(p, on)).length,
      ncd: ppl.filter((p) => (p.conditions || []).some((c) => core.FOLLOW_CONDITIONS.includes(c))).length,
      children1223: k1223.length, fullyImmunisedPct: k1223.length ? Math.round((fic / k1223.length) * 100) : null,
      zeroDose: zero.length,
      sam: nutrition.filter((x) => x.g.flags.some((f) => f.code === 'SAM')).length,
      mam: nutrition.filter((x) => x.g.flags.some((f) => f.code === 'MAM')).length,
      fever7, diarrhoea7: diar7,
      ento: entoIndices(b.houses || [], on),
      riskyPlaces: (b.places || []).filter(core.placeRisky).length,
      housesVisited90: visited.size,
      coveragePct: (b.houses || []).length ? Math.round((visited.size / b.houses.length) * 100) : null
    };
  }
  function isPregnant(p, on) {
    if (!p.lmp || p.sex !== 'F') return false;
    const g = core.daysBetween(p.lmp, on || core.today());
    return g >= 0 && g < 300 && !(p.delivered && p.delivered >= p.lmp);
  }
  /** Last growth measurement with z-scores, or null. */
  function lastGrowth(p) {
    const m = (p.growth || []).slice().sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    if (!m) return null;
    return Object.assign({date: m.date}, growth.assess({ageDays: core.ageDays(p.dob, m.date), sex: p.sex, weightKg: m.weightKg, heightCm: m.heightCm, measured: m.measured, muacCm: m.muacCm}));
  }

  /** The rules. Each returns zero or more suggestions. */
  function suggest(b, on) {
    on = on || core.today();
    const out = [];
    const hh = b.houses || [], ppl = b.people || [], places = b.places || [], fac = b.facilities || [];
    const ev = locate(b.events || [], hh);
    const gridPoint = b.grid && b.grid.centre;
    const add = (s) => out.push(Object.assign({level: 'routine', targets: [], refs: [], actions: []}, s));
    const nearest = (service, from) => { const f = core.nearestFacility(from || gridPoint, fac, service); return f ? f.name + ' (' + core.distanceText(f.d) + ')' : 'a facility with ' + service + ' (add facilities to see the nearest)'; };
    const nameOf = (e) => { const p = ppl.find((x) => x.id === e.personId); return p ? p.name : 'a person'; };

    // --- Vector-borne ---
    const ix = entoIndices(hh, on);
    if (ix.houses >= 10 && ((ix.BI != null && ix.BI >= T.breteauHigh) || (ix.HI != null && ix.HI >= T.houseIndexHigh))) {
      add({key: 'aedes_high', level: 'high', title: 'Aedes breeding high: source-reduction drive',
        why: `House Index ${ix.HI}%, Breteau Index ${ix.BI} from ${ix.houses} houses checked in the last ${T.entoWindow} days (risk if HI > ${T.houseIndexHigh}% or BI > ${T.breteauHigh}).`,
        actions: ['House-to-house source reduction in every house of the grid within 7 days', 'Weekly "dry day": empty, scrub and cover water containers', 'Temephos in containers that cannot be emptied', 'IEC with the grid volunteer; recheck indices after 2 weeks'],
        refs: ['focks2004', 'who_dengue2009', 'ncvbdc'], dueDays: 7});
    } else if (ix.houses < 10 && hh.length >= 10) {
      add({key: 'ento_survey', title: 'Do a container (larval) survey', why: `Only ${ix.houses} houses had containers checked in the last ${T.entoWindow} days; at least 10 are needed for the Aedes indices.`,
        actions: ['Check wet containers in and around each house during routine visits'], refs: ['focks2004', 'ncvbdc'], dueDays: 14});
    }
    for (const p of places.filter((x) => x.type === 'breeding' && core.placeRisky(x))) {
      add({key: 'breeding_' + p.id, level: 'high', title: 'Breeding site with larvae: act and recheck', why: `${p.name || 'Site'}: ${p.fields.larvae}.`,
        actions: ['Remove or empty the source; larvicide if it cannot be removed', 'Recheck in 7 days; close the site when no larvae'], targets: [{type: 'place', id: p.id}], refs: ['who_gvcr2017', 'ncvbdc'], dueDays: 3});
    }
    const dengue = cluster(ev, on, lab(/dengue|chikungunya/i), 14);
    if (dengue.count) {
      add({key: 'dengue_focus', level: 'urgent', title: 'Dengue / chikungunya case: focal response',
        why: `${dengue.count} lab-confirmed case(s) in the last 14 days.`,
        actions: ['Entomological survey and source reduction in all houses within 100 m (about 50 houses)', 'Active fever survey in the same houses; NS1/IgM for new fevers', 'Space spray only as advised by the programme', 'Report to IDSP (L-form)'],
        targets: dengue.events.map((e) => ({type: 'event', id: e.id})), refs: ['who_dengue2009', 'ncvbdc', 'idsp'], dueDays: 1});
    }
    const malaria = cluster(ev, on, lab(/malaria/i), 14);
    if (malaria.count) {
      add({key: 'malaria_focus', level: 'urgent', title: 'Malaria case: treatment and contact screening',
        why: `${malaria.count} confirmed malaria case(s) in the last 14 days.`,
        actions: ['Check complete treatment (including primaquine for P. vivax as per national policy)', 'Test fever cases in the household and neighbours (RDT / smear)', 'Check bed nets; survey pools, wells and drains for Anopheles'],
        targets: malaria.events.map((e) => ({type: 'event', id: e.id})), refs: ['ncvbdc', 'who_gvcr2017'], dueDays: 1});
    }

    // --- Syndromic clusters ---
    const fever = cluster(ev, on, group('fever'));
    if (fever.count >= T.clusterGrid || fever.near >= T.clusterNear + 1) {
      add({key: 'fever_cluster', level: 'high', title: 'Fever cluster: active fever survey',
        why: `${fever.count} fever cases in the last 7 days (${fever.near} within ${T.clusterMetres} m of each other).`,
        actions: ['Visit every house in the grid; list all fevers', 'Malaria RDT for all fevers; dengue NS1 where available', 'Report to IDSP (P-form) and the MO', 'Check breeding sites near the cases'],
        targets: fever.events.map((e) => ({type: 'event', id: e.id})), refs: ['idsp', 'ncvbdc'], dueDays: 2});
    }
    const diar = cluster(ev, on, group('diarrhoea'));
    if (diar.count >= T.clusterGrid || diar.near >= T.clusterNear) {
      const water = places.filter((p) => p.type === 'water');
      add({key: 'diarrhoea_cluster', level: 'urgent', title: 'Diarrhoea cluster: check the water now',
        why: `${diar.count} diarrhoea cases in the last 7 days (${diar.near} within ${T.clusterMetres} m).`,
        actions: ['Test residual chlorine at the shared water sources' + (water.length ? ` (${water.map((w) => w.name || w.fields.kind).join(', ')})` : ''), 'Chlorinate; look for leaks near drains', 'ORS and zinc to every case; boil-water advice', 'Stool samples for cholera if watery; report to IDSP'],
        targets: diar.events.map((e) => ({type: 'event', id: e.id})).concat(water.map((w) => ({type: 'place', id: w.id}))), refs: ['idsp', 'who_dwq2022'], dueDays: 1});
    }
    const jaundice = cluster(ev, on, group('jaundice'), 30);
    if (jaundice.count >= 2) {
      add({key: 'jaundice_cluster', level: 'high', title: 'Jaundice cases: look for hepatitis A/E from water',
        why: `${jaundice.count} jaundice cases in the last 30 days.`, actions: ['Investigate the common water / food source', 'Water samples for testing; chlorinate', 'Report to IDSP'],
        refs: ['idsp', 'who_dwq2022'], dueDays: 2});
    }
    for (const e of ev.filter((x) => core.syndrome(x.syndrome).notify && inLast(x.onset, on, 14))) {
      const s = core.syndrome(e.syndrome);
      const extra = s.id === 'afp' ? ['Report within 24 hours (polio surveillance)', 'Two stool samples 24 h apart within 14 days of onset']
        : s.id === 'fever_rash' ? ['Report as suspected measles-rubella; blood sample', 'Vitamin A for the case; check MR doses of contacts'] : ['Report to the MO and IDSP today'];
      add({key: 'notify_' + e.id, level: 'urgent', title: s.label + ': notify today', why: `${nameOf(e)}, onset ${e.onset}. This syndrome must be notified immediately.`,
        actions: extra, targets: [{type: 'event', id: e.id}], refs: ['idsp'], dueDays: 0});
    }
    for (const e of ev.filter((x) => x.syndrome === 'cough2w' && !['Recovered', 'Died'].includes(x.outcome) && inLast(x.onset || x.date, on, 60))) {
      const person = ppl.find((p) => p.id === e.personId);
      add({key: 'tb_' + e.id, level: 'high', title: 'Possible TB: sputum test', why: `${nameOf(e)} has cough for 2 weeks or more.`,
        actions: ['Sputum NAAT at ' + nearest('TB testing (NAAT)', hh.find((h) => person && h.id === person.houseId)), 'Screen household contacts'],
        targets: [{type: 'event', id: e.id}], refs: ['ntep'], dueDays: 3});
    }
    const bites = ev.filter((x) => x.syndrome === 'dogbite' && inLast(x.onset, on, 30));
    for (const e of bites) {
      add({key: 'bite_' + e.id, level: 'urgent', title: 'Dog / animal bite: wound wash and anti-rabies vaccine', why: `${nameOf(e)} was bitten on ${e.onset}.`,
        actions: ['Wash the wound with soap and water for 15 minutes', 'Anti-rabies vaccine (and RIG for category III) at ' + nearest('Anti-rabies vaccine'), 'Check all doses are completed'],
        targets: [{type: 'event', id: e.id}], refs: ['nrcp2019', 'who_rabies2018'], dueDays: 0});
    }
    const dogs = b.env && +b.env.strayDogs;
    if (bites.length >= 2 || (dogs >= 20 && b.env.dogsVaccinated !== 'Yes')) {
      add({key: 'dog_programme', title: 'Ask for dog vaccination / ABC in this grid',
        why: `${bites.length} bite(s) in 30 days; about ${dogs || 'unknown'} stray dogs; dog vaccination last year: ${(b.env && b.env.dogsVaccinated) || 'not recorded'}.`,
        actions: ['Request mass dog vaccination and Animal Birth Control from the municipality / veterinary department', 'Tell families about bite first aid'], refs: ['nrcp2019', 'who_rabies2018', 'onehealth2022'], dueDays: 14});
    }

    // --- Immunisation and nutrition ---
    const zero = ppl.filter((p) => p.dob && vax.zeroDose(p, on));
    if (zero.length) {
      add({key: 'zero_dose', level: 'high', title: `Zero-dose children (${zero.length}): catch-up`, why: 'Children 10 weeks to 5 years who never had Pentavalent-1: ' + zero.map((z) => z.name).join(', ') + '.',
        actions: ['Visit each family; find the reason', 'Bring to the next VHSND / immunisation session, or plan a catch-up session'],
        targets: zero.map((z) => ({type: 'person', id: z.id})), refs: ['ia2030', 'uip2017'], dueDays: 7});
    }
    const ind = indicators(b, on);
    if (ind.children1223 >= 3 && ind.fullyImmunisedPct < T.coverageTarget) {
      add({key: 'fic_low', title: 'Full immunisation below 90%', why: `${ind.fullyImmunisedPct}% of ${ind.children1223} children aged 12-23 months are fully immunised.`,
        actions: ['List children with missed doses (Visit plan → Immunisation)', 'Plan a session with the ANM'], refs: ['uip2017', 'nfhs5'], dueDays: 14});
    }
    for (const k of ppl.filter((p) => p.dob && core.ageDays(p.dob, on) < 1826)) {
      const g = lastGrowth(k);
      if (!g || core.daysBetween(g.date, on) > 60) continue;
      const sam = g.flags.find((f) => f.code === 'SAM'), mam = g.flags.find((f) => f.code === 'MAM');
      if (sam) add({key: 'sam_' + k.id, level: 'urgent', title: `SAM: ${k.name} to NRC / MO`, why: `WHZ ${g.whz}, MUAC ${g.muac || '-'} cm on ${g.date}.`, actions: ['Appetite test and medical check', 'Refer to the Nutrition Rehabilitation Centre if complications or failed appetite test'], targets: [{type: 'person', id: k.id}], refs: ['who_sam2013', 'who_mgrs2006'], dueDays: 1});
      else if (mam) add({key: 'mam_' + k.id, title: `MAM: ${k.name} extra feeding`, why: `WHZ ${g.whz}, MUAC ${g.muac || '-'} cm on ${g.date}.`, actions: ['Supplementary nutrition through Anganwadi', 'Weigh again in 2 weeks'], targets: [{type: 'person', id: k.id}], refs: ['who_sam2013', 'poshan'], dueDays: 14});
    }

    // --- Environment ---
    const byType = (t) => places.filter((p) => p.type === t && core.placeRisky(p));
    for (const w of byType('water')) add({key: 'water_' + w.id, level: 'high', title: 'Unsafe water source: chlorinate and test', why: `${w.name || 'Water source'}: ${(w.checks || []).filter((c) => c !== 'none').join(', ') || 'residual chlorine nil'}.`, actions: ['OT test for residual chlorine', 'Chlorinate; fix leaks; tell users to boil water until safe'], targets: [{type: 'place', id: w.id}], refs: ['who_dwq2022'], dueDays: 3});
    const drains = byType('drain');
    if (drains.length) add({key: 'drains', level: drains.length >= 3 ? 'high' : 'routine', title: `Drains need cleaning (${drains.length})`, why: drains.map((d) => (d.name || 'Drain') + ': ' + ((d.fields && d.fields.flow) || '') + ' ' + (d.checks || []).filter((c) => c !== 'none').join(', ')).join('; '), actions: ['Written request to the panchayat / municipality with the map', 'Recheck in 14 days'], targets: drains.map((d) => ({type: 'place', id: d.id})), refs: ['sbm2020', 'ncvbdc'], dueDays: 14});
    const eats = byType('eatery');
    if (eats.length) add({key: 'eateries', title: `Food-safety visit (${eats.length} eatery)`, why: eats.map((e) => (e.name || 'Eatery') + ': ' + (e.checks || []).filter((c) => c !== 'none').join(', ')).join('; '), actions: ['Inform the Food Safety Officer', 'Health check for food handlers; hygiene IEC'], targets: eats.map((e) => ({type: 'place', id: e.id})), refs: ['fssai2011', 'who_5keys2006'], dueDays: 14});
    const waste = byType('waste');
    if (waste.length) add({key: 'waste', title: `Garbage not cleared (${waste.length})`, why: 'Uncleared garbage holds rain water and feeds rats and dogs.', actions: ['Request clearing from the panchayat; ask for regular collection'], targets: waste.map((w) => ({type: 'place', id: w.id})), refs: ['sbm2020'], dueDays: 14});
    const month = core.parseDate(on).getMonth() + 1;
    if (b.env && b.env.waterlogging === 'Yes' && month >= 4 && month <= 6) {
      add({key: 'premonsoon', level: 'high', title: 'Pre-monsoon drive (grid floods)', why: 'This grid waterlogs in the monsoon.', actions: ['Clean drains before the rains', 'Stock ORS, zinc, chlorine tablets and RDTs', 'Source reduction drive; leptospirosis advice for farm workers'], refs: ['who_lepto2003', 'ncvbdc', 'idsp'], dueDays: 14});
    }
    if (!b.env || !b.env.updated || core.daysBetween(b.env.updated, on) > 365) {
      add({key: 'env_profile', title: 'Fill the grid environment profile', why: b.env && b.env.updated ? 'Last filled on ' + b.env.updated + '.' : 'Not filled yet. Dogs, water bodies and drains decide several actions.', actions: ['Walk the grid with the volunteer and fill Grid → Environment'], refs: ['who_gis', 'onehealth2022'], dueDays: 30});
    }
    if (hh.length && ind.coveragePct < 100) {
      add({key: 'coverage', title: `Visit houses not seen in ${T.unvisitedDays} days (${hh.length - ind.housesVisited90})`, why: `${ind.coveragePct}% of houses visited in the last ${T.unvisitedDays} days.`, actions: ['They are in the Visit plan as routine visits'], refs: ['asha2014'], dueDays: 30});
    }

    const rank = {urgent: 0, high: 1, routine: 2};
    return out.map((s) => Object.assign(s, {due: core.addDays(on, s.dueDays || 0)})).sort((a, b2) => rank[a.level] - rank[b2.level]);
  }

  return {T, entoIndices, cluster, indicators, suggest, isPregnant, lastGrowth};
});
