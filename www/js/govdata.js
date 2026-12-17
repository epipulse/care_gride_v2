/* Government and open data: what exists, how to get it, and a CSV importer that maps columns automatically.
   Imported rows become facilities, places (schools, Anganwadis, ration shops, water sources) or
   reference rows for a grid (village amenities, scheme lists), each tagged with its source and date.
   Nothing is fetched from the internet: download the CSV (or get it on request), then import the file. */
(function (root, factory) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const api = isNode ? factory(require('./core.js'), require('./geoimport.js')) : factory(root.CG.core, root.CG.geoimport);
  if (isNode) module.exports = api; else { root.CG = root.CG || {}; root.CG.govdata = api; }
})(typeof window !== 'undefined' ? window : globalThis, function (core, gi) {
  'use strict';

  /** access: 'open' = CSV/Excel download, 'portal' = view or search online only (copy into the template), 'request' = formal letter. */
  const SOURCES = [
    {id: 'hfr', name: 'Health Facility Registry (ABDM)', what: 'Public and private health facilities with type, ownership and often GPS', access: 'portal', url: 'https://facility.abdm.gov.in', mapsTo: 'facilities',
      how: 'Search by district on the portal; bulk lists can be requested from the State NHM / ABDM nodal officer. Paste rows into the facilities template.'},
    {id: 'nin', name: 'NIN health facility list (data.gov.in)', what: 'National Identification Numbers of government health facilities, by state', access: 'open', url: 'https://data.gov.in', mapsTo: 'facilities',
      how: 'Search data.gov.in for "health facility" or "NIN" (free registration for some files and the API). Coordinates are often missing: take GPS on the first visit.'},
    {id: 'udise', name: 'UDISE+ school directory', what: 'Every school with UDISE code, management, enrolment', access: 'portal', url: 'https://udiseplus.gov.in', mapsTo: 'places:school',
      how: 'School search / Know your school by district and block. Some state school-location files with GPS are on data.gov.in. Ask the Mandal Education Officer for an enrolment list.'},
    {id: 'awc', name: 'Anganwadi centres (ICDS / Poshan Tracker)', what: 'AWC code, name, AWW, beneficiaries', access: 'request', url: 'https://poshantracker.in', mapsTo: 'places:anganwadi',
      how: 'Request the AWC list with codes (and GPS if available) from the CDPO of the ICDS project. Beneficiary names stay with ICDS.'},
    {id: 'fps', name: 'Fair price (ration) shops', what: 'FPS code, dealer, village; card counts', access: 'request', url: 'https://nfsa.gov.in', mapsTo: 'places:food',
      how: 'State PDS portal lists FPS by mandal / village; some states publish CSVs on data.gov.in. Ask the Mandal Revenue Officer / Civil Supplies.'},
    {id: 'lgd', name: 'Local Government Directory (LGD)', what: 'Official codes for states, districts, sub-districts, villages, wards', access: 'open', url: 'https://lgdirectory.gov.in', mapsTo: 'reference',
      how: 'Download village and ward lists (CSV/Excel). Use the LGD village code in the grid record so data can be joined with other government data.'},
    {id: 'census', name: 'Census 2011 Village Directory and PCA', what: 'Village amenities (water, drainage, roads, health), population, SC/ST, literacy', access: 'open', url: 'https://censusindia.gov.in', mapsTo: 'reference',
      how: 'Download the district Village Amenities and Primary Census Abstract tables (Excel/CSV). Old (2011) but the only full village-level baseline.'},
    {id: 'jjm', name: 'Jal Jeevan Mission dashboard', what: 'Tap connections per village, water-quality test results (WQMIS)', access: 'portal', url: 'https://ejalshakti.gov.in', mapsTo: 'reference',
      how: 'Village reports can be viewed and exported where offered; water-quality lab results via WQMIS or the district water-testing lab.'},
    {id: 'cpcb', name: 'CPCB air quality (CAAQMS / AQI)', what: 'Hourly PM2.5, PM10 from the nearest monitoring station', access: 'open', url: 'https://airquality.cpcb.gov.in', mapsTo: 'reference',
      how: 'Download station data for your nearest station to compare with your spot readings.'},
    {id: 'imd', name: 'IMD weather and heat warnings', what: 'District temperature, rainfall, heat-wave warnings', access: 'request', url: 'https://dsp.imdpune.gov.in', mapsTo: 'reference',
      how: 'Warnings are free on mausam.imd.gov.in. Station data is supplied through the IMD Data Supply Portal (registration; tariffs and research concessions apply).'},
    {id: 'ihip', name: 'IHIP / IDSP outbreak reports', what: 'Weekly disease outbreaks reported by districts', access: 'open', url: 'https://idsp.mohfw.gov.in', mapsTo: 'reference',
      how: 'Weekly outbreak PDFs are public; line lists need permission from the District Surveillance Officer.'},
    {id: 'hmis', name: 'HMIS facility reports', what: 'Monthly service data (ANC, deliveries, immunisation) by facility', access: 'open', url: 'https://hmis.mohfw.gov.in', mapsTo: 'reference',
      how: 'Standard reports downloadable by district / facility; useful as a comparison denominator.'},
    {id: 'bhuvan', name: 'Bhuvan / state GIS (cadastral, boundaries)', what: 'Village boundaries, land-use, parcel maps without owner names', access: 'request', url: 'https://bhuvan.nrsc.gov.in', mapsTo: 'reference',
      how: 'Boundaries can be viewed; shapefiles are given on request by NRSC or the state Survey & Land Records department.'}
  ];

  /** What each target needs, with the column names we recognise (lower case, spaces and _ ignored). */
  const TARGETS = {
    facilities: {label: 'Health facilities', need: ['name'], cols: {
      name: ['name', 'facilityname', 'facility', 'hospitalname', 'institutionname', 'healthfacility'],
      level: ['type', 'facilitytype', 'level', 'category', 'facilitycategory'],
      lat: ['lat', 'latitude', 'y'], lon: ['lon', 'lng', 'long', 'longitude', 'x'],
      phone: ['phone', 'mobile', 'contact', 'contactnumber', 'telephone'], code: ['code', 'nin', 'hfrid', 'facilityid', 'id'],
      village: ['village', 'villagename', 'location', 'address']}},
    'places:school': {label: 'Schools', need: ['name'], cols: {
      name: ['name', 'schoolname', 'school'], code: ['udise', 'udisecode', 'schoolcode', 'code'], lat: ['lat', 'latitude'], lon: ['lon', 'lng', 'longitude'],
      enrolled: ['enrolment', 'enrollment', 'totalenrolment', 'students', 'total'], management: ['management', 'mgmt', 'schoolmanagement'], village: ['village', 'villagename']}},
    'places:anganwadi': {label: 'Anganwadi centres', need: ['name'], cols: {
      name: ['name', 'awcname', 'anganwadi', 'centrename', 'awc'], code: ['awccode', 'code', 'awcid'], lat: ['lat', 'latitude'], lon: ['lon', 'lng', 'longitude'],
      worker: ['aww', 'awwname', 'worker', 'workername'], village: ['village', 'villagename']}},
    'places:food': {label: 'Ration shops (FPS)', need: ['name'], cols: {
      name: ['name', 'fpsname', 'shopname', 'dealername', 'dealer'], code: ['fpscode', 'fpsid', 'shopcode', 'code'], lat: ['lat', 'latitude'], lon: ['lon', 'lng', 'longitude'],
      cards: ['cards', 'rationcards', 'totalcards', 'nooofcards', 'noofcards'], village: ['village', 'villagename']}},
    'places:water': {label: 'Water sources', need: ['name'], cols: {
      name: ['name', 'source', 'sourcename', 'location'], kind: ['type', 'sourcetype'], lat: ['lat', 'latitude'], lon: ['lon', 'lng', 'longitude'],
      result: ['result', 'quality', 'testresult', 'status'], village: ['village', 'villagename']}},
    reference: {label: 'Reference table (kept as is)', need: [], cols: {lat: ['lat', 'latitude'], lon: ['lon', 'lng', 'longitude'], name: ['name', 'village', 'villagename']}}
  };
  const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  /** Parse CSV text into {head, rows}. Handles quotes, BOM, CRLF; skips blank lines. */
  function parse(text) {
    const lines = String(text || '').replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
    if (!lines.length) throw new Error('The file is empty.');
    const head = gi.splitCsv(lines[0]).map((h) => h.trim());
    const rows = lines.slice(1).map((l) => { const c = gi.splitCsv(l); return Object.fromEntries(head.map((h, i) => [h, (c[i] || '').trim()])); });
    return {head, rows};
  }
  /** Guess which file column fills each field. Returns {field: columnName}. */
  function guessColumns(head, target) {
    const t = TARGETS[target]; if (!t) throw new Error('Unknown import type');
    const out = {}, used = new Set();
    for (const [field, aliases] of Object.entries(t.cols)) {
      const col = head.find((h) => !used.has(h) && aliases.includes(norm(h)));
      if (col) { out[field] = col; used.add(col); }
    }
    return out;
  }
  /** Facility type text → our level id. */
  function levelFrom(text) {
    const s = ' ' + String(text || '').toLowerCase() + ' ';
    if (/aiims|medical college|tertiary|super speciality|gmc|gh /.test(s)) return 'tertiary';
    if (/district hospital|\bdh\b/.test(s)) return 'dh';
    if (/area hospital|sub.?district|\bsdh\b|taluk/.test(s)) return 'sdh';
    if (/community health|\bchc\b|cluster/.test(s)) return 'chc';
    if (/primary health|\bphc\b|upchc|uphc/.test(s)) return 'phc';
    if (/sub.?cent|\bsc\b|\bshc\b|hwc|wellness|arogya|village health clinic|\bvhc\b/.test(s)) return 'sc';
    if (/pharma|chemist|jan aushadhi|medical store/.test(s)) return 'pharmacy';
    if (/lab|diagnostic/.test(s)) return 'lab';
    if (/private|nursing home|clinic/.test(s)) return 'private';
    return 'phc';
  }
  const num = (v) => (v === '' || v == null || isNaN(+v) ? null : +v);
  /**
   * Turn parsed rows into CareGrid records.
   * opts: {target, map (field→column, from guessColumns, editable), source, centre, radius (m; 0 = keep all), gridId, existing (records to de-duplicate against)}
   * → {records: [{col, rec}], skipped: [{row, reason}], duplicates}
   */
  function toRecords(parsed, opts) {
    const t = TARGETS[opts.target]; if (!t) throw new Error('Unknown import type');
    const m = opts.map || guessColumns(parsed.head, opts.target);
    for (const f of t.need) if (!m[f]) throw new Error('Choose the column for "' + f + '"');
    const today = core.today(), records = [], skipped = [];
    let duplicates = 0;
    const seen = new Set((opts.existing || []).map((r) => norm(r.code || '') || norm(r.name) + '|' + (r.lat ? (+r.lat).toFixed(3) : '')));
    parsed.rows.forEach((row, i) => {
      const get = (f) => (m[f] ? row[m[f]] : '');
      const lat = num(get('lat')), lon = num(get('lon'));
      const hasPt = lat != null && lon != null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0);
      const name = get('name');
      if (t.need.includes('name') && !name) return skipped.push({row: i + 2, reason: 'no name'});
      if (opts.radius && opts.centre && core.hasPoint(opts.centre)) {
        if (!hasPt) return skipped.push({row: i + 2, reason: 'no coordinates (radius filter on)'});
        if (core.distance(opts.centre, {lat, lon}) > opts.radius) return skipped.push({row: i + 2, reason: 'outside ' + opts.radius + ' m'});
      }
      const code = get('code');
      const key = norm(code) || norm(name) + '|' + (hasPt ? lat.toFixed(3) : '');
      if (seen.has(key)) { duplicates++; return; }
      seen.add(key);
      const pt = hasPt ? {lat, lon, gpsAcc: null} : {};
      const prov = {source: opts.source || 'import', importedOn: today, sourceCode: code || ''};
      if (opts.target === 'facilities') {
        records.push({col: 'facilities', rec: Object.assign({name, level: levelFrom(get('level') + ' ' + name), phone: get('phone'), code, services: [], village: get('village'), sourceType: get('level')}, pt, prov)});
      } else if (opts.target.startsWith('places:')) {
        const type = opts.target.split(':')[1];
        const fields = {};
        for (const f of Object.keys(t.cols)) if (!['name', 'lat', 'lon', 'code'].includes(f) && get(f)) fields[f] = get(f);
        records.push({col: 'places', rec: Object.assign({gridId: opts.gridId, type, name, code, fields, checks: [], status: 'open', needsVisit: true}, pt, prov)});
      } else {
        records.push({col: 'govdata', rec: Object.assign({gridId: opts.gridId || '', dataset: opts.source || 'reference', name, row}, pt, prov)});
      }
    });
    return {records, skipped, duplicates, map: m};
  }
  /** A blank template (header row) for a target, for data copied by hand from a portal. */
  function template(target) {
    const t = TARGETS[target]; if (!t) throw new Error('Unknown import type');
    return Object.keys(t.cols).join(',') + '\n';
  }

  return {SOURCES, TARGETS, parse, guessColumns, levelFrom, toRecords, template};
});
