/* Location-based response: one trigger → a ring of houses and people → screening and environmental actions →
   supplies needed → status worked out from what the team records (no extra ticking).
   Triggers:
     breeding  a breeding site found with larvae / pupae      ring = typical flight range of that mosquito
     vector    a dengue / chikungunya / malaria / JE case      ring = 100 m (Aedes) or 500 m (Anopheles / Culex)
     water     diarrhoea, cholera, typhoid, hepatitis A / E    ring = 100 m, plus houses using the same kind of water source
     tb        a TB case                                       ring = the household (contacts)
   Ring sizes are planning values; follow the district VBD / IDSP officer where they differ.
   Supplies recorded as given to the case or used at the site (stock moves, b.moves) also tick the steps.
   Status: open → actioned (first steps done) → verified (site negative on recheck / no new case in 14 days) or stalled. */
(function (root, factory) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const api = isNode ? factory(require('./core.js'), require('./vector.js')) : factory(root.CG.core, root.CG.vector);
  if (isNode) module.exports = api; else { root.CG = root.CG || {}; root.CG.respond = api; }
})(typeof window !== 'undefined' ? window : globalThis, function (core, vector) {
  'use strict';
  const WATER = /diarr|cholera|typhoid|hepatitis|jaundice|dysent/i;
  const VECTOR = {dengue: ['aedes', 100], chikungunya: ['aedes', 100], zika: ['aedes', 100], malaria: ['anopheles', 500], 'japanese encephalitis': ['culex_je', 500], filaria: ['culex', 500]};
  const text = (e) => ((e.syndrome || '') + ' ' + (e.lab || '') + ' ' + (core.syndrome(e.syndrome).label || '')).toLowerCase();
  const after = (list, date) => (list || []).filter((x) => x.date >= date);
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

  /** Houses within metres of a point (with distance). */
  const ring = (point, houses, m) => core.within(point, (houses || []).filter(core.hasPoint), m);
  const peopleIn = (hs, people) => { const ids = new Set(hs.map((h) => h.id)); return (people || []).filter((p) => ids.has(p.houseId)); };
  const houseVisited = (hs, visits, since) => { const v = new Set(after(visits, since).filter((x) => x.targetType === 'house').map((x) => x.targetId)); return hs.filter((h) => v.has(h.id)); };

  function steps(list) { return list.map((s) => Object.assign({done: false, progress: null}, s)); }
  function status(st, verified, stalled) {
    if (verified) return 'verified';
    if (stalled) return 'stalled';
    return st.some((s) => s.done || s.progress > 0) ? 'actioned' : 'open';
  }

  /** All active incidents for a grid bundle {houses, people, places, events, visits, responses?}. */
  function incidents(b, on) {
    on = on || core.today();
    const out = [];
    const visits = b.visits || [];
    // 1. breeding sites with larvae
    for (const p of (b.places || []).filter((x) => x.type === 'breeding' && x.status !== 'closed' && core.hasPoint(x))) {
      const pv = visits.filter((v) => v.targetId === p.id && (v.fields || v.intervention)).sort((a, c) => (a.date < c.date ? -1 : 1));
      const firstPos = pv.find((v) => v.fields && v.fields.larvae && v.fields.larvae !== 'No larvae');
      if (!firstPos && !vector.speciesOf(p)) continue;
      const since = (firstPos || {date: p.inspected || on}).date;
      if (core.daysBetween(since, on) > 60) continue;
      const sp = vector.speciesOf(p) || vector.speciesOf({fields: firstPos.fields}) || 'unknown';
      const S = vector.SPECIES[sp];
      const hs = ring(p, b.houses, S.typical);
      const ppl = peopleIn(hs, b.people);
      const treated = pv.some((v) => v.date >= since && (v.intervention || (v.fields && (v.fields.action || []).length))) || (b.moves || []).some((m) => m.type === 'use' && m.placeId === p.id && m.date >= since);
      const lastInsp = pv.filter((v) => v.fields && v.fields.larvae).slice(-1)[0];
      const verified = !!lastInsp && lastInsp.date > since && lastInsp.fields.larvae === 'No larvae';
      const vis = houseVisited(hs, visits, since);
      const fever = (b.events || []).filter((e) => e.onset >= since && /fever/.test(e.syndrome || '') && hs.some((h) => h.id === e.houseId));
      const positive = +((firstPos && firstPos.fields.positive) || (p.fields || {}).positive || 1);
      const st = steps([
        {id: 'treat', text: `Source reduction / larvicide at the site (${S.control.split(';')[0]})`, done: treated},
        {id: 'houses', text: `Container check and IEC in ${hs.length} houses within ${S.typical} m`, progress: pct(vis.length, hs.length), done: hs.length > 0 && vis.length >= hs.length},
        {id: 'fever', text: `Fever enquiry for ${ppl.length} people in those houses; test fevers (${S.diseases[0]})`, progress: pct(vis.length, hs.length), done: hs.length > 0 && vis.length >= hs.length, note: fever.length ? fever.length + ' fever reported' : ''},
        {id: 'recheck', text: 'Recheck the site after 7 days', done: verified}
      ]);
      const stalled = !verified && core.daysBetween(since, on) > 10 && !treated;
      out.push({key: 'brd_' + p.id + '_' + since, kind: 'breeding', title: `${S.label.split(' (')[0]} breeding: ${p.name || 'site'}`, since, centre: {lat: p.lat, lon: p.lon}, radius: S.typical,
        source: {type: 'place', id: p.id}, houses: hs.map((h) => h.id), people: ppl.map((x) => x.id), steps: st, status: status(st, verified, stalled),
        needs: [{item: sp === 'anopheles' ? 'bti' : 'temephos', qty: positive, unit: 'container / site treatments'}, {item: 'iec_leaflet', qty: hs.length}].concat(sp === 'anopheles' ? [{item: 'rdt_malaria', qty: Math.max(5, fever.length)}] : []),
        why: `${S.label} spreads ${S.diseases.join(', ')}; typical flight ${S.typical} m.`, refs: S.refs});
    }
    // 2-4. cases
    const housesById = Object.fromEntries((b.houses || []).map((h) => [h.id, h]));
    for (const e of (b.events || []).filter((x) => x.onset && core.daysBetween(x.onset, on) <= 28)) {
      const h = housesById[e.houseId];
      if (!h) continue;
      const t = text(e);
      const vk = Object.keys(VECTOR).find((k) => t.includes(k));
      const since = e.date || e.onset;
      const laterCases = (b.events || []).filter((x) => x.id !== e.id && x.onset > e.onset);
      if (vk) {
        const [sp, m] = VECTOR[vk];
        const hs = ring(h, b.houses, m), ppl = peopleIn(hs, b.people), vis = houseVisited(hs, visits, since);
        const sites = (b.places || []).filter((p) => p.type === 'breeding' && core.hasPoint(p) && core.distance(h, p) <= m);
        const sitesChecked = sites.filter((p) => p.inspected >= since);
        const newNear = laterCases.filter((x) => text(x).includes(vk) && hs.some((y) => y.id === x.houseId));
        const fevers = (b.events || []).filter((x) => /fever/.test(x.syndrome || '') && x.onset >= since && hs.some((y) => y.id === x.houseId));
        const st = steps([
          {id: 'survey', text: `House-to-house fever survey in ${hs.length} houses within ${m} m (${ppl.length} people)`, progress: pct(vis.length, hs.length), done: hs.length > 0 && vis.length >= hs.length},
          {id: 'test', text: sp === 'anopheles' ? 'RDT / blood smear for every fever found; treat positives (radical treatment)' : 'Refer fevers for NS1 / IgM test; watch warning signs', done: vis.length >= hs.length && fevers.every((x) => x.lab), note: fevers.length ? fevers.length + ' fevers found' : ''},
          {id: 'source', text: `Source reduction: ${sites.length} mapped breeding sites in range` + (sites.length ? '' : ' (search the ring for new sites)'), progress: pct(sitesChecked.length, sites.length || 1), done: sites.length ? sitesChecked.length >= sites.length : vis.length >= hs.length},
          {id: 'iec', text: sp === 'aedes' ? 'IEC: weekly dry day, cover containers, full sleeves, repellents' : 'IEC and bed nets (LLIN); check net use', done: vis.length >= hs.length}
        ]);
        const verified = core.daysBetween(since, on) >= 14 && !newNear.length && st[0].done;
        out.push({key: 'vec_' + e.id, kind: 'vector', title: `${vk[0].toUpperCase() + vk.slice(1)} case: house ${h.houseNo}`, since, centre: {lat: h.lat, lon: h.lon}, radius: m, source: {type: 'event', id: e.id},
          houses: hs.map((x) => x.id), people: ppl.map((x) => x.id), steps: st, status: status(st, verified, newNear.length > 0 && core.daysBetween(since, on) > 7), newCases: newNear.length,
          needs: (sp === 'anopheles' ? [{item: 'rdt_malaria', qty: Math.max(10, fevers.length)}, {item: 'llin', qty: Math.ceil(ppl.length / 2)}] : [{item: 'temephos', qty: Math.max(sites.length, Math.ceil(hs.length / 3))}]).concat([{item: 'paracetamol', qty: 10 * Math.max(1, fevers.length)}, {item: 'iec_leaflet', qty: hs.length}]),
          why: `Find hidden cases and the breeding source near a ${vk} case; no new case for 14 days closes the response.`, refs: ['ncvbdc', 'idsp']});
      } else if (WATER.test(t)) {
        const near = ring(h, b.houses, 100);
        const same = (b.houses || []).filter((x) => x.water && x.water === h.water && !near.some((y) => y.id === x.id) && core.hasPoint(x) && core.distance(h, x) <= 1000 && !/Piped into house|Bottled/.test(x.water));
        const hs = near.concat(same), ppl = peopleIn(hs, b.people), vis = houseVisited(hs, visits, since);
        const u5 = ppl.filter((p) => p.dob && core.ageDays(p.dob, on) < 5 * 365.25);
        const waterChecked = (b.places || []).filter((p) => p.type === 'water' && p.inspected >= since && core.hasPoint(p) && core.distance(h, p) <= 1000);
        const newNear = laterCases.filter((x) => WATER.test(text(x)) && hs.some((y) => y.id === x.houseId));
        const st = steps([
          {id: 'case', text: 'ORS + zinc (children) for the case; danger signs; refer if dehydrated', done: (visits || []).some((v) => v.targetId === e.personId && v.date >= since) || (b.moves || []).some((m) => m.type === 'dispense' && m.personId === e.personId && ['ors', 'zinc'].includes(m.itemId) && m.date >= e.onset)},
          {id: 'survey', text: `Search for more cases in ${hs.length} houses (100 m + ${same.length} sharing "${h.water || 'the same source'}")`, progress: pct(vis.length, hs.length), done: hs.length > 0 && vis.length >= hs.length},
          {id: 'water', text: 'Check and test the water source; chlorinate (residual chlorine 0.2 ppm or more at the tap)', done: waterChecked.length > 0},
          {id: 'iec', text: 'Hand-washing with soap, safe storage, boil / chlorine tablets in every house in the ring', done: vis.length >= hs.length}
        ]);
        const verified = core.daysBetween(since, on) >= 14 && !newNear.length && st[2].done;
        out.push({key: 'wat_' + e.id, kind: 'water', title: `${core.syndrome(e.syndrome).label}: house ${h.houseNo}`, since, centre: {lat: h.lat, lon: h.lon}, radius: 100, source: {type: 'event', id: e.id},
          houses: hs.map((x) => x.id), people: ppl.map((x) => x.id), steps: st, status: status(st, verified, newNear.length >= 2), newCases: newNear.length,
          needs: [{item: 'ors', qty: 2 * hs.length}, {item: 'zinc', qty: 14 * Math.max(1, Math.ceil(u5.length / 4))}, {item: 'chlorine_tab', qty: 30 * hs.length}, {item: 'iec_leaflet', qty: hs.length}],
          why: 'A water-borne case may be the first of a cluster from the same source.', refs: ['idsp', 'who_dwq2022']});
      } else if (/tubercul|\btb\b/.test(t)) {
        const ppl = (b.people || []).filter((p) => p.houseId === e.houseId && p.id !== e.personId);
        const screened = ppl.filter((p) => visits.some((v) => v.targetId === p.id && v.date >= since));
        const st = steps([
          {id: 'contacts', text: `Screen ${ppl.length} household contacts (symptoms, chest X-ray where available)`, progress: pct(screened.length, ppl.length), done: ppl.length > 0 && screened.length >= ppl.length},
          {id: 'tpt', text: 'TB preventive treatment for eligible contacts (under 5 and others as per NTEP)', done: false},
          {id: 'nikshay', text: 'Case notified on Ni-kshay; Ni-kshay Poshan Yojana support', done: !!e.notified}
        ]);
        out.push({key: 'tb_' + e.id, kind: 'tb', title: `TB case: house ${h.houseNo}`, since, centre: {lat: h.lat, lon: h.lon}, radius: 0, source: {type: 'event', id: e.id},
          houses: [h.id], people: ppl.map((x) => x.id), steps: st, status: status(st, false, false), needs: [{item: 'sputum_cup', qty: ppl.length}], why: 'Household contacts have the highest TB risk.', refs: ['ntep']});
      }
    }
    return out.sort((a, c) => ({open: 0, stalled: 0, actioned: 1, verified: 2}[a.status] - {open: 0, stalled: 0, actioned: 1, verified: 2}[c.status]) || (a.since < c.since ? 1 : -1));
  }
  /** Sum the supplies needed by open / actioned incidents: {itemId: qty}. */
  function needs(list) {
    const t = {};
    for (const i of list.filter((x) => x.status !== 'verified')) for (const n of i.needs || []) t[n.item] = (t[n.item] || 0) + n.qty;
    return t;
  }
  /** Incidents touching a person or a house (for their pages). */
  const forTarget = (list, type, id) => list.filter((i) => (type === 'house' ? i.houses.includes(id) : i.people.includes(id)) && i.status !== 'verified');
  return {incidents, needs, forTarget, VECTOR};
});
