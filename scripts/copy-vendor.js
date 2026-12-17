/* Copies Leaflet (map library) into www/vendor so the app works offline. Run: npm run vendor */
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const src = path.join(root, 'node_modules/leaflet/dist');
const dst = path.join(root, 'www/vendor/leaflet');
fs.mkdirSync(path.join(dst, 'images'), {recursive: true});
for (const f of ['leaflet.js', 'leaflet.css']) fs.copyFileSync(path.join(src, f), path.join(dst, f));
for (const f of fs.readdirSync(path.join(src, 'images'))) fs.copyFileSync(path.join(src, 'images', f), path.join(dst, 'images', f));
console.log('Leaflet copied to www/vendor/leaflet');
