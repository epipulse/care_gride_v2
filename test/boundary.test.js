'use strict';
const test = require('node:test');
const assert = require('node:assert');
const BD = require('../www/js/boundary.js');

// a square about 111 m x 107 m near Nuthakki
const sq = [[16.3630, 80.5560], [16.3640, 80.5560], [16.3640, 80.5570], [16.3630, 80.5570]];
const sq2 = sq.map(([a, o]) => [a, o + 0.0010]); // the next square east, sharing an edge
const far = sq.map(([a, o]) => [a + 0.01, o]);

test('inside, area, perimeter, self-crossing', () => {
  assert.ok(BD.inside({lat: 16.3635, lon: 80.5565}, sq));
  assert.ok(!BD.inside({lat: 16.3645, lon: 80.5565}, sq));
  const a = BD.area(sq);
  assert.ok(a > 11000 && a < 12500, 'about 1.2 ha: ' + a);
  assert.ok(BD.perimeter(sq) > 420 && BD.perimeter(sq) < 450);
  assert.ok(BD.selfCrossing([sq[0], sq[2], sq[1], sq[3]]), 'a bow-tie');
  assert.ok(!BD.selfCrossing(sq));
});

test('overlaps and which grid a point is in', () => {
  const shifted = sq.map(([a, o]) => [a + 0.0005, o + 0.0005]);
  assert.ok(BD.overlaps(sq, shifted));
  assert.ok(!BD.overlaps(sq, far));
  const grids = [{id: 'g1', code: 'A', boundary: sq, centre: {lat: 16.3635, lon: 80.5565}}, {id: 'g2', code: 'B', boundary: sq2, centre: {lat: 16.3635, lon: 80.5575}}, {id: 'g3', code: 'C', centre: {lat: 16.40, lon: 80.60}}];
  assert.deepStrictEqual(BD.gridOf({lat: 16.3635, lon: 80.5576}, grids), {grid: grids[1], inside: true});
  const r = BD.gridOf({lat: 16.399, lon: 80.599}, grids);
  assert.strictEqual(r.grid.id, 'g3'); assert.strictEqual(r.inside, false, 'outside every boundary: nearest centre');
});

test('GeoJSON boundaries matched by code; round trip', () => {
  const fc = {type: 'FeatureCollection', features: [BD.toGeoJSON({code: 'NU-G01', boundary: sq}), {type: 'Feature', properties: {name: 'x'}, geometry: {type: 'Point', coordinates: [80, 16]}}]};
  const p = BD.fromGeoJSON(fc);
  assert.strictEqual(p.length, 1);
  assert.deepStrictEqual(p[0].ring, sq, 'closing point dropped, lat-lon order back');
  assert.strictEqual(BD.matchGrid(p[0].props, [{id: 'g', code: 'nu-g01'}]).id, 'g');
});

test('OpenStreetMap answer split into roads, water and buildings; houses matched to outlines', () => {
  const ring = [[16.36, 80.55], [16.3601, 80.55], [16.3601, 80.5501], [16.36, 80.5501], [16.36, 80.55]].map(([lat, lon]) => ({lat, lon}));
  const o = BD.parseOverpass({elements: [
    {type: 'way', id: 1, tags: {highway: 'residential', name: 'Temple Street'}, geometry: [{lat: 16.36, lon: 80.55}, {lat: 16.361, lon: 80.551}]},
    {type: 'way', id: 2, tags: {natural: 'water'}, geometry: ring},
    {type: 'way', id: 3, tags: {waterway: 'canal'}, geometry: [{lat: 16.36, lon: 80.55}, {lat: 16.37, lon: 80.55}]},
    {type: 'way', id: 4, tags: {building: 'house'}, geometry: ring}]});
  assert.strictEqual(o.roads.length, 1); assert.strictEqual(o.roads[0].rank, 3);
  assert.strictEqual(o.water.length, 2); assert.ok(o.water[0].ring && o.water[1].line);
  assert.strictEqual(o.buildings.length, 1); assert.strictEqual(o.buildings[0].ring.length, 4);
  assert.ok(BD.overpassQuery([16, 80, 16.1, 80.1]).includes('way["highway"](16,80,16.1,80.1)'));
  const bld = [{id: 'b1', ring: sq}, {id: 'b2', ring: far}];
  const m = BD.matchHouses([{id: 'h1', lat: 16.3635, lon: 80.5565}, {id: 'h2', lat: 16.5, lon: 80.9}], bld, 10);
  assert.deepStrictEqual(m, [{houseId: 'h1', buildingId: 'b1'}]);
});

test('Overpass: falls back to the next server when one is busy or answers with an error page', async () => {
  const calls = [];
  const fake = async (u) => { calls.push(u); return calls.length < 3 ? {ok: calls.length === 2, status: calls.length === 1 ? 502 : 200, text: async () => (calls.length === 2 ? '<?xml error page' : 'busy')} : {ok: true, status: 200, text: async () => '{"elements":[]}'}; };
  const j = await BD.overpass('q', fake, 0);
  assert.deepStrictEqual(j, {elements: []});
  assert.strictEqual(calls.length, 3);
  await assert.rejects(BD.overpass('q', async () => ({ok: false, status: 502, text: async () => 'busy'}), 0), /busy/);
});
