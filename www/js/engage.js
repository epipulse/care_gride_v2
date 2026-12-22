/* Keeping people involved: points, levels and gifts, and reminders (the Dawai Dost way).
   Points
     - Earned only for things the health team has checked: a report counts once the volunteer accepts it (more when the
       problem is confirmed fixed), never for a rejected or unchecked one. Daily and weekly caps stop padding.
     - Families: reports of problems and neighbourhood events (birth, death, someone sick, dog bite, breeding site...),
       meal photos, stock checks, food records, medicines taken on time.
     - Shops: sales recorded, orders delivered, keeping the price list up to date, a good hygiene grade.
     - Staff and volunteers (records carry the staff name in by): houses listed, visits, forms, reports checked, requests and doctors' follow-ups done.
     - Levels with a gift at each level. Gifts are useful health items, never cash; the manager sets the list (config record
       'gifts'); funds can come from Panchayat / NHM IEC / CSR. The family asks for the gift; staff hand it over and record it.
   Reminders (collection 'reminders')
     - Medicines (morning / afternoon / night or set times, before / after food), appointments, vaccine doses, tests,
       refills, weekly stock check and daily meal photo. Families add their own; staff and doctors can add them for a family.
     - On the phone they are real notifications (Capacitor LocalNotifications, repeating daily); in a browser, a
       notification while the app is open and a card on the home screen. Ticking "Taken" keeps a log. */
