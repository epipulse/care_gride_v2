/* Grid boundaries and map layers: point in polygon, area, overlaps, which grid a point is in, GeoJSON boundaries,
   and roads, water bodies and building outlines from OpenStreetMap (Overpass API; data © OpenStreetMap contributors, ODbL).
   Rings are [[lat, lon], ...] (not closed). Works in the browser and in Node. */
(function (root, factory) {
  const m = factory(root.CG && root.CG.core ? root.CG.core : (typeof require === 'function' ? require('./core.js') : null));
  if (typeof module === 'object' && module.exports) module.exports = m;
  else { root.CG = root.CG || {}; root.CG.boundary = m; }
})(typeof self !== 'undefined' ? self : this, function (core) {
  'use strict';
  const R = 6371008.8, rad = (d) => (d * Math.PI) / 180;
  const ok = (ring) => Array.isArray(ring) && ring.length >= 3;
  const r6 = (x) => Math.round(x * 1e6) / 1e6;

  /** Is the point inside the ring? (ray casting; fine at grid scale) */
  function inside(pt, ring) {
    if (!ok(ring) || !pt || !Number.isFinite(+pt.lat) || !Number.isFinite(+pt.lon)) return false;
    const y = +pt.lat, x = +pt.lon; let c = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [yi, xi] = ring[i], [yj, xj] = ring[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  /** Local metres (x east, y north) around the ring's first point. */
  const proj = (ring) => { const lat0 = rad(ring[0][0]), k = Math.cos(lat0); return ring.map(([la, lo]) => [rad(lo - ring[0][1]) * R * k, rad(la - ring[0][0]) * R]); };
  /** Area in square metres. */
  function area(ring) {
    if (!ok(ring)) return 0;
    const p = proj(ring); let s = 0;
    for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; s += x1 * y2 - x2 * y1; }
    return Math.abs(s) / 2;
  }
  function perimeter(ring) {
    if (!ok(ring)) return 0;
    let s = 0; for (let i = 0; i < ring.length; i++) s += core.distance({lat: ring[i][0], lon: ring[i][1]}, {lat: ring[(i + 1) % ring.length][0], lon: ring[(i + 1) % ring.length][1]});
    return s;
  }
  function centroid(ring) { return ok(ring) ? {lat: r6(ring.reduce((s, p) => s + p[0], 0) / ring.length), lon: r6(ring.reduce((s, p) => s + p[1], 0) / ring.length)} : null; }
  const cross = (a, b, c) => (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
  function segHit(p1, p2, p3, p4) {
    const d1 = cross(p3, p4, p1), d2 = cross(p3, p4, p2), d3 = cross(p1, p2, p3), d4 = cross(p1, p2, p4);
    return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
  }
  /** Do two boundaries overlap? (a corner inside the other, or edges crossing) */
  function overlaps(a, b) {
    if (!ok(a) || !ok(b)) return false;
    const pt = ([lat, lon]) => ({lat, lon});
    if (a.some((p) => inside(pt(p), b)) || b.some((p) => inside(pt(p), a))) return true;
    for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) if (segHit(a[i], a[(i + 1) % a.length], b[j], b[(j + 1) % b.length])) return true;
    return false;
  }
  /** Do the edges of a ring cross each other (a bow-tie drawn by mistake)? */
  function selfCrossing(ring) {
    if (!ok(ring) || ring.length < 4) return false;
    const n = ring.length;
    for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (i === 0 && j === n - 1) continue; if (segHit(ring[i], ring[(i + 1) % n], ring[j], ring[(j + 1) % n])) return true; }
    return false;
  }
  /** Which grid is this point in? The smallest boundary that holds it; otherwise the nearest grid centre (inside: false). */
  function gridOf(pt, grids) {
    const gs = (grids || []).filter((g) => !g.deleted);
    const hit = gs.filter((g) => inside(pt, g.boundary)).sort((a, b) => area(a.boundary) - area(b.boundary))[0];
    if (hit) return {grid: hit, inside: true};
    const near = gs.filter((g) => core.hasPoint(g.centre)).sort((a, b) => core.distance(pt, a.centre) - core.distance(pt, b.centre))[0];
    return {grid: near || gs[0] || null, inside: false};
  }
  /** Bounding box [south, west, north, east] of a ring, or of a circle round a centre, with padding in metres. */
  function bbox(ring, centre, pad) {
    const m = pad || 0;
    let s, w, n, e;
    if (ok(ring)) { s = Math.min(...ring.map((p) => p[0])); n = Math.max(...ring.map((p) => p[0])); w = Math.min(...ring.map((p) => p[1])); e = Math.max(...ring.map((p) => p[1])); }
    else { s = n = centre.lat; w = e = centre.lon; }
    const dLat = m / 111320, dLon = m / (111320 * Math.cos(rad((s + n) / 2)));
    return [r6(s - dLat), r6(w - dLon), r6(n + dLat), r6(e + dLon)];
  }

  /** Polygons from a GeoJSON file (QGIS, Google My Maps export, survey): [{ring, props}] */
  function fromGeoJSON(obj) {
    const feats = obj && obj.type === 'FeatureCollection' ? obj.features : obj && obj.type === 'Feature' ? [obj] : [];
    return feats.map((f) => {
      const g = f.geometry || {};
      const ring = g.type === 'Polygon' ? g.coordinates[0] : g.type === 'MultiPolygon' ? g.coordinates[0][0] : null;
      if (!ring) return null;
      const rr = ring.map(([x, y]) => [r6(y), r6(x)]);
      if (rr.length > 1 && rr[0][0] === rr[rr.length - 1][0] && rr[0][1] === rr[rr.length - 1][1]) rr.pop();
      return ok(rr) ? {ring: rr, props: f.properties || {}} : null;
    }).filter(Boolean);
  }
  /** Which grid a GeoJSON polygon is meant for, by a code / grid / name property. */
  function matchGrid(props, grids) {
    const vals = ['code', 'grid', 'grid_code', 'GRID_CODE', 'Grid', 'Code', 'name', 'Name'].map((k) => props && props[k]).filter(Boolean).map((v) => String(v).trim().toUpperCase());
    return (grids || []).find((g) => vals.includes(String(g.code || '').toUpperCase())) || null;
  }
  /** A grid boundary as GeoJSON (closed ring, lon-lat order). */
  const toGeoJSON = (g) => ({type: 'Feature', geometry: {type: 'Polygon', coordinates: [g.boundary.concat([g.boundary[0]]).map(([la, lo]) => [lo, la])]}, properties: {layer: 'grid', code: g.code, name: g.name || '', areaM2: Math.round(area(g.boundary))}});

  /* ---------- OpenStreetMap layers (Overpass API) ---------- */
  const OVERPASS = 'https://overpass-api.de/api/interpreter';
  const OVERPASS_SERVERS = [OVERPASS, 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
  /** Ask the Overpass servers in turn (the main one twice), keep the first proper answer. fetchFn is fetch. */
  async function overpass(query, fetchFn, wait) {
    const tries = [OVERPASS_SERVERS[0], OVERPASS_SERVERS[1], OVERPASS_SERVERS[2], OVERPASS_SERVERS[0]];
    let last = '';
    for (let i = 0; i < tries.length; i++) {
      try {
        const r = await fetchFn(tries[i], Object.assign({method: 'POST', headers: {'Content-Type': 'application/x-www-form-urlencoded'}, body: 'data=' + encodeURIComponent(query)}, typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? {signal: AbortSignal.timeout(70000)} : {}));
        const t = await r.text();
        if (r.ok && t.trim().startsWith('{')) return JSON.parse(t);
        last = r.status === 429 ? 'too many requests' : 'answered ' + r.status;
      } catch (e) { last = e.message; }
      if (i < tries.length - 1 && wait) await new Promise((z) => setTimeout(z, wait));
    }
    throw new Error('The OpenStreetMap service is busy (' + last + '). Try again in a few minutes.');
  }
  /** Overpass query for roads, water and buildings in a box. */
  function overpassQuery(b, what) {
    const box = b.join(','), w = what || ['roads', 'water', 'buildings'];
    const parts = [];
    if (w.includes('roads')) parts.push(`way["highway"](${box});`);
    if (w.includes('water')) parts.push(`way["natural"="water"](${box});`, `way["waterway"](${box});`, `way["landuse"~"reservoir|basin"](${box});`, `relation["natural"="water"](${box});`);
    if (w.includes('buildings')) parts.push(`way["building"](${box});`);
    return `[out:json][timeout:60];(${parts.join('')});out geom 4000;`;
  }
  const ROAD_RANK = {motorway: 1, trunk: 1, primary: 1, secondary: 2, tertiary: 2, unclassified: 3, residential: 3, living_street: 3, service: 4, track: 4, path: 5, footway: 5, pedestrian: 5, steps: 5};
  /** Split an Overpass answer into roads (lines), water (areas or lines) and buildings (areas). */
  function parseOverpass(json) {
    const out = {roads: [], water: [], buildings: []};
    const line = (geom) => (geom || []).map((p) => [r6(p.lat), r6(p.lon)]);
    const closed = (l) => l.length > 3 && l[0][0] === l[l.length - 1][0] && l[0][1] === l[l.length - 1][1];
    for (const el of (json && json.elements) || []) {
      const t = el.tags || {};
      const geoms = el.type === 'way' ? [el.geometry] : el.type === 'relation' ? (el.members || []).filter((m) => m.role === 'outer' && m.geometry).map((m) => m.geometry) : [];
      for (const gm of geoms) {
        const l = line(gm); if (l.length < 2) continue;
        if (t.building) { if (closed(l)) out.buildings.push({osmId: el.id, ring: l.slice(0, -1), kind: t.building}); }
        else if (t.highway) out.roads.push({osmId: el.id, line: l, kind: t.highway, rank: ROAD_RANK[t.highway] || 4, name: t.name || ''});
        else out.water.push(closed(l) ? {osmId: el.id, ring: l.slice(0, -1), kind: t.water || t.natural || t.landuse || 'water', name: t.name || ''} : {osmId: el.id, line: l, kind: t.waterway || 'waterway', name: t.name || ''});
      }
    }
    return out;
  }

  /** Match houses to the building outline they stand in (or the nearest within maxM metres). Returns [{houseId, buildingId}]. */
  function matchHouses(houses, buildings, maxM) {
    const free = (buildings || []).filter((b) => !b.deleted && !b.houseId && ok(b.ring));
    const used = new Set(), res = [];
    for (const h of (houses || []).filter((x) => core.hasPoint(x) && !(buildings || []).some((b) => b.houseId === x.id))) {
      let best = free.find((b) => !used.has(b.id) && inside(h, b.ring));
      if (!best) best = free.filter((b) => !used.has(b.id)).map((b) => ({b, d: core.distance(h, b)})).filter((x) => x.d <= (maxM ?? 10)).sort((a, c) => a.d - c.d).map((x) => x.b)[0];
      if (best) { used.add(best.id); res.push({houseId: h.id, buildingId: best.id}); }
    }
    return res;
  }

  return {OVERPASS_SERVERS, overpass, inside, area, perimeter, centroid, overlaps, selfCrossing, gridOf, bbox, fromGeoJSON, matchGrid, toGeoJSON, OVERPASS, overpassQuery, parseOverpass, matchHouses};
});
