/* Visit planner: what each field staff member should do in a grid, today and this week.
   Built from schedules (ANC, home-based newborn/postnatal care, immunisation, growth, NCD/TB follow-up),
   place rechecks, referral follow-ups, households not seen, and intervention tasks.
   Then put in walking order (nearest next) from the grid centre or the worker's location. */
(function (root, factory) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const api = isNode ? factory(require('./core.js'), require('./vaccines.js'), require('./surveillance.js'))
    : factory(root.CG.core, root.CG.vaccines, root.CG.surveillance);
  if (isNode) module.exports = api; else { root.CG = root.CG || {}; root.CG.planner = api; }
})(typeof window !== 'undefined' ? window : globalThis, function (core, vax, surv) {
  'use strict';
  // ANC contacts (weeks of pregnancy), MoHFW: first in first trimester, then 14-26, 28-34, 36 to term.
  const ANC = [[0, 12], [14, 26], [28, 34], [36, 40]];
  // Home-based newborn / postnatal care visits, days after birth (HBNC 2014; day 1 too for home births).
  const PNC = [1, 3, 7, 14, 21, 28, 42];
  const KINDS = {anc: 'ANC', pnc: 'Newborn / PNC', imm: 'Immunisation', growth: 'Growth check', ncd: 'NCD / TB follow-up',
    referral: 'Referral follow-up', place: 'Place recheck', house: 'House visit', task: 'Intervention task'};

  function plan(b, on, horizon) {
    on = on || core.today();
    horizon = horizon == null ? 7 : horizon;
    const until = core.addDays(on, horizon);
    const visits = b.visits || [];
    const hhById = Object.fromEntries((b.houses || []).map((h) => [h.id, h]));
    const visitsOf = (kind, id) => visits.filter((v) => v.kind === kind && v.targetId === id).map((v) => v.date).sort();
    const last = (kind, id) => visitsOf(kind, id).slice(-1)[0] || null;
    const items = [];
    const add = (o) => {
      if (o.due > until) return;
      const where = o.targetType === 'place' ? (b.places || []).find((p) => p.id === o.targetId) : hhById[o.houseId];
      items.push(Object.assign({priority: 2, lat: where && where.lat, lon: where && where.lon}, o, {overdue: o.due < on}));
    };

    for (const p of b.people || []) {
      const home = p.houseId;
      // ANC
      if (surv.isPregnant(p, on)) {
        const ga = core.daysBetween(p.lmp, on) / 7;
        const done = visitsOf('anc', p.id);
        const age = core.ageDays(p.dob, on) / 365.25;
        const risk = age && (age < 18 || age > 35);
        for (let i = 0; i < ANC.length; i++) {
          const [w0, w1] = ANC[i];
          const start = core.addDays(p.lmp, w0 * 7), end = core.addDays(p.lmp, w1 * 7);
          if (done.some((d) => d >= start && d <= end)) continue;
          if (ga > w1 + 2) continue; // window long past: missed, move on
          add({key: 'anc' + i + '_' + p.id, kind: 'anc', title: `ANC ${i + 1}: ${p.name}`, detail: `${Math.floor(ga)} weeks pregnant${risk ? ', high-risk age' : ''}`,
            targetType: 'person', targetId: p.id, houseId: home, due: start < on ? on : start, priority: risk || ga > w1 ? 1 : 2});
          break;
        }
      }
      // Newborn and postnatal care: mother and baby
      if (p.delivered && core.daysBetween(p.delivered, on) <= 45 && core.daysBetween(p.delivered, on) >= 0) {
        const done = visitsOf('pnc', p.id);
        for (const d of PNC) {
          const day = core.addDays(p.delivered, d);
          if (done.some((x) => core.daysBetween(day, x) >= -1 && core.daysBetween(day, x) <= 2)) continue;
          if (core.daysBetween(day, on) > 3) continue;
          add({key: 'pnc' + d + '_' + p.id, kind: 'pnc', title: `Newborn / PNC day ${d}: ${p.name}`, detail: 'Mother and baby check', targetType: 'person', targetId: p.id, houseId: home, due: day, priority: d <= 7 ? 1 : 2});
          break;
        }
      }
      if (p.dob) {
        const age = core.ageDays(p.dob, on);
        // Immunisation
        if (age < 7 * 365.25) {
          const give = vax.toGive(p, on, {soonDays: horizon});
          if (give.length) {
            const first = give.map((g) => g.due).sort()[0];
            add({key: 'imm_' + p.id, kind: 'imm', title: `Vaccines: ${p.name}`, detail: give.map((g) => g.label + (g.state === 'overdue' ? ' (overdue)' : '')).join(', '),
              targetType: 'person', targetId: p.id, houseId: home, due: first < on ? on : first, priority: give.some((g) => g.state === 'overdue') ? 1 : 2});
          }
        }
        // Growth monitoring every month under 5
        if (age < 1826) {
          const g = (p.growth || []).map((m) => m.date).sort().slice(-1)[0];
          const due = g ? core.addDays(g, 30) : on;
          add({key: 'growth_' + p.id, kind: 'growth', title: `Weigh and measure: ${p.name}`, detail: g ? 'Last on ' + g : 'Never measured', targetType: 'person', targetId: p.id, houseId: home, due: due < on ? on : due, priority: 3});
        }
      }
      // Monthly NCD / TB follow-up
      const conds = (p.conditions || []).filter((c) => core.FOLLOW_CONDITIONS.includes(c));
      if (conds.length) {
        const l = last('ncd', p.id);
        const due = l ? core.addDays(l, 30) : on;
        add({key: 'ncd_' + p.id, kind: 'ncd', title: `Follow-up: ${p.name}`, detail: conds.join(', ') + (l ? ' · last ' + l : ''), targetType: 'person', targetId: p.id, houseId: home, due: due < on ? on : due, priority: conds.includes('TB (on treatment)') ? 1 : 2});
      }
    }
    // Referral follow-ups: 3 days after the referral, until there is an outcome.
    for (const e of b.events || []) {
      if (!e.referredTo || ['Recovered', 'Died'].includes(e.outcome)) continue;
      const l = last('referral', e.id);
      const due = core.addDays(l || e.date || e.onset, 3);
      const p = (b.people || []).find((x) => x.id === e.personId);
      add({key: 'ref_' + e.id, kind: 'referral', title: `Did ${p ? p.name : 'the patient'} reach ${e.referredTo}?`, detail: core.syndrome(e.syndrome).label, targetType: 'event', targetId: e.id, houseId: e.houseId, due: due < on ? on : due, priority: 1});
    }
    // Places: risky breeding sites weekly, other risky places fortnightly, everything every 90 days.
    for (const pl of b.places || []) {
      if (pl.status === 'closed') continue;
      const risky = core.placeRisky(pl);
      const every = risky ? (pl.type === 'breeding' ? 7 : 14) : 90;
      const l = pl.inspected || null;
      const due = l ? core.addDays(l, every) : on;
      add({key: 'place_' + pl.id, kind: 'place', title: `${risky ? 'Recheck' : 'Inspect'}: ${pl.name || core.PLACE_TYPES[pl.type].label}`, detail: core.PLACE_TYPES[pl.type].label + (l ? ' · last ' + l : ''), targetType: 'place', targetId: pl.id, due: due < on ? on : due, priority: risky ? 1 : 3});
    }
    // Households not visited for 90 days
    for (const h of b.houses || []) {
      const l = last('house', h.id);
      const due = l ? core.addDays(l, 90) : on;
      add({key: 'hh_' + h.id, kind: 'house', title: `House ${h.houseNo}: ${h.head || ''}`, detail: l ? 'Last visit ' + l : 'Not visited yet', targetType: 'house', targetId: h.id, houseId: h.id, due: due < on ? on : due, priority: 3});
    }
    // Intervention and manual tasks
    for (const t of b.tasks || []) {
      if (t.status !== 'open') continue;
      add({key: 'task_' + t.id, kind: 'task', title: t.title, detail: t.detail || '', targetType: 'task', targetId: t.id, due: t.due || on, priority: t.level === 'urgent' ? 1 : t.level === 'high' ? 1 : 2});
    }
    return items.sort((a, c) => a.priority - c.priority || (a.due < c.due ? -1 : a.due > c.due ? 1 : 0));
  }
  /** Same items grouped by house so one stop covers everything in that house, in walking order. */
  function stops(items, start) {
    const by = new Map();
    for (const it of items) {
      const k = it.houseId || it.targetType + ':' + it.targetId;
      if (!by.has(k)) by.set(k, {key: k, lat: it.lat, lon: it.lon, items: [], priority: 3});
      const s = by.get(k); s.items.push(it); s.priority = Math.min(s.priority, it.priority);
    }
    return core.route(start, [...by.values()]);
  }
  return {plan, stops, KINDS, ANC, PNC};
});
