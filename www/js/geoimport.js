/* Building footprints for pre-enumeration (Reveal-style "structures to visit").
   Source: Google Open Buildings (https://sites.research.google/open-buildings/), free under CC BY 4.0
   (+ ODbL for some areas). It covers India: each row is one building detected from satellite imagery:
     latitude, longitude, area_in_meters, confidence, geometry (WKT polygon), full_plus_code
   The country files are huge: clip to your villages first (scripts/clip-buildings.js or Google Earth Engine),
   then import the small file per grid. GeoJSON footprints (QGIS, OpenStreetMap exports) also work.
   Footprints are only a starting point: a building can be a shed, school or empty; the worker confirms each. */
(function (root, factory) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const api = factory(isNode ? require('./core.js') : root.CG.core);
  if (isNode) module.exports = api; else { root.CG = root.CG || {}; root.CG.geoimport = api; }
})(typeof window !== 'undefined' ? window : globalThis, function (core) {
  'use strict';
  /** Split one CSV line, honouring quotes (WKT geometry contains commas). */
  function splitCsv(line) {
    const out = []; let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true; else if (c === ',') { out.push(cur); cur = ''; } else cur += c;
    }
    out.push(cur);
    return out;
  }
  /** WKT POLYGON((lon lat, ...)) -> [[lat, lon], ...] rounded to ~10 cm, outer ring only. */
  function wktRing(wkt) {
    const m = /\(\(([^()]+)\)/.exec(wkt || '');
    if (!m) return null;
    return m[1].split(',').map((p) => { const [x, y] = p.trim().split(/\s+/).map(Number); return [Math.round(y * 1e6) / 1e6, Math.round(x * 1e6) / 1e6]; });
  }
  /** Google Open Buildings CSV text -> buildings. */
  function parseOpenBuildings(text) {
    const lines = String(text).split(/\r?\n/).filter((l) => l.trim());
    if (!lines.length) return [];
    const head = splitCsv(lines[0]).map((h) => h.trim().toLowerCase());
    const ix = (n) => head.indexOf(n);
    const iLat = ix('latitude'), iLon = ix('longitude'), iA = ix('area_in_meters'), iC = ix('confidence'), iG = ix('geometry'), iP = ix('full_plus_code');
    if (iLat < 0 || iLon < 0) throw new Error('Not an Open Buildings file: it needs latitude and longitude columns.');
    return lines.slice(1).map((l) => {
      const c = splitCsv(l);
      return {lat: +c[iLat], lon: +c[iLon], areaM2: iA >= 0 ? Math.round(+c[iA] * 10) / 10 : null, conf: iC >= 0 ? +c[iC] : null, ring: iG >= 0 ? wktRing(c[iG]) : null, plus: iP >= 0 ? c[iP] : ''};
    }).filter(core.hasPoint);
  }
  /** Polygon area in m² (small polygons, equirectangular). ring = [[lat, lon]...] */
  function ringArea(ring) {
    if (!ring || ring.length < 3) return null;
    const lat0 = ring[0][0] * Math.PI / 180, k = 111320;
    let s = 0;
    for (let i = 0; i < ring.length; i++) {
      const [a1, o1] = ring[i], [a2, o2] = ring[(i + 1) % ring.length];
      s += (o1 * k * Math.cos(lat0)) * (a2 * k) - (o2 * k * Math.cos(lat0)) * (a1 * k);
    }
    return Math.abs(s / 2);
  }
  /** GeoJSON polygons or points -> buildings. */
  function parseGeoJSON(obj) {
    const feats = obj && obj.type === 'FeatureCollection' ? obj.features : [];
    return feats.map((f) => {
      const g = f.geometry || {}, pr = f.properties || {};
      if (g.type === 'Point') return {lat: g.coordinates[1], lon: g.coordinates[0], areaM2: pr.area_in_meters || null, conf: pr.confidence ?? null, ring: null, plus: pr.full_plus_code || ''};
      const ring = g.type === 'Polygon' ? g.coordinates[0] : g.type === 'MultiPolygon' ? g.coordinates[0][0] : null;
      if (!ring) return null;
      const rr = ring.map(([x, y]) => [Math.round(y * 1e6) / 1e6, Math.round(x * 1e6) / 1e6]);
      const c = core.centre(rr.map(([lat, lon]) => ({lat, lon})));
      return {lat: Math.round(c.lat * 1e6) / 1e6, lon: Math.round(c.lon * 1e6) / 1e6, areaM2: pr.area_in_meters || Math.round(ringArea(rr) * 10) / 10, conf: pr.confidence ?? null, ring: rr, plus: pr.full_plus_code || ''};
    }).filter((b) => b && core.hasPoint(b));
  }
  /** Keep buildings near the grid: within `metres` of the centre, confidence >= minConf, area >= minArea m². */
  function nearGrid(list, centre, metres, minConf, minArea) {
    return list.filter((b) => core.distance(centre, b) <= (metres || 600) && (b.conf == null || b.conf >= (minConf ?? 0.7)) && (b.areaM2 == null || b.areaM2 >= (minArea ?? 15)));
  }
  const sqft = (m2) => (m2 ? Math.round(m2 * 10.7639) : '');

  /* ---------- GPS checks ---------- */
  /** Warnings for a new house point: weak accuracy, far from the grid, too close to another house. */
  function gpsWarnings(point, gridCentre, otherHouses) {
    const w = [];
    if (!core.hasPoint(point)) return w;
    if (point.acc > 20) w.push('GPS accuracy is weak (±' + point.acc + ' m). Retake it outside, away from walls.');
    const far = core.distance(gridCentre, point);
    if (Number.isFinite(far) && far > 1500) w.push('This point is ' + core.distanceText(far) + ' from the grid centre. Is it the right grid?');
    const near = core.within(point, otherHouses || [], 3)[0];
    if (near) w.push('Another house (No. ' + near.houseNo + ') is within 3 m. Same house entered twice?');
    return w;
  }
  return {splitCsv, wktRing, parseOpenBuildings, parseGeoJSON, ringArea, nearGrid, sqft, gpsWarnings};
});
