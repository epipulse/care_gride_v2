/* Environmental data: who may enter it, and the admin-only data feeds.

   - Measurements (form env_measure: noise, PM2.5 / PM10, temperature and humidity) are entered only by staff the
     admin has authorised on the NAS admin page: the environment team, or a volunteer / field staff member who asked.
     A team phone cannot grant this to itself: the server keeps the authorisation fields from its own copy.
   - Third-party feeds are pulled only by the server, when the admin asks (or on the admin's daily schedule):
       Open-Meteo weather and air quality (free, no key; modelled values for the grid centre)
       CPCB station data through data.gov.in (the admin's own API key, kept only on the NAS)
     Feed values are marked as modelled or station values, never as field measurements.
   Used by the app, the server and the tests. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else { root.CG = root.CG || {}; root.CG.envaccess = api; }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const ENV_FORMS = ['env_measure'];
  /** Staff fields only the admin (server) may set. */
  const GRANT_FIELDS = ['envEntry', 'envUntil', 'envGrantedOn', 'envGrantedBy', 'envNote'];

  /** May this staff member enter environmental measurements today? */
  function canEnter(staff, today) {
    if (!staff || staff.envEntry !== true) return false;
    return !staff.envUntil || String(today || new Date().toISOString().slice(0, 10)) <= String(staff.envUntil);
  }
  const isEnvRecord = (r) => !!r && r.col === 'responses' && ENV_FORMS.includes(r.formId);

  /** Server rule for team phones. Returns the record to keep (maybe adjusted) or null to refuse it.
      getStaff(id) returns the server's copy of a staff record. */
  function checkTeamWrite(r, old, getStaff, today) {
    if (!r) return null;
    if (r.col === 'staff') {
      const out = Object.assign({}, r);
      for (const k of GRANT_FIELDS) { if (old && old[k] !== undefined) out[k] = old[k]; else delete out[k]; }
      return out;
    }
    if (isEnvRecord(r) || (old && isEnvRecord(old))) {
      if (old && old.source && old.source !== 'field') return null; // feed values are changed only by the server
      if (r.source && r.source !== 'field') return null;            // phones cannot pretend to be a feed
      return canEnter(getStaff(r.staffId), today) ? r : null;
    }
    return r;
  }

  /* ---------- feeds ---------- */
  const FEEDS = {
    openmeteo: {label: 'Open-Meteo (weather and air quality models)', key: false, url: 'https://open-meteo.com',
      what: 'Temperature, humidity (heat index), PM2.5 and PM10 for each grid centre. Free, no key. Modelled values (about 11-25 km), not measurements.'},
    cpcb: {label: 'CPCB air quality stations (data.gov.in)', key: true, url: 'https://data.gov.in',
      what: 'PM2.5 and PM10 from the nearest CPCB station (CAAQMS). Needs your own free data.gov.in API key, entered on the NAS admin page.'},
    openaq: {label: 'OpenAQ', key: true, url: 'https://openaq.org', what: 'Not built yet: needs an API key. Add if CPCB stations are too far away.', later: true}
  };
  // data.gov.in "Real time Air Quality Index from various locations" (check the resource id on data.gov.in if the call fails)
  const CPCB_RESOURCE = '3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69';

  const fix = (x, n) => Math.round(+x * Math.pow(10, n || 4)) / Math.pow(10, n || 4);
  function openMeteoUrls(lat, lon) {
    const q = `latitude=${fix(lat)}&longitude=${fix(lon)}&timezone=auto`;
    return {weather: 'https://api.open-meteo.com/v1/forecast?' + q + '&current=temperature_2m,relative_humidity_2m',
      air: 'https://air-quality-api.open-meteo.com/v1/air-quality?' + q + '&current=pm2_5,pm10'};
  }
  function cpcbUrl(key, city) {
    return `https://api.data.gov.in/resource/${CPCB_RESOURCE}?api-key=${encodeURIComponent(key)}&format=json&limit=500` + (city ? '&filters%5Bcity%5D=' + encodeURIComponent(city) : '');
  }
  const num = (x) => (x == null || x === '' || x === 'NA' || isNaN(+x) ? null : +x);

  /** Values for the env_measure form from Open-Meteo replies. */
  function fromOpenMeteo(weather, air) {
    const w = (weather && weather.current) || {}, a = (air && air.current) || {};
    const v = {temp: num(w.temperature_2m), rh: num(w.relative_humidity_2m), pm25: num(a.pm2_5), pm10: num(a.pm10)};
    Object.keys(v).forEach((k) => v[k] == null && delete v[k]);
    return Object.keys(v).length ? Object.assign(v, {point: 'Open-Meteo model (grid centre)', device: 'Open-Meteo forecast / CAMS air-quality model', note: 'Modelled value, not a measurement', at: w.time || a.time || null}) : null;
  }
  /** Values for one station from a data.gov.in reply (rows per pollutant). */
  function fromCpcb(reply, station) {
    const rows = ((reply && reply.records) || []).filter((r) => !station || String(r.station || '').toLowerCase() === String(station).toLowerCase());
    if (!rows.length) return null;
    const st = rows[0].station, pick = (id) => { const r = rows.find((x) => x.station === st && String(x.pollutant_id).toUpperCase() === id); return r ? num(r.avg_value != null ? r.avg_value : r.pollutant_avg) : null; };
    const v = {pm25: pick('PM2.5'), pm10: pick('PM10')};
    Object.keys(v).forEach((k) => v[k] == null && delete v[k]);
    return Object.keys(v).length ? Object.assign(v, {point: 'CPCB station: ' + st, device: 'CPCB continuous monitor (CAAQMS)', note: 'Station value; may be far from the grid', at: rows[0].last_update || null}) : null;
  }
  /** List the stations in a data.gov.in reply, for the admin to choose one. */
  const cpcbStations = (reply) => [...new Set(((reply && reply.records) || []).map((r) => r.station).filter(Boolean))].sort();

  /** A feed reading as a responses record (one per grid, feed and hour, so a second run the same hour replaces it).
      score(values, when) is the env_measure scoring function. */
  function feedRecord(source, grid, values, score, now) {
    const at = new Date(now || Date.now()).toISOString();
    const hour = at.slice(0, 13).replace(/[-T:]/g, '');
    const vals = Object.assign({}, values); delete vals.at;
    return {id: 'rs_' + source + '_' + grid.id + '_' + hour, col: 'responses', rev: 1, updatedAt: at, by: 'NAS feed', source,
      formId: 'env_measure', formTitle: 'Environment measurement', targetType: 'grid', targetId: grid.id, gridId: grid.id,
      date: at.slice(0, 10), at, values: vals, result: JSON.parse(JSON.stringify(score(vals, {when: at}))),
      lat: grid.centre && grid.centre.lat, lon: grid.centre && grid.centre.lon, sourceTime: values.at || null};
  }

  return {ENV_FORMS, GRANT_FIELDS, FEEDS, CPCB_RESOURCE, canEnter, isEnvRecord, checkTeamWrite, openMeteoUrls, cpcbUrl, fromOpenMeteo, fromCpcb, cpcbStations, feedRecord};
});
