/* Exports: CSV tables (Excel, R, Stata), GeoJSON (QGIS, maps) and a grid-week training table for AI models.
   Names and phone numbers are left out of GeoJSON and of the training table (data minimisation). */
(function (root, factory) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const api = isNode ? factory(require('./core.js'), require('./surveillance.js')) : factory(root.CG.core, root.CG.surveillance);
  if (isNode) module.exports = api; else { root.CG = root.CG || {}; root.CG.exporter = api; }
})(typeof window !== 'undefined' ? window : globalThis, function (core, surv) {
  'use strict';
  const cell = (v) => {
    if (v == null) return '';
    if (Array.isArray(v)) v = v.join('; ');
    else if (typeof v === 'object') v = JSON.stringify(v);
    const s = String(v);
    return /[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? '"' + (/^[=+\-@]/.test(s) ? "'" : '') + s.replace(/"/g, '""') + '"' : s;
  };
  /** CSV with a header row. Nested objects (fields) are flattened one level: fields.kind. */
  function csv(rows) {
    const flat = rows.map((r) => {
      const o = {};
      for (const [k, v] of Object.entries(r)) {
        if (k === 'col') continue;
        if (v && typeof v === 'object' && !Array.isArray(v)) for (const [k2, v2] of Object.entries(v)) o[k + '.' + k2] = v2;
        else o[k] = v;
      }
      return o;
    });
    const cols = [...new Set(flat.flatMap((r) => Object.keys(r)))];
    return [cols.join(',')].concat(flat.map((r) => cols.map((c) => cell(r[c])).join(','))).join('\r\n');
  }
  /** GeoJSON of a grid: houses, places, facilities, cases (no names). */
  function geojson(b) {
    const f = [];
    const pt = (o, props) => core.hasPoint(o) && f.push({type: 'Feature', geometry: {type: 'Point', coordinates: [+o.lon, +o.lat]}, properties: props});
    for (const h of b.houses || []) pt(h, {layer: 'house', id: h.id, grid: h.gridId, houseNo: h.houseNo, houseType: h.houseType, water: h.water, toilet: h.toilet, containersWet: h.containersWet, containersPositive: h.containersPositive});
    for (const p of b.places || []) pt(p, {layer: 'place', id: p.id, grid: p.gridId, type: p.type, name: p.name, risky: core.placeRisky(p), status: p.status || 'open', inspected: p.inspected});
    for (const x of b.facilities || []) pt(x, {layer: 'facility', id: x.id, name: x.name, level: x.level, services: (x.services || []).join('; ')});
    const hh = Object.fromEntries((b.houses || []).map((h) => [h.id, h]));
    for (const e of b.events || []) pt(hh[e.houseId] || {}, {layer: 'case', id: e.id, grid: e.gridId, syndrome: e.syndrome, onset: e.onset, lab: e.lab || ''});
    for (const g of [].concat(b.grids || (b.grid ? [b.grid] : []))) if (g && Array.isArray(g.boundary) && g.boundary.length >= 3) f.push({type: 'Feature', geometry: {type: 'Polygon', coordinates: [g.boundary.concat([g.boundary[0]]).map(([la, lo]) => [lo, la])]}, properties: {layer: 'grid', code: g.code, name: g.name || ''}});
    return {type: 'FeatureCollection', features: f};
  }
  /** Monday of the week of a date. */
  const weekStart = (d) => { const x = core.parseDate(d); const w = (x.getDay() + 6) % 7; return core.addDays(core.isoDate(x), -w); };

  /** One row per grid per week: features known by the end of the week, and the next week's case counts (labels).
      This is the table a model (e.g. gradient boosting, or a Poisson/negative-binomial baseline) is trained on. */
  function trainingRows(grids, all, from, to) {
    const rows = [];
    for (const g of grids) {
      const b = {grid: g, env: (all.envs || []).find((e) => e.gridId === g.id) || {}};
      for (const k of ['houses', 'people', 'places', 'events', 'visits']) b[k] = (all[k] || []).filter((r) => r.gridId === g.id);
      for (let w = weekStart(from); w <= to; w = core.addDays(w, 7)) {
        const end = core.addDays(w, 6), next = core.addDays(w, 7);
        const count = (grp, a, z) => b.events.filter((e) => core.syndrome(e.syndrome).group === grp && e.onset >= a && e.onset <= z).length;
        const surveys = b.visits.filter((v) => v.ento && v.date <= end).map((v) => ({entoDate: v.date, containersWet: v.ento.wet, containersPositive: v.ento.positive, houseId: v.targetId}));
        const latest = Object.values(surveys.reduce((m, s) => { if (!m[s.houseId] || m[s.houseId].entoDate < s.entoDate) m[s.houseId] = s; return m; }, {}));
        const ix = surv.entoIndices(latest, end);
        rows.push({
          grid: g.code, week: w,
          houses: b.houses.filter((h) => (h.createdAt || '').slice(0, 10) <= end).length,
          HI: ix.HI, BI: ix.BI, CI: ix.CI, entoHouses: ix.houses,
          fever: count('fever', w, end), diarrhoea: count('diarrhoea', w, end), ari: count('ari', w, end), jaundice: count('jaundice', w, end),
          fever_prev: count('fever', core.addDays(w, -7), core.addDays(w, -1)),
          riskyPlaces: b.places.filter(core.placeRisky).length,
          breedingOpen: b.places.filter((p) => p.type === 'breeding' && core.placeRisky(p)).length,
          strayDogs: b.env.strayDogs || '', ponds: b.env.ponds || '', waterlogging: b.env.waterlogging || '', openDrainsMetres: b.env.openDrainsMetres || '',
          month: core.parseDate(w).getMonth() + 1,
          y_fever_next: count('fever', next, core.addDays(next, 6)), y_diarrhoea_next: count('diarrhoea', next, core.addDays(next, 6))
        });
      }
    }
    return rows;
  }
  return {csv, geojson, trainingRows, weekStart};
});
