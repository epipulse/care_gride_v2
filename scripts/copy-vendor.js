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
// QR codes for family health cards (MIT) and the QR reader for scanning them (Apache-2.0)
fs.mkdirSync(path.join(root, 'www/vendor/qr'), {recursive: true});
fs.copyFileSync(path.join(root, 'node_modules/qrcode-generator/qrcode.js'), path.join(root, 'www/vendor/qr/qrcode.js'));
fs.copyFileSync(path.join(root, 'node_modules/jsqr/dist/jsQR.js'), path.join(root, 'www/vendor/qr/jsQR.js'));
console.log('QR libraries copied to www/vendor/qr');
