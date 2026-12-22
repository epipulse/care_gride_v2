/* CareGrid core: plain data helpers with no screen code, so they run in the app and in Node tests.
   - ids and dates
   - HDSS person numbers (the CRHA format: village 2 letters + ward 2 + house 4 + person 2 + sex 2)
   - map maths: distance, centre, nearest place, a simple walking order
   - the lists the forms use: kinds of public-health places, health-facility levels, services, syndromes
   Pattern from the CRHA follow-up form: "tick only what is abnormal". Every place type has a short list
   of problems; a healthy place needs one tap ("None - all fine"). */
(function (root, factory) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const api = factory(isNode ? require('./questions.js') : root.CG.questions);
  if (isNode) module.exports = api; else { root.CG = root.CG || {}; root.CG.core = api; }
})(typeof window !== 'undefined' ? window : globalThis, function (Q) {
  'use strict';

  /* ---------- ids and dates ---------- */
  const uid = (p) => (p || 'x') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const DAY = 86400000;
  /** 'YYYY-MM-DD' for a Date (local time), or today. */
  function isoDate(d) {
    d = d ? new Date(d) : new Date();
    const z = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate());
  }
  const today = () => isoDate();
  /** Parse 'YYYY-MM-DD' as a local date at noon (no time-zone surprises). */
  function parseDate(s) {
    if (!s) return null;
    if (s instanceof Date) return s;
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s));
    return m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : null;
  }
  const addDays = (s, n) => isoDate(new Date(parseDate(s).getTime() + n * DAY));
  /** Whole days from a to b (b - a). */
  const daysBetween = (a, b) => Math.round((parseDate(b) - parseDate(a)) / DAY);
  /** Age in days on a date (default today). */
  const ageDays = (dob, on) => (dob ? daysBetween(dob, on || today()) : null);
  function ageText(dob, on) {
    const d = ageDays(dob, on);
    if (d == null || d < 0) return '';
    if (d < 60) return d + ' d';
    const months = Math.floor(d / 30.4375);
    if (months < 24) return months + ' m';
    const y = Math.floor(d / 365.25), m = Math.floor((d - y * 365.25) / 30.4375);
    return y < 6 && m ? y + ' y ' + m + ' m' : y + ' y';
  }

  /* ---------- HDSS person number (CRHA format) ---------- */
  const SEX_CODE = {M: '01', F: '02'};
  /** Parts can be missing; missing parts show as underscores so the worker sees it fill in. */
  function hdssParts(p) {
    const pad = (v, n, unknown) => (v === 'unknown' ? '-'.repeat(n) : v === '' || v == null ? '_'.repeat(n) : String(v).padStart(n, '0').slice(-n));
    return [
      p.village ? String(p.village).toUpperCase().slice(0, 2).padEnd(2, '_') : '__',
      pad(p.ward, 2), pad(p.house, 4), pad(p.person, 2),
      p.sex ? SEX_CODE[p.sex] || '__' : '__'
    ];
  }
  /** 'NU 04 0012 03 02' (with __ for parts not entered yet). */
  const hdssDisplay = (p) => hdssParts(p).join(' ');
  /** 'NU0400120302' once every part is known, else ''. */
  function hdss(p) {
    const s = hdssParts(p).join('');
    return /^[A-Z]{2}\d{2}(\d{4}|-{4})\d{2}0[12]$/.test(s) ? s : '';
  }
  /** Read a typed number back into its parts; null if it is not a valid HDSS number. */
  function parseHdss(s) {
    const m = /^([A-Z]{2})\s*(\d{2})\s*(\d{4}|-{4})\s*(\d{2})\s*(0[12])$/.exec(String(s || '').toUpperCase().trim());
    if (!m) return null;
    return {village: m[1], ward: +m[2], house: m[3] === '----' ? 'unknown' : +m[3], person: +m[4], sex: m[5] === '01' ? 'M' : 'F'};
  }

  /* ---------- maps ---------- */
  const R = 6371008.8;
  const rad = (x) => (x * Math.PI) / 180;
  const hasPoint = (o) => !!o && Number.isFinite(+o.lat) && Number.isFinite(+o.lon) && !(+o.lat === 0 && +o.lon === 0);
  /** Metres between two {lat, lon}. */
  function distance(a, b) {
    if (!hasPoint(a) || !hasPoint(b)) return Infinity;
    const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function distanceText(m) {
    if (!Number.isFinite(m)) return '';
    return m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(m < 10000 ? 1 : 0) + ' km';
  }
  /** Average point of the items that have a location (good enough at grid scale). */
  function centre(items) {
    const pts = (items || []).filter(hasPoint);
    if (!pts.length) return null;
    return {lat: pts.reduce((s, p) => s + +p.lat, 0) / pts.length, lon: pts.reduce((s, p) => s + +p.lon, 0) / pts.length};
  }
  /** Items within `metres` of a point, nearest first, each with its distance as .d */
  function within(point, items, metres) {
    return (items || []).map((x) => Object.assign({}, x, {d: distance(point, x)})).filter((x) => x.d <= metres).sort((a, b) => a.d - b.d);
  }
  /** Walking order: start somewhere, always go to the nearest stop not yet visited. Stops without a location go last. */
  function route(start, stops) {
    const left = stops.filter(hasPoint), out = [];
    let here = hasPoint(start) ? start : left[0];
    while (left.length) {
      let best = 0, bd = Infinity;
      for (let i = 0; i < left.length; i++) { const d = distance(here, left[i]); if (d < bd) { bd = d; best = i; } }
      const next = left.splice(best, 1)[0];
      out.push(Object.assign({}, next, {leg: bd}));
      here = next;
    }
    return out.concat(stops.filter((s) => !hasPoint(s)).map((s) => Object.assign({}, s, {leg: null})));
  }
  const routeLength = (r) => r.reduce((s, x) => s + (Number.isFinite(x.leg) ? x.leg : 0), 0);

  /* ---------- places (types and questions live in questions.js) ---------- */
  const NONE = 'none';
  const PLACE_TYPES = Q.PLACE_TYPES;
  const hasChecks = Q.hasChecks;
  const placeRisky = (p) => { const t = PLACE_TYPES[p.type] || PLACE_TYPES.other; return p.status !== 'closed' && !!t.risky(p); };

  /** "None" in a tick list must be alone (CRHA rule). Returns an error message or ''. */
  function checkTicks(list) {
    if (!list || !list.length) return 'Tick the problems you see, or "None - all fine".';
    if (list.includes(NONE) && list.length > 1) return '"None - all fine" cannot be ticked together with a problem.';
    return '';
  }

  /* ---------- health facilities ---------- */
  const FACILITY_LEVELS = [
    {id: 'village', label: 'Village level (ASHA / AWW / VHSNC)', rank: 0},
    {id: 'sc', label: 'Sub-centre / Ayushman Arogya Mandir (SHC)', rank: 1},
    {id: 'phc', label: 'Primary Health Centre (PHC)', rank: 2},
    {id: 'chc', label: 'Community Health Centre (CHC)', rank: 3},
    {id: 'sdh', label: 'Sub-district / Area hospital', rank: 4},
    {id: 'dh', label: 'District hospital', rank: 5},
    {id: 'tertiary', label: 'Medical college / AIIMS (tertiary)', rank: 6},
    {id: 'private', label: 'Private clinic / hospital', rank: 3},
    {id: 'pharmacy', label: 'Pharmacy / Jan Aushadhi Kendra', rank: 1},
    {id: 'lab', label: 'Diagnostic lab', rank: 2}
  ];
  const levelOf = (id) => FACILITY_LEVELS.find((l) => l.id === id) || {id, label: id, rank: 9};
  const SERVICES = ['ANC', 'Delivery 24x7', 'C-section', 'Newborn care (SNCU / NBSU)', 'Immunisation', 'NCD screening and drugs',
    'TB testing (NAAT)', 'TB treatment', 'Malaria / dengue test', 'Lab', 'X-ray', 'Emergency 24x7', 'Ambulance (108)',
    'Anti-rabies vaccine', 'Anti-snake venom', 'Dental', 'Mental health', 'DEIC (child development)', 'Specialist OPD', 'Blood bank', 'Free medicines', 'Spirometry (PFT)', 'Audiometry', 'Occupational health clinic', 'ESI dispensary / hospital'];
  /** Nearest facility that offers a service (or any facility if service is empty). */
  function nearestFacility(point, facilities, service) {
    const ok = (facilities || []).filter((f) => hasPoint(f) && (!service || (f.services || []).includes(service)));
    return within(point, ok, Infinity)[0] || null;
  }

  /* ---------- surveillance (IDSP-style syndromes) ---------- */
  const SYNDROMES = [
    {id: 'fever', label: 'Fever (less than 7 days)', group: 'fever'},
    {id: 'fever7', label: 'Fever 7 days or more', group: 'fever'},
    {id: 'fever_rash', label: 'Fever with rash', group: 'rash', notify: true},
    {id: 'fever_bleed', label: 'Fever with bleeding', group: 'fever', notify: true},
    {id: 'aes', label: 'Fever with fits / confusion (AES)', group: 'fever', notify: true},
    {id: 'diarrhoea', label: 'Watery diarrhoea', group: 'diarrhoea'},
    {id: 'dysentery', label: 'Blood in stool', group: 'diarrhoea'},
    {id: 'jaundice', label: 'Jaundice (new, under 4 weeks)', group: 'jaundice'},
    {id: 'ari', label: 'Cough / cold / breathing difficulty (ARI / ILI)', group: 'ari'},
    {id: 'cough2w', label: 'Cough 2 weeks or more (possible TB)', group: 'tb'},
    {id: 'afp', label: 'Sudden weakness of legs/arms under 15 y (AFP)', group: 'afp', notify: true},
    {id: 'dogbite', label: 'Dog / animal bite', group: 'bite'},
    {id: 'snakebite', label: 'Snake bite', group: 'bite'},
    {id: 'scorpion', label: 'Scorpion sting', group: 'bite'},
    {id: 'wildanimal', label: 'Injury by a wild or large animal (wild pig, monkey, bear, bull)', group: 'bite'},
    {id: 'insect', label: 'Bee / wasp sting', group: 'bite'},
    {id: 'death', label: 'Unusual death', group: 'death', notify: true}
  ];
  const CONFIRMED = ['Dengue', 'Malaria (P. vivax)', 'Malaria (P. falciparum)', 'Chikungunya', 'Typhoid', 'Hepatitis A / E', 'Cholera',
    'Measles / rubella', 'Tuberculosis', 'Scrub typhus', 'Leptospirosis', 'Japanese encephalitis', 'COVID-19 / influenza'];
  const syndrome = (id) => SYNDROMES.find((s) => s.id === id) || {id, label: id, group: id};

  /* ---------- people ---------- */
  const CONDITIONS = ['Hypertension', 'Diabetes', 'TB (on treatment)', 'Leprosy', 'Cancer', 'Chronic kidney disease', 'COPD / asthma',
    'Heart disease', 'Stroke', 'Mental illness', 'Epilepsy', 'Disability', 'Sickle cell / thalassaemia', 'HIV'];
  const FOLLOW_CONDITIONS = ['Hypertension', 'Diabetes', 'TB (on treatment)', 'Mental illness', 'Epilepsy', 'Chronic kidney disease', 'Cancer'];

  return {uid, DAY, isoDate, today, parseDate, addDays, daysBetween, ageDays, ageText,
    hdss, hdssDisplay, hdssParts, parseHdss,
    hasPoint, distance, distanceText, centre, within, route, routeLength,
    NONE, PLACE_TYPES, placeRisky, hasChecks, checkTicks,
    FACILITY_LEVELS, levelOf, SERVICES, nearestFacility,
    SYNDROMES, CONFIRMED, syndrome, CONDITIONS, FOLLOW_CONDITIONS};
});
