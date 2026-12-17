/* Mosquito (vector) intelligence: which mosquito breeds where, what it spreads, how far it flies,
   a risk surface ("heat map") from breeding sites and cases, houses inside each site's flight range,
   and follow-up of interventions (recheck in 7 days, effect of the action).
   Flight ranges are PLANNING RADII from the literature, not exact limits: most females stay near where they emerge;
   the "max" is a rare long flight. Tune them for your area if local mark-release studies exist. */
(function (root, factory) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const api = isNode ? factory(require('./core.js')) : factory(root.CG.core);
  if (isNode) module.exports = api; else { root.CG = root.CG || {}; root.CG.vector = api; }
})(typeof window !== 'undefined' ? window : globalThis, function (core) {
  'use strict';
  const SPECIES = {
    aedes: {label: 'Aedes (aegypti, albopictus)', diseases: ['Dengue', 'Chikungunya', 'Zika'], colour: '#B42318', typical: 150, max: 400,
      habitat: 'Clean water in containers: drums, tanks, coolers, tyres, pots, coconut shells, plant trays, construction sites', bites: 'Daytime (early morning and late afternoon), indoors and around the house',
      control: 'Source reduction (empty, scrub, cover), temephos in water that cannot be emptied, weekly dry day; fogging only around cases', refs: ['who_dengue2009', 'ncvbdc', 'verdonschot2014']},
    anopheles: {label: 'Anopheles (stephensi in towns, culicifacies in villages)', diseases: ['Malaria'], colour: '#7A3E9D', typical: 1000, max: 3000,
      habitat: 'Clean or slightly polluted standing water: wells, overhead tanks (stephensi), pools, river beds, paddy edges, borrow pits', bites: 'Night, from dusk',
      control: 'Remove or fill pools, cover wells and tanks, larvicide / Bti, Gambusia or guppy fish in permanent water, bed nets (LLIN), indoor residual spray where advised', refs: ['ncvbdc', 'who_gvcr2017', 'verdonschot2014']},
    culex: {label: 'Culex quinquefasciatus', diseases: ['Lymphatic filariasis', 'West Nile fever'], colour: '#6B4E16', typical: 1000, max: 3000,
      habitat: 'Dirty water rich in organic matter: blocked drains, cesspits, soak pits, septic tanks', bites: 'Night, indoors',
      control: 'Clean and flow drains, close soak pits, polystyrene beads in pits, larvicide; mass drug administration for filaria', refs: ['ncvbdc', 'verdonschot2014']},
    culex_je: {label: 'Culex tritaeniorhynchus / vishnui', diseases: ['Japanese encephalitis'], colour: '#A15C00', typical: 2000, max: 5000,
      habitat: 'Paddy fields, ponds, irrigation channels; pigs and water birds carry the virus', bites: 'Dusk and night, mostly outdoors near animals',
      control: 'JE vaccine for children, keep pigs away from houses, intermittent irrigation of paddy, nets', refs: ['who_je2015', 'ncvbdc', 'verdonschot2014']},
    unknown: {label: 'Mosquito larvae (type not known)', diseases: ['Depends on the mosquito: send larvae for identification'], colour: '#E07A10', typical: 300, max: 1000,
      habitat: 'Any standing water', bites: '-', control: 'Remove the water; collect larvae in a tube for the malaria / entomology team', refs: ['ncvbdc']}
  };
  /** Field value of "Larvae found" → species key, or null if none. */
  function speciesOf(place) {
    const f = (place && place.fields) || {};
    const l = String(f.larvae || '');
    if (!l || l === 'No larvae') return null;
    if (/Aedes/.test(l)) return 'aedes';
    if (/Anopheles/.test(l)) return 'anopheles';
    if (/tritaen|vishnui/i.test(l) || (/Culex/.test(l) && /Paddy/.test(f.site || ''))) return 'culex_je';
    if (/Culex/.test(l)) return 'culex';
    return guessFromSite(f.site) || 'unknown';
  }
  /** Most likely mosquito for a site type (used before larvae are identified). */
  function guessFromSite(site) {
    const s = String(site || '');
    if (/container|drum|Tyre|tank|Cooler|Coconut|scrap|Construction/i.test(s)) return 'aedes';
    if (/Drain|cesspit|soak|septic/i.test(s)) return 'culex';
    if (/Paddy/i.test(s)) return 'culex_je';
    if (/pool|pit|Well|pond/i.test(s)) return 'anopheles';
    return null;
  }
  const SOURCE_REMOVED = /Emptied|removed|Filled|drained/i;
  /**
   * How much a site counts now (0-3). Positive within 30 days; pupae double it; more positive containers raise it;
   * an action that removed the source cuts it to 20% until a recheck, larvicide / fish / cover to 50%. Closed = 0.
   */
  function siteWeight(p, on) {
    on = on || core.today();
    const sp = speciesOf(p);
    if (!sp || p.status === 'closed' || !p.inspected || core.daysBetween(p.inspected, on) > 30) return 0;
    const f = p.fields || {};
    let w = 1 + Math.min(1, Math.log10(1 + (+f.positive || 0)) / 1.3);
    if (/Pupae/i.test(f.stage || '')) w *= 1.5;
    const act = [].concat(f.action || []).join(' ');
    if (SOURCE_REMOVED.test(act)) w *= 0.2;
    else if (/Larvicide|Bti|biolarvicide|Gambusia|fish|Covered|Oil/i.test(act)) w *= 0.5;
    return Math.round(w * 100) / 100;
  }
  /** Fall-off with distance: full inside the typical radius, then linear to zero at the max. */
  function kernel(d, sp) { const s = SPECIES[sp]; return d <= s.typical ? 1 : d >= s.max ? 0 : 1 - (d - s.typical) / (s.max - s.typical); }
  const CASE_SPECIES = {dengue: 'aedes', chikungunya: 'aedes', zika: 'aedes', malaria: 'anopheles', filaria: 'culex', je: 'culex_je', aes: 'culex_je'};
  /** Species implied by a case report (syndrome / lab result text). */
  function caseSpecies(e) {
    const t = ((e.syndrome || '') + ' ' + (e.lab || '')).toLowerCase();
    for (const [k, sp] of Object.entries(CASE_SPECIES)) if (t.includes(k)) return sp;
    return null;
  }
  /** Active breeding sources (sites with weight > 0), each with its species and ranges. */
  function sources(places, on) {
    return (places || []).filter((p) => p.type === 'breeding' || (p.fields && p.fields.larvae)).filter(core.hasPoint)
      .map((p) => ({place: p, species: speciesOf(p), weight: siteWeight(p, on)})).filter((s) => s.weight > 0);
  }
  /**
   * Risk surface over a square around the centre. Each cell sums site weight × kernel(distance) for every source,
   * plus recent mosquito-borne cases (weight 1.5, 21 days, their species' range).
   * → {cells: [{lat, lon, value, species: {key: value}}], max, cellM}
   */
  function riskSurface(b, opts) {
    const o = Object.assign({cellM: 50, halfM: 800, on: core.today()}, opts || {});
    const centre = o.centre || (b.grid && b.grid.centre) || core.centre(b.houses || []);
    if (!core.hasPoint(centre)) return {cells: [], max: 0, cellM: o.cellM};
    const src = sources(b.places, o.on).map((s) => ({lat: s.place.lat, lon: s.place.lon, sp: s.species, w: s.weight}));
    const houseById = Object.fromEntries((b.houses || []).map((h) => [h.id, h]));
    for (const e of b.events || []) {
      const sp = caseSpecies(e), h = houseById[e.houseId];
      if (sp && h && core.hasPoint(h) && core.daysBetween(e.onset, o.on) <= 21) src.push({lat: h.lat, lon: h.lon, sp, w: 1.5, isCase: true});
    }
    const dLat = o.cellM / 111320, dLon = o.cellM / (111320 * Math.cos(centre.lat * Math.PI / 180));
    const n = Math.ceil(o.halfM / o.cellM);
    const cells = [];
    let max = 0;
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
      const c = {lat: centre.lat + i * dLat, lon: centre.lon + j * dLon};
      const by = {};
      let v = 0;
      for (const s of src) { const k = kernel(core.distance(c, s), s.sp); if (k > 0) { v += s.w * k; by[s.sp] = (by[s.sp] || 0) + s.w * k; } }
      if (v > 0) { const r = Math.round(v * 100) / 100; cells.push({lat: c.lat, lon: c.lon, value: r, species: by}); max = Math.max(max, r); }
    }
    return {cells, max, cellM: o.cellM, dLat, dLon, sources: src.length};
  }
  /** For each house: the active sites whose typical flight range covers it. */
  function houseExposure(houses, places, on) {
    const src = sources(places, on);
    return (houses || []).filter(core.hasPoint).map((h) => {
      const near = src.map((s) => ({s, d: core.distance(h, s.place)})).filter((x) => x.d <= SPECIES[x.s.species].typical);
      return {house: h, sites: near.map((x) => ({id: x.s.place.id, species: x.s.species, d: Math.round(x.d)})), species: [...new Set(near.map((x) => x.s.species))]};
    }).filter((x) => x.sites.length);
  }
  /** Breeding sites due for recheck: positive ones 7 days after the last inspection, negative permanent ones monthly. */
  function rechecks(places, on) {
    on = on || core.today();
    return (places || []).filter((p) => p.type === 'breeding' && p.status !== 'closed' && p.inspected).map((p) => {
      const pos = !!speciesOf(p);
      const every = pos ? 7 : /Permanent/i.test((p.fields || {}).permanence || '') ? 30 : 14;
      const due = core.addDays(p.inspected, every);
      return {place: p, positive: pos, due, isDue: due <= on};
    }).filter((x) => x.isDue);
  }
  /** Did interventions work? Compare each site's inspections: positive → later negative = cleared. */
  function interventionOutcomes(places, visits) {
    const out = {treated: 0, cleared: 0, stillPositive: 0, byAction: {}};
    for (const p of (places || []).filter((x) => x.type === 'breeding')) {
      const v = (visits || []).filter((x) => x.targetId === p.id && x.fields).sort((a, c) => (a.date < c.date ? -1 : 1));
      for (let i = 0; i < v.length - 1; i++) {
        const a = v[i].fields, nxt = v[i + 1].fields;
        if (!a.larvae || a.larvae === 'No larvae' || !(a.action || []).length) continue;
        out.treated++;
        const ok = !nxt.larvae || nxt.larvae === 'No larvae';
        if (ok) out.cleared++; else out.stillPositive++;
        for (const act of a.action) { const s = out.byAction[act] = out.byAction[act] || {n: 0, cleared: 0}; s.n++; if (ok) s.cleared++; }
      }
    }
    return out;
  }
  /** Suggestions in the same shape as surveillance.suggest(). */
  function suggest(b, on) {
    on = on || core.today();
    const out = [];
    const add = (s) => out.push(Object.assign({level: 'high', targets: [], refs: [], actions: [], dueDays: 3, due: core.addDays(on, s.dueDays == null ? 3 : s.dueDays)}, s));
    const exp = houseExposure(b.houses, b.places, on);
    for (const s of sources(b.places, on)) {
      const sp = SPECIES[s.species];
      const inRange = exp.filter((x) => x.sites.some((y) => y.id === s.place.id));
      add({key: 'vec_' + s.place.id + '_' + s.place.inspected, level: s.species === 'aedes' && inRange.length ? 'high' : 'routine',
        title: `${sp.label.split(' (')[0]} breeding at ${s.place.name || 'a site'}: ${inRange.length} houses within ${sp.typical} m`,
        why: `${sp.label} spreads ${sp.diseases.join(', ')}. Typical flight range ${sp.typical} m (rarely up to ${sp.max} m).`,
        actions: [sp.control, inRange.length ? `Container check in the ${inRange.length} houses within ${sp.typical} m: ${inRange.slice(0, 15).map((x) => x.house.houseNo).join(', ')}` : 'No mapped houses in range: check the map for unmapped ones', 'Recheck this site in 7 days'],
        refs: sp.refs, targets: [{type: 'place', id: s.place.id}].concat(inRange.map((x) => ({type: 'house', id: x.house.id}))), dueDays: s.species === 'aedes' ? 2 : 7});
    }
    for (const r of rechecks(b.places, on)) add({key: 'recheck_' + r.place.id + '_' + r.due, level: r.positive ? 'high' : 'routine', title: `Recheck breeding site: ${r.place.name || ''}`, why: r.positive ? 'Larvae were found: check that the action worked (one larval cycle is about 7 days).' : 'Regular recheck of a known site.', actions: ['Inspect, record larvae and the action taken'], refs: ['ncvbdc'], targets: [{type: 'place', id: r.place.id}], dueDays: 0});
    return out;
  }
  return {SPECIES, speciesOf, guessFromSite, siteWeight, kernel, caseSpecies, sources, riskSurface, houseExposure, rechecks, interventionOutcomes, suggest};
});
