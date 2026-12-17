/* Child growth: WHO z-scores worked out on the phone, as the CRHA form does.
   Uses the WHO Child Growth Standards LMS tables (www/data/who-data.js).
   - Lying (length) under 2 years, standing (height) from 2 years. If measured the other way, WHO says
     add 0.7 cm (standing under 2) or take off 0.7 cm (lying from 2).
   - Weight z-scores beyond +/-3 use WHO's restricted method. */
(function (root, factory) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const api = factory(isNode ? require('../data/who-data.js') : root.CG_WHO);
  if (isNode) module.exports = api; else { root.CG = root.CG || {}; root.CG.growth = api; }
})(typeof window !== 'undefined' ? window : globalThis, function (WHO) {
  'use strict';

  /** LMS for a table, sex 'M'/'F', and x (days for *-for-age, mm for weight-for-length/height). */
  function lms(table, sex, x) {
    const t = WHO && WHO[table];
    if (!t) return null;
    const arr = sex === 'F' ? t.f : t.m;
    const i = Math.round(x) - t.start;
    if (i < 0 || i * 3 + 2 >= arr.length) return null;
    return {L: arr[i * 3], M: arr[i * 3 + 1], S: arr[i * 3 + 2]};
  }
  function z(table, sex, x, y, restricted) {
    const p = lms(table, sex, x);
    if (!p || !(y > 0)) return null;
    const {L, M, S} = p;
    const at = (sd) => M * Math.pow(1 + L * S * sd, 1 / L);
    let v = L === 0 ? Math.log(y / M) / S : (Math.pow(y / M, L) - 1) / (L * S);
    if (restricted && v > 3) v = 3 + (y - at(3)) / (at(3) - at(2));
    else if (restricted && v < -3) v = -3 + (y - at(-3)) / (at(-2) - at(-3));
    return Math.round(v * 100) / 100;
  }
  /** Lying under 2 years, standing from 2 years (730 days). */
  const position = (ageDays) => (ageDays < 730 ? 'lying' : 'standing');

  /** All z-scores for one measurement. {ageDays, sex, weightKg, heightCm, measured: 'lying'|'standing', muacCm} */
  function assess(m) {
    const out = {waz: null, haz: null, whz: null, muac: m.muacCm || null, flags: []};
    const a = m.ageDays;
    if (!(a >= 0) || a > 1856 || !m.sex) return out;
    let h = +m.heightCm || null;
    const should = position(a);
    if (h && m.measured && m.measured !== should) h += should === 'lying' ? 0.7 : -0.7;
    if (m.weightKg) out.waz = z('wfa', m.sex, a, +m.weightKg, true);
    if (h) out.haz = z('lhfa', m.sex, a, h, false);
    if (h && m.weightKg) out.whz = z(should === 'lying' ? 'wfl' : 'wfh', m.sex, h * 10, +m.weightKg, true);
    out.flags = classify(out, a);
    return out;
  }
  /** Plain-English findings, worst first. Each {level: 'red'|'amber', text}. */
  function classify(r, ageDays) {
    const f = [];
    const muacAge = ageDays >= 183 && ageDays <= 1826;
    if ((r.whz != null && r.whz < -3) || (muacAge && r.muac && r.muac < 11.5)) f.push({level: 'red', code: 'SAM', text: 'Severe acute malnutrition (SAM): refer to NRC / MO today'});
    else if ((r.whz != null && r.whz < -2) || (muacAge && r.muac && r.muac < 12.5)) f.push({level: 'amber', code: 'MAM', text: 'Moderate acute malnutrition (MAM): extra feeding, recheck in 2 weeks'});
    if (r.waz != null && r.waz < -3) f.push({level: 'red', code: 'SUW', text: 'Severely underweight'});
    else if (r.waz != null && r.waz < -2) f.push({level: 'amber', code: 'UW', text: 'Underweight'});
    if (r.haz != null && r.haz < -3) f.push({level: 'red', code: 'SST', text: 'Severely stunted'});
    else if (r.haz != null && r.haz < -2) f.push({level: 'amber', code: 'ST', text: 'Stunted'});
    if (r.whz != null && r.whz > 3) f.push({level: 'amber', code: 'OB', text: 'Obese'});
    else if (r.whz != null && r.whz > 2) f.push({level: 'amber', code: 'OW', text: 'Overweight'});
    return f;
  }
  return {lms, z, assess, classify, position};
});
