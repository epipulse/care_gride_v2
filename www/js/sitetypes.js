/* Open-ended map entries: supervisors add their own SITE TYPES (garbage bins, ration shops, toilets, animal sheds, anything)
   with their own fields, problems list and dashboard settings, without changing the code.
   - Fields use the same one-line format as custom forms:  Question | type | options (* = a problem) | why
     types: yesno, select, multi, number, text, date
   - A site type can ask for "distance from houses": each house gets its distance to the nearest site of that type
     (e.g. garbage bin within 100 m), shown on the dashboard and usable in forms and the map.
   - Numeric fields are averaged on the dashboard; write "total" in the options column to total them over the inspections
     of the last 30 days instead (e.g. kg collected).
   - Registered into PLACE_TYPES at start, so adding, inspecting, mapping, alerts and place forms all work as for built-in types. */
(function (root, factory) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const api = isNode ? factory(require('./core.js'), require('./questions.js')) : factory(root.CG.core, root.CG.questions);
  if (isNode) module.exports = api; else { root.CG = root.CG || {}; root.CG.sitetypes = api; }
})(typeof window !== 'undefined' ? window : globalThis, function (core, Q) {
  'use strict';
  const TYPES = ['yesno', 'select', 'multi', 'number', 'text', 'date'];
  const slug = (s) => String(s || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) || 'field';
  /** Parse field lines. Keys come from the question text, so reordering lines keeps old data. */
  function parseFields(lines) {
    const used = {};
    return String(lines || '').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l, i) => {
      const [label, t0, opts, why] = l.split('|').map((x) => (x || '').trim());
      const type = (t0 || 'text').toLowerCase();
      if (!label) throw new Error('Line ' + (i + 1) + ': the question text is missing');
      if (!TYPES.includes(type)) throw new Error('Line ' + (i + 1) + ': unknown type "' + t0 + '" (use ' + TYPES.join(', ') + ')');
      const agg = type === 'number' && /total|sum/i.test(opts || '') ? 'total' : 'average';
      let options = type === 'number' ? null : type === 'yesno' ? (opts ? opts.split(',') : ['Yes', 'No']) : opts ? opts.split(',') : null;
      if ((type === 'select' || type === 'multi') && !(options && options.length)) throw new Error('Line ' + (i + 1) + ': options are needed');
      const risky = (options || []).map((o) => o.trim()).filter((o) => o.endsWith('*')).map((o) => o.replace(/\*$/, '').trim());
      options = options && options.map((o) => o.trim().replace(/\*$/, '').trim());
      let key = slug(label); used[key] = (used[key] || 0) + 1; if (used[key] > 1) key += '_' + used[key];
      return {key, label, type: type === 'yesno' ? 'select' : type, options, risky, agg, why: why || 'Added by a supervisor.', refs: []};
    });
  }
  const parseList = (s) => String(s || '').split(/\r?\n|,/).map((x) => x.trim()).filter(Boolean);
  /** Build a PLACE_TYPES entry from a stored definition. */
  function build(def) {
    const fields = parseFields(def.lines);
    return {label: def.label, icon: def.icon || '📍', colour: def.colour || '#4A6B8A', refs: [], custom: true, defId: def.id,
      why: def.why || 'Site type added by a supervisor.', fields, checks: parseList(def.checks),
      houseDistance: !!def.houseDistance, nearMax: +def.nearMax || 100,
      risky: (p) => core.hasChecks(p) || fields.some((f) => f.risky.length && [].concat((p.fields || {})[f.key] || []).some((x) => f.risky.includes(x)))};
  }
  const typeKey = (def) => 'x_' + (def.key || slug(def.label));
  /** Add / refresh custom types in PLACE_TYPES (built-in types are never replaced). */
  function register(defs) {
    for (const k of Object.keys(Q.PLACE_TYPES)) if (Q.PLACE_TYPES[k].custom) delete Q.PLACE_TYPES[k];
    for (const d of (defs || []).filter((x) => !x.deleted && x.status !== 'archived')) {
      try { Q.PLACE_TYPES[typeKey(d)] = build(d); } catch (e) { /* a broken definition is skipped; the editor shows the error */ }
    }
  }
  /** Ready-made templates (edit before saving). */
  const PRESETS = [
    {key: 'garbage_bin', label: 'Garbage bin / collection point', icon: '🗑', colour: '#6B5B3E', houseDistance: true, nearMax: 100,
      why: 'Where waste is collected. Distance from houses and how regularly and how much is collected show whether waste ends up in drains and open plots (flies, rats, mosquitoes, burning).',
      lines: ['Bin type | select | Community bin, Twin bins (wet / dry), Collection point (no bin), Open dump* | Separate wet and dry bins allow composting and recycling.',
        'Capacity (litres) | number | | Bin size, to compare with what the area produces.',
        'Collection frequency | select | Daily, Every 2-3 days, Weekly, Irregular* | Irregular collection lets waste overflow.',
        'Amount collected at this pickup (kg) | number | total | Tracks how much waste the area produces over time (totalled on the dashboard).',
        'Collected by | select | Panchayat / municipality, Private contractor, Self-help group, Nobody* | Who to contact when collection fails.',
        'Condition | select | Good, Overflowing*, Broken / no lid*, Burning nearby* | Overflow breeds flies, rats and mosquitoes; burning causes smoke exposure.'].join('\n'),
      checks: 'Waste scattered around\nAnimals feeding on waste\nWater collecting in waste (mosquitoes)\nWaste being burnt'},
    {key: 'ration_shop', label: 'Ration shop (PDS fair price shop)', icon: '🌾', colour: '#8A6D1F', houseDistance: true, nearMax: 1000,
      why: 'Food availability: whether the PDS shop opens, has stock, and how far families walk. Links to diet and anaemia findings.',
      lines: ['Open on the day of visit | yesno | Yes, No* | Closed shops mean families miss their ration.',
        'Days open in a week | number | | Regular opening is part of the Targeted PDS rules.',
        'Items available today | multi | Rice, Wheat, Fortified rice, Millets, Pulses, Sugar, Kerosene | Fortified rice and millets add iron and fibre.',
        'Stock-out of any entitled item | yesno | Yes*, No | Stock-outs push families to buy at market prices.',
        'Card holders attached | number | | Shows the load on the shop.',
        'Biometric / ePoS problems reported | yesno | Yes*, No | Authentication failures exclude people.'].join('\n'),
      checks: 'Grain stored on the floor / damp\nPests seen\nNo display of entitlements and stock'},
    {key: 'veg_market', label: 'Vegetable / fruit / fish seller', icon: '🥬', colour: '#2E7D4F', houseDistance: true, nearMax: 500,
      why: 'Food availability: whether fresh vegetables, fruit and animal foods can be bought nearby (dietary diversity).',
      lines: ['Kind | select | Shop, Weekly market, Cart / hawker, Kitchen garden (community) | Weekly markets matter where there is no shop.',
        'Days a week available | number | | Fresh food needs regular access.',
        'Food groups sold | multi | Green leafy vegetables, Other vegetables, Fruits, Pulses, Eggs, Fish, Meat / chicken, Milk | Matches the dietary-diversity food groups.',
        'Prices compared with last visit | select | Same, Higher, Much higher* | Price rises reduce diet diversity first.'].join('\n'),
      checks: 'Food not covered (flies)\nNo hand-washing for sellers\nDrainage / waste next to food'},
    {key: 'toilet_complex', label: 'Community toilet / sanitary complex', icon: '🚻', colour: '#3E6B8A', houseDistance: true, nearMax: 250,
      why: 'Where households without toilets go. Distance, water and upkeep decide whether people use it or go in the open.',
      lines: ['In use | yesno | Yes, No* | An unused complex means open defecation continues.',
        'Seats (men / women) | text | | Enough seats, separate for women.',
        'Water available | yesno | Yes, No* | Without water toilets get dirty and abandoned.',
        'Cleaned | select | Daily, Weekly, Rarely* | Cleanliness drives use.',
        'Lighting at night | yesno | Yes, No* | Safety for women and girls.'].join('\n'),
      checks: 'Faeces around\nBroken doors / no latch\nNo hand-washing with soap'},
    {key: 'animal_shed', label: 'Animal / poultry shed', icon: '🐄', colour: '#7A5230', houseDistance: true, nearMax: 50,
      why: 'Animals near houses bring zoonoses (leptospirosis, scrub typhus, avian flu), flies and Culex / JE risk from pigs.',
      lines: ['Animals | multi | Cattle, Buffalo, Goats, Pigs*, Poultry, Dogs | Pigs near houses raise Japanese encephalitis risk.',
        'Number of animals | number | | Size of the exposure.',
        'Dung handling | select | Biogas / compost pit, Heap, Into drain* | Dung in drains blocks them and breeds flies.',
        'Sick or dead animals recently | yesno | Yes*, No | Report to the veterinary officer (One Health).'].join('\n'),
      checks: 'Inside or attached to the house\nStagnant water / mud\nDead animals not disposed'}
  ];
  /** Dashboard for one custom type within a grid bundle. */
  function dashboard(typeKeyName, b, on, days) {
    on = on || core.today(); days = days || 30;
    const T = Q.PLACE_TYPES[typeKeyName];
    if (!T) return null;
    const sites = (b.places || []).filter((p) => p.type === typeKeyName);
    const open = sites.filter((p) => p.status !== 'closed');
    const since = core.addDays(on, -days);
    const insp = (b.visits || []).filter((v) => v.fields && sites.some((s) => s.id === v.targetId));
    const nums = T.fields.filter((f) => f.type === 'number').map((f) => {
      const recent = insp.filter((v) => v.date >= since && v.fields[f.key] !== '' && v.fields[f.key] != null).map((v) => +v.fields[f.key]).filter((x) => !isNaN(x));
      const current = open.map((p) => +(p.fields || {})[f.key]).filter((x) => !isNaN(x) && x !== 0);
      return {key: f.key, label: f.label, agg: f.agg, sumRecent: recent.reduce((s, x) => s + x, 0), readings: recent.length, mean: current.length ? Math.round((current.reduce((s, x) => s + x, 0) / current.length) * 10) / 10 : null};
    });
    const cats = T.fields.filter((f) => f.type === 'select' || f.type === 'multi').map((f) => {
      const c = {};
      for (const p of open) for (const x of [].concat((p.fields || {})[f.key] || [])) c[x] = (c[x] || 0) + 1;
      return {key: f.key, label: f.label, counts: Object.entries(c).sort((a, c2) => c2[1] - a[1]), risky: f.risky};
    });
    let houses = null;
    if (T.houseDistance) {
      const pts = open.filter(core.hasPoint);
      const hs = (b.houses || []).filter(core.hasPoint).map((h) => ({house: h, d: pts.length ? Math.min(...pts.map((s) => core.distance(h, s))) : Infinity}));
      const ds = hs.map((x) => x.d).filter((d) => d < Infinity).sort((a, c) => a - c);
      houses = {limit: T.nearMax, total: hs.length, within: hs.filter((x) => x.d <= T.nearMax).length, median: ds.length ? Math.round(ds[Math.floor(ds.length / 2)]) : null,
        far: hs.filter((x) => x.d > T.nearMax).sort((a, c) => c.d - a.d).map((x) => ({id: x.house.id, houseNo: x.house.houseNo, d: x.d < Infinity ? Math.round(x.d) : null}))};
    }
    return {type: typeKeyName, label: T.label, icon: T.icon, sites: sites.length, open: open.length, needAction: open.filter((p) => core.placeRisky(p)).length,
      inspectedRecent: new Set(insp.filter((v) => v.date >= since).map((v) => v.targetId)).size, numbers: nums, categories: cats, houses};
  }
  /** Distance from a house to the nearest open site of each custom type that asks for it: {typeKey: metres}. */
  function houseDistances(house, places) {
    const out = {};
    if (!core.hasPoint(house)) return out;
    for (const [k, T] of Object.entries(Q.PLACE_TYPES).filter(([, t]) => t.houseDistance)) {
      const s = (places || []).filter((p) => p.type === k && p.status !== 'closed' && core.hasPoint(p));
      if (s.length) out[k] = Math.round(Math.min(...s.map((p) => core.distance(house, p))));
    }
    return out;
  }
  return {parseFields, build, register, typeKey, slug, PRESETS, dashboard, houseDistances};
});