(function (root, factory) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const api = isNode ? factory(require('./core.js'), require('./community.js')) : factory(root.CG.core, root.CG.community);
  if (isNode) module.exports = api; else { root.CG = root.CG || {}; root.CG.engage = api; }
})(typeof window !== 'undefined' ? window : globalThis, function (core, CM) {
  'use strict';

  /** Points for a checked report, by kind. Fixed (confirmed by the volunteer) adds FIXED_BONUS. */
  const REPORT_POINTS = {breeding: 20, garbage: 10, drain: 10, water: 15, dead_animal: 30, dogs: 10, wildlife: 10, food_shop: 10, new_place: 10, family_change: 15, other: 5,
    nb_birth: 30, nb_death: 30, nb_sick: 25, nb_bite: 30, nb_snake: 30, nb_sting: 25, nb_pregnancy: 25};
  const FIXED_BONUS = 10;
  const CHECKED = ['accepted', 'in_progress', 'done', 'closed'];

  const LEVELS = [
    {n: 1, min: 0, name: 'Starter', icon: '🌱'},
    {n: 2, min: 100, name: 'Health Friend (Swasthya Mitra)', icon: '🥉'},
    {n: 3, min: 300, name: 'Health Guardian', icon: '🥈'},
    {n: 4, min: 700, name: 'Health Champion', icon: '🥇'},
    {n: 5, min: 1500, name: 'Community Hero', icon: '🏆'},
    {n: 6, min: 3000, name: 'Community Legend', icon: '💎'}
  ];
  /** Default gifts per level (the manager can change them). Useful health items, never cash. */
  const GIFTS = {
    family: {2: 'Certificate + soap and hand-wash kit', 3: 'Mosquito net (LLIN) or steel water bottle', 4: 'First-aid kit + kitchen-garden seed kit', 5: 'Steel water filter + recognition at the Gram Sabha', 6: 'Community Hero award + family health check-up camp priority'},
    shop: {2: 'Certificate + caps and gloves for food handlers', 3: 'Covered dustbins + food covers', 4: 'Help with FSSAI registration + "Checked shop" board', 5: 'Featured at the top of the families\' shop list for a month', 6: 'Recognition at the Gram Sabha + hygiene rating support'},
    staff: {2: 'Certificate', 3: 'Field kit bag', 4: 'Torch + umbrella + raincoat', 5: 'Recognition by the Medical Officer', 6: 'Best volunteer award'}
  };

  const day = (r) => String(r.date || r.reportedOn || (r.updatedAt || '').slice(0, 10) || '');
  const week = (d) => { const x = new Date(d); if (isNaN(x)) return d; const j = new Date(x.getFullYear(), 0, 1); return x.getFullYear() + '-' + Math.ceil(((x - j) / 864e5 + j.getDay() + 1) / 7); };
  /** Cap: at most n events per day (or week) count. */
  function capped(list, n, by) {
    const seen = {}, out = [];
    for (const r of list.slice().sort((a, b) => (day(a) < day(b) ? -1 : 1))) { const k = by(r); seen[k] = (seen[k] || 0) + 1; if (seen[k] <= n) out.push(r); }
    return out;
  }

  /** Points events for a family from its own records. Returns [{date, pts, what}] newest first. */
  function familyEvents(d) {
    const ev = [], add = (date, pts, what) => { if (pts) ev.push({date, pts, what}); };
    for (const r of (d.reports || []).filter((x) => !x.deleted && CHECKED.includes(x.status))) {
      const K = CM.REPORT_KINDS[r.kind] || {label: r.kind};
      add(r.acceptedOn || day(r), REPORT_POINTS[r.kind] || 5, 'Report checked: ' + K.label);
      if (r.status === 'closed') add(r.closedOn || day(r), FIXED_BONUS, 'Problem fixed: ' + K.label);
    }
    for (const m of capped((d.meals || []).filter((x) => !x.deleted), 1, day)) add(day(m), m.photo ? 3 : 1, 'Meal logged');
    for (const c of capped((d.pantry || []).filter((x) => !x.deleted), 1, (x) => week(day(x)))) add(day(c), 5, 'Stock check');
    for (const p of capped((d.purchases || []).filter((x) => !x.deleted && x.by !== 'shop'), 2, day)) add(day(p), (p.items || []).length ? 2 : 1, 'Food record');
    for (const r of d.reminders || []) for (const dt of capped(Object.keys(r.log || {}).map((x) => ({date: x})), 1, day).map((x) => x.date)) if (r.kind === 'medicine') add(dt, 1, 'Medicines taken on time');
    return dedupeDays(ev, 'Medicines taken on time', 2).sort((a, b) => (a.date < b.date ? 1 : -1));
  }
  /** Points events for a shop. */
  function shopEvents(d) {
    const ev = [], add = (date, pts, what) => { if (pts) ev.push({date, pts, what}); };
    for (const p of capped((d.purchases || []).filter((x) => !x.deleted && x.shopId === d.shopId), 20, day)) add(day(p), 1, 'Sale recorded');
    for (const o of (d.orders || []).filter((x) => x.status === 'delivered')) add(o.deliveredOn || day(o), 3, 'Order delivered');
    for (const c of capped((d.catalogUpdates || []).map((x) => ({date: x})), 1, (x) => week(x.date))) add(c.date, 5, 'Price list kept up to date');
    for (const g of d.grades || []) add(g.inspected, {A: 50, B: 20}[g.grade] || 0, 'Hygiene grade ' + g.grade);
    return ev.sort((a, b) => (a.date < b.date ? 1 : -1));
  }
  /** Points events for a staff member or volunteer (by = their staff id). */
  function staffEvents(d, staff) {
    staff = typeof staff === 'string' ? {id: staff, name: staff} : staff || {};
    const staffId = staff.id;
    const ev = [], add = (date, pts, what) => { if (pts) ev.push({date, pts, what}); };
    const mine = (x) => !x.deleted && (x.by === staff.name || x.by === staff.id);
    for (const h of (d.houses || []).filter(mine)) add(day(h) || (h.createdAt || '').slice(0, 10), 5, 'House listed');
    for (const v of capped((d.visits || []).filter(mine), 30, day)) add(day(v), 2, 'Visit');
    for (const r of capped((d.responses || []).filter(mine), 30, day)) add(day(r) || (r.createdAt || '').slice(0, 10), 3, 'Form filled');
    for (const r of (d.reports || []).filter((x) => x.checkedBy === staffId || (x.acceptedBy === staffId))) add(r.acceptedOn, 2, 'Report checked');
    for (const r of (d.requests || []).filter((x) => x.status === 'done' && x.takenById === staffId)) add(r.doneOn, 5, 'Request done');
    for (const c of (d.consults || []).filter((x) => x.followUp && x.followUp.done && x.followUp.doneById === staffId)) add(x2(c.followUp.doneOn), 5, 'Doctor\'s follow-up done');
    return ev.sort((a, b) => (a.date < b.date ? 1 : -1));
  }
  const x2 = (v) => v || '';
  function dedupeDays(ev, what, max) { const n = {}; return ev.filter((e) => { if (e.what !== what) return true; n[e.date] = (n[e.date] || 0) + 1; return n[e.date] <= max; }); }

  /** Total, level, progress to the next level, and gifts earned. who: 'family' | 'shop' | 'staff'. */
  function standing(events, who, catalogue, claims) {
    const total = (events || []).reduce((s, e) => s + e.pts, 0);
    const lv = LEVELS.filter((l) => total >= l.min).slice(-1)[0], next = LEVELS.find((l) => l.min > total) || null;
    const gifts = Object.assign({}, GIFTS[who] || {}, (catalogue || {})[who] || {});
    const claimed = new Map((claims || []).filter((c) => !c.deleted).map((c) => [c.level, c]));
    const earned = LEVELS.filter((l) => l.n >= 2 && l.n <= lv.n && gifts[l.n]).map((l) => ({level: l.n, name: l.name, icon: l.icon, gift: gifts[l.n], claim: claimed.get(l.n) || null}));
    return {total, level: lv, next, toNext: next ? next.min - total : 0, pct: next ? Math.round(((total - lv.min) / (next.min - lv.min)) * 100) : 100, gifts: earned,
      week: (events || []).filter((e) => e.date >= core.addDays(core.today(), -6)).reduce((s, e) => s + e.pts, 0)};
  }

  /* ---------- reminders ---------- */
  const REMINDER_KINDS = {medicine: {label: 'Medicine', icon: '💊'}, appointment: {label: 'Appointment / follow-up visit', icon: '🏥'}, vaccine: {label: 'Vaccine dose', icon: '💉'},
    test: {label: 'Test (BP, sugar, Hb…)', icon: '🩸'}, refill: {label: 'Refill medicines', icon: '🔁'}, stock: {label: 'Stock check before shopping', icon: '🧮'}, meal: {label: 'Meal photo', icon: '📷'}, other: {label: 'Reminder', icon: '⏰'}};
  const SLOTS = {morning: '08:00', afternoon: '13:30', night: '20:30'};
  /** Is a reminder due on this day? A repeating one from its start to its end, a one-off on its date; weekly on its weekday. */
  function dueOn(r, on) {
    if (!r || r.deleted || r.stopped) return false;
    if (r.repeat === 'once') return r.date === on;
    if (r.start && on < r.start) return false;
    if (r.until && on > r.until) return false;
    if (r.repeat === 'weekly') return new Date(on).getDay() === (r.weekday != null ? +r.weekday : 0);
    return true; // daily
  }
  /** Today's list: [{r, time, done}] sorted by time. */
  function today(reminders, on) {
    const out = [];
    for (const r of reminders || []) if (dueOn(r, on)) for (const t of (r.times && r.times.length ? r.times : ['09:00'])) out.push({r, time: t, done: !!((r.log || {})[on] || []).includes && ((r.log || {})[on] || []).includes(t)});
    return out.sort((a, b) => (a.time < b.time ? -1 : 1));
  }
  const tick = (r, on, time) => { const log = Object.assign({}, r.log || {}); const d = new Set(log[on] || []); d.has(time) ? d.delete(time) : d.add(time); log[on] = [...d]; return log; };
  /** Notifications to schedule (Capacitor LocalNotifications format). Repeating ones use {on:{hour,minute}}, others {at}. */
  function notifications(reminders, now, labelOf) {
    now = now || new Date();
    const list = []; let id = 2000;
    for (const r of reminders || []) {
      if (r.deleted || r.stopped || (r.until && r.until < core.today())) continue;
      const K = REMINDER_KINDS[r.kind] || REMINDER_KINDS.other;
      const title = K.icon + ' ' + (r.title || K.label) + (r.who ? ' · ' + r.who : ''), body = [r.note, r.food ? r.food + ' food' : ''].filter(Boolean).join(' · ');
      for (const t of (r.times && r.times.length ? r.times : ['09:00'])) {
        const [h, m] = t.split(':').map(Number);
        id++;
        if (r.repeat === 'once') {
          const [y, mo, d] = String(r.date).split('-').map(Number), at = new Date(y, mo - 1, d, h, m), eve = new Date(y, mo - 1, d - 1, 19, 0);
          if (eve > now) list.push({id: id + 5000, title: 'Tomorrow ' + t + ': ' + title, body, schedule: {at: eve.toISOString()}, extra: {rid: r.id}});
          if (at > now) list.push({id, title, body, schedule: {at: at.toISOString()}, extra: {rid: r.id}});
        } else if (r.repeat === 'weekly') list.push({id, title, body, schedule: {on: {weekday: ((r.weekday != null ? +r.weekday : 0) + 1), hour: h, minute: m}, repeats: true}, extra: {rid: r.id}});
        else list.push({id, title, body, schedule: {on: {hour: h, minute: m}, repeats: true}, extra: {rid: r.id}});
      }
    }
    return list.slice(0, 60); // Android keeps a limited number of scheduled alarms per app
  }

  return {REPORT_POINTS, FIXED_BONUS, LEVELS, GIFTS, familyEvents, shopEvents, staffEvents, standing, REMINDER_KINDS, SLOTS, dueOn, today, tick, notifications};
});
