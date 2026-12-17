/* Universal Immunisation Programme (India) schedule for children, and what is due for one child.
   at = earliest age in days; late = days after `at` before it counts as overdue; until = last age it can be given.
   Check the schedule against the current state guidelines (JE only in endemic districts). */
(function (root, factory) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const api = factory(isNode ? require('./core.js') : root.CG.core);
  if (isNode) module.exports = api; else { root.CG = root.CG || {}; root.CG.vaccines = api; }
})(typeof window !== 'undefined' ? window : globalThis, function (core) {
  'use strict';
  const W = 7, M = 30.4375, Y = 365.25;
  const SCHEDULE = [
    {id: 'BCG', label: 'BCG', at: 0, late: 28, until: Y},
    {id: 'OPV0', label: 'OPV-0', at: 0, late: 15, until: 15},
    {id: 'HepB0', label: 'Hepatitis B birth dose', at: 0, late: 1, until: 1},
    {id: 'OPV1', label: 'OPV-1', at: 6 * W, late: 28, until: 5 * Y},
    {id: 'Penta1', label: 'Pentavalent-1', at: 6 * W, late: 28, until: Y},
    {id: 'RVV1', label: 'Rotavirus-1', at: 6 * W, late: 28, until: Y},
    {id: 'fIPV1', label: 'fIPV-1', at: 6 * W, late: 28, until: Y},
    {id: 'PCV1', label: 'PCV-1', at: 6 * W, late: 28, until: Y},
    {id: 'OPV2', label: 'OPV-2', at: 10 * W, late: 28, until: 5 * Y, after: 'OPV1'},
    {id: 'Penta2', label: 'Pentavalent-2', at: 10 * W, late: 28, until: Y, after: 'Penta1'},
    {id: 'RVV2', label: 'Rotavirus-2', at: 10 * W, late: 28, until: Y, after: 'RVV1'},
    {id: 'OPV3', label: 'OPV-3', at: 14 * W, late: 28, until: 5 * Y, after: 'OPV2'},
    {id: 'Penta3', label: 'Pentavalent-3', at: 14 * W, late: 28, until: Y, after: 'Penta2'},
    {id: 'RVV3', label: 'Rotavirus-3', at: 14 * W, late: 28, until: Y, after: 'RVV2'},
    {id: 'fIPV2', label: 'fIPV-2', at: 14 * W, late: 28, until: Y, after: 'fIPV1'},
    {id: 'PCV2', label: 'PCV-2', at: 14 * W, late: 28, until: Y, after: 'PCV1'},
    {id: 'MR1', label: 'MR-1 (measles-rubella)', at: 9 * M, late: 60, until: 5 * Y},
    {id: 'JE1', label: 'JE-1 (endemic areas)', at: 9 * M, late: 60, until: 15 * Y, endemic: true},
    {id: 'PCVB', label: 'PCV booster', at: 9 * M, late: 60, until: 2 * Y, after: 'PCV2'},
    {id: 'VitA1', label: 'Vitamin A (1st)', at: 9 * M, late: 60, until: 5 * Y},
    {id: 'MR2', label: 'MR-2', at: 16 * M, late: 8 * M, until: 5 * Y, after: 'MR1'},
    {id: 'DPTB1', label: 'DPT booster-1', at: 16 * M, late: 8 * M, until: 7 * Y},
    {id: 'OPVB', label: 'OPV booster', at: 16 * M, late: 8 * M, until: 5 * Y},
    {id: 'JE2', label: 'JE-2 (endemic areas)', at: 16 * M, late: 8 * M, until: 15 * Y, after: 'JE1', endemic: true},
    {id: 'DPTB2', label: 'DPT booster-2', at: 5 * Y, late: Y, until: 7 * Y},
    {id: 'Td10', label: 'Td (10 years)', at: 10 * Y, late: Y, until: 12 * Y},
    {id: 'Td16', label: 'Td (16 years)', at: 16 * Y, late: Y, until: 18 * Y}
  ].map((v) => Object.assign(v, {at: Math.round(v.at), late: Math.round(v.late), until: Math.round(v.until)}));

  /** Full immunisation (NFHS definition): BCG, 3 doses each of pentavalent (DPT) and polio, and MR-1. */
  const FULL = ['BCG', 'Penta1', 'Penta2', 'Penta3', 'OPV1', 'OPV2', 'OPV3', 'MR1'];

  /** Each vaccine's state for a child on a date:
      given | due (can be given now) | overdue | upcoming (within `soonDays`) | later | missed (too old now). */
  function status(child, on, opts) {
    on = on || core.today();
    const o = Object.assign({endemic: true, soonDays: 14}, opts);
    const given = child.vaccines || {};
    const age = core.ageDays(child.dob, on);
    if (age == null || age < 0) return [];
    return SCHEDULE.filter((v) => o.endemic || !v.endemic).map((v) => {
      let due = core.addDays(child.dob, v.at);
      // A dose in a series waits 4 weeks after the one before it.
      if (v.after && given[v.after]) { const gap = core.addDays(given[v.after], 28); if (gap > due) due = gap; }
      let state;
      if (given[v.id]) state = 'given';
      else if (v.after && !given[v.after]) state = age > v.until ? 'missed' : 'later';
      else if (age > v.until) state = 'missed';
      else if (on >= due) state = core.daysBetween(due, on) > v.late ? 'overdue' : 'due';
      else state = core.daysBetween(on, due) <= o.soonDays ? 'upcoming' : 'later';
      return {id: v.id, label: v.label, due, state, givenOn: given[v.id] || null};
    });
  }
  /** Vaccines to give at the next session (due, overdue, or within soonDays). */
  const toGive = (child, on, opts) => status(child, on, opts).filter((s) => s.state === 'due' || s.state === 'overdue' || s.state === 'upcoming');
  /** Zero-dose: 10 weeks or older (to 5 years) and never had Pentavalent-1. */
  function zeroDose(child, on) {
    const a = core.ageDays(child.dob, on);
    return a != null && a >= 70 && a < 5 * Y && !(child.vaccines || {}).Penta1;
  }
  /** Fully immunised before the first birthday. */
  function fullyImmunised(child) {
    const g = child.vaccines || {};
    if (!FULL.every((id) => g[id])) return false;
    return FULL.every((id) => core.daysBetween(child.dob, g[id]) <= 366);
  }
  return {SCHEDULE, FULL, status, toGive, zeroDose, fullyImmunised};
});
