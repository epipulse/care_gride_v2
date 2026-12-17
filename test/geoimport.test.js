const test = require('node:test');
const assert = require('node:assert');
const GI = require('../www/js/geoimport.js');

const CSV = 'latitude,longitude,area_in_meters,confidence,geometry,full_plus_code\n' +
  '16.3632,80.5568,62.5,0.81,"POLYGON((80.55676 16.36316, 80.55684 16.36316, 80.55684 16.36324, 80.55676 16.36324, 80.55676 16.36316))",7J4C9HCM+7P\n' +
  '16.3700,80.5568,12,0.9,"POLYGON((80.5568 16.37, 80.5569 16.37, 80.5569 16.3701, 80.5568 16.37))",X\n' +
  '16.3633,80.5569,40,0.55,"POLYGON((80.5569 16.3633, 80.557 16.3633, 80.557 16.3634, 80.5569 16.3633))",Y\n';

test('Open Buildings CSV: quoted WKT, rings, plus codes', () => {
  const b = GI.parseOpenBuildings(CSV);
  assert.strictEqual(b.length, 3);
  assert.deepStrictEqual(b[0].ring[0], [16.36316, 80.55676]);
  assert.strictEqual(b[0].areaM2, 62.5);
  assert.strictEqual(b[0].plus, '7J4C9HCM+7P');
  assert.throws(() => GI.parseOpenBuildings('a,b\n1,2'));
});
test('keep only confident, house-sized buildings near the grid', () => {
  const near = GI.nearGrid(GI.parseOpenBuildings(CSV), {lat: 16.3632, lon: 80.5568}, 600, 0.7, 15);
  assert.deepStrictEqual(near.map((b) => b.plus), ['7J4C9HCM+7P']);
  assert.strictEqual(GI.sqft(62.5), 673);
});
test('GeoJSON polygons get a centre and an area', () => {
  const g = GI.parseGeoJSON({type: 'FeatureCollection', features: [{type: 'Feature', properties: {}, geometry: {type: 'Polygon', coordinates: [[[80.55676, 16.36316], [80.55684, 16.36316], [80.55684, 16.36324], [80.55676, 16.36324], [80.55676, 16.36316]]]}}]});
  assert.ok(Math.abs(g[0].areaM2 - 75) < 5, 'about 8.5 m x 8.9 m: ' + g[0].areaM2);
});
test('GPS warnings: weak, far, duplicate', () => {
  const c = {lat: 16.3632, lon: 80.5568};
  assert.deepStrictEqual(GI.gpsWarnings({lat: 16.3632, lon: 80.5568, acc: 5}, c, []), []);
  const w = GI.gpsWarnings({lat: 16.40, lon: 80.5568, acc: 35}, c, [{houseNo: 4, lat: 16.40001, lon: 80.5568}]);
  assert.strictEqual(w.length, 3);
});
