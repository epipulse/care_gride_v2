/* Clip a big Google Open Buildings CSV (or .csv.gz) to the area around your grids, so the app can import it.
   Download the tile for your area from https://sites.research.google/open-buildings/ (CC BY 4.0), then:
     node scripts/clip-buildings.js <tile.csv.gz> <lat> <lon> <radius_m> [out.csv]
   Example (Nuthakki, 2 km):
     node scripts/clip-buildings.js 3b9_buildings.csv.gz 16.3632 80.5568 2000 nuthakki-buildings.csv
   Streams the file, so multi-GB tiles are fine. Keeps confidence >= 0.65. */
'use strict';
const fs = require('fs');
const zlib = require('zlib');
const readline = require('readline');
const core = require('../www/js/core.js');
const {splitCsv} = require('../www/js/geoimport.js');

const [file, lat, lon, radius, out] = process.argv.slice(2);
if (!file || !lat || !lon) { console.log('Usage: node scripts/clip-buildings.js <tile.csv[.gz]> <lat> <lon> [radius_m=2000] [out.csv]'); process.exit(1); }
const centre = {lat: +lat, lon: +lon}, R = +radius || 2000;
const dLat = R / 111320, dLon = R / (111320 * Math.cos(centre.lat * Math.PI / 180));
let input = fs.createReadStream(file);
if (file.endsWith('.gz')) input = input.pipe(zlib.createGunzip());
const rl = readline.createInterface({input, crlfDelay: Infinity});
const dst = out ? fs.createWriteStream(out) : process.stdout;
let head = null, iLat, iLon, iC, kept = 0, seen = 0;
rl.on('line', (line) => {
  if (!head) { head = splitCsv(line).map((h) => h.trim().toLowerCase()); iLat = head.indexOf('latitude'); iLon = head.indexOf('longitude'); iC = head.indexOf('confidence'); dst.write(line + '\n'); return; }
  seen++;
  // cheap box test on the raw text first: latitude and longitude are the first two columns in Open Buildings
  const c = splitCsv(line);
  const y = +c[iLat], x = +c[iLon];
  if (Math.abs(y - centre.lat) > dLat || Math.abs(x - centre.lon) > dLon) return;
  if (iC >= 0 && +c[iC] < 0.65) return;
  if (core.distance(centre, {lat: y, lon: x}) > R) return;
  dst.write(line + '\n'); kept++;
});
rl.on('close', () => { console.error(`Kept ${kept} of ${seen} buildings within ${R} m.`); if (out) dst.end(); });
