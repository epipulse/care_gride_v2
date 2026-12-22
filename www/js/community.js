/* Community side of CareGrid: what families, shops and departments (municipal / panchayat, veterinary, water supply, forest)
   do on their own phones, and the rules the sync server uses to keep each phone to its own records.
     - Families report problems on the map (filling the same place forms as enumerators) and request services.
       A volunteer checks each report before it counts; checked reports go to the right department.
     - Families order groceries from enrolled shops. Orders go straight to the shop (no checking).
     - Shops enrol themselves; a volunteer checks the shop, and families see its hygiene grade.
     - Shops keep a catalogue, receive orders, record sales and keep a credit book (the credit book is never sent to the team).
     - Department staff see only checked reports for their department (place, photo, what is wrong; never who reported).
   Rules for phones (scope): see readable() and writable(). Used by the app and by server/server.js. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else { root.CG = root.CG || {}; root.CG.community = api; }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  /** Departments that act on reports. days = expected days to fix (shown as overdue after that). */
  const AGENCIES = {
    health: {label: 'Health team', icon: '🩺'},
    municipal: {label: 'Municipal / panchayat sanitation', icon: '🏛'},
    vet: {label: 'Veterinary department', icon: '🐄'},
    water: {label: 'Water supply', icon: '🚰'},
    forest: {label: 'Forest department', icon: '🌳'}
  };

  /** What a family can report. place = the place type whose form they fill (same questions as the enumerator). */
  const REPORT_KINDS = {
    breeding: {label: 'Mosquito breeding / stagnant water', icon: '🦟', place: 'breeding', agency: 'municipal', days: 7},
    garbage: {label: 'Garbage heap / not collected', icon: '🗑️', place: 'waste', agency: 'municipal', days: 2},
    drain: {label: 'Blocked or open drain', icon: '〰️', place: 'drain', agency: 'municipal', days: 3},
    water: {label: 'Water problem (leak, dirty water, no supply)', icon: '🚰', place: 'water', agency: 'water', days: 2},
    dead_animal: {label: 'Dead animals or birds', icon: '🐦', place: null, agency: 'vet', days: 1, urgent: true},
    dogs: {label: 'Stray dogs / monkeys / animal nuisance', icon: '🐕', place: 'roaming', agency: 'municipal', days: 14},
    wildlife: {label: 'Snake, wild pig or other wild animal seen', icon: '🐍', place: 'wildlife', agency: 'forest', days: 2},
    food_shop: {label: 'Unhygienic food shop or stall', icon: '🍲', place: null, agency: 'health', days: 7},
    new_place: {label: 'Map a place (school, shop, temple, workplace…)', icon: '📍', place: '*', agency: 'health', days: 14},
    family_change: {label: 'Change in our family (birth, death, moved in / out, new phone)', icon: '👪', place: null, agency: 'health', days: 14},
    other: {label: 'Other problem', icon: '❓', place: null, agency: 'health', days: 7},
    // neighbourhood events (community-based surveillance): the volunteer visits to confirm
    nb_birth: {label: 'A baby was born nearby', icon: '👶', place: null, agency: 'health', days: 3, event: true},
    nb_death: {label: 'Someone died nearby', icon: '🕯', place: null, agency: 'health', days: 3, event: true},
    nb_sick: {label: 'Someone nearby is sick (fever, jaundice, diarrhoea, rash, long cough)', icon: '🤒', place: null, agency: 'health', days: 1, event: true, urgent: true},
    nb_bite: {label: 'Dog / animal bite', icon: '🐕', place: null, agency: 'health', days: 1, event: true, urgent: true},
    nb_snake: {label: 'Snake bite', icon: '🐍', place: null, agency: 'health', days: 1, event: true, urgent: true},
    nb_sting: {label: 'Scorpion, bee or wasp sting', icon: '🦂', place: null, agency: 'health', days: 1, event: true, urgent: true},
    nb_pregnancy: {label: 'A pregnant woman not yet seen by the ANM', icon: '🤰', place: null, agency: 'health', days: 7, event: true}
  };
  /** Extra questions for neighbourhood events (short; the volunteer confirms on a visit). */
  const EVENT_FIELDS = {
    nb_birth: [{key: 'where', label: 'Born at', type: 'select', options: ['Home', 'Government hospital / PHC', 'Private hospital', 'Not known']}, {key: 'babySex', label: 'Baby', type: 'select', options: ['Girl', 'Boy', 'Not known']}],
    nb_death: [{key: 'ageGroup', label: 'Age of the person', type: 'select', options: ['Baby under 1 year', 'Child', 'Woman during or after pregnancy', 'Adult', 'Elderly', 'Not known']}, {key: 'cause', label: 'What happened (if known)', type: 'text'}],
    nb_sick: [{key: 'symptoms', label: 'What do they have', type: 'multi', options: ['Fever', 'Yellow eyes (jaundice)', 'Loose motions / vomiting', 'Rash', 'Cough more than 2 weeks', 'Breathing difficulty', 'Fits / unconscious', 'Many people sick together']}, {key: 'howMany', label: 'How many people', type: 'number'}],
    nb_bite: [{key: 'animal', label: 'Animal', type: 'select', options: ['Street dog', 'Pet dog', 'Cat', 'Monkey', 'Wild pig', 'Cattle / buffalo', 'Other']}, {key: 'bleeding', label: 'Bleeding wound', type: 'select', options: ['Yes', 'No', 'Not known']}],
    nb_snake: [{key: 'went', label: 'Gone to hospital', type: 'select', options: ['Yes', 'On the way', 'Not yet']}, {key: 'ageGroup', label: 'Child or adult', type: 'select', options: ['Child', 'Adult']}],
    nb_sting: [{key: 'by', label: 'Stung by', type: 'select', options: ['Scorpion', 'Bee / wasp', 'Not known']}, {key: 'ageGroup', label: 'Child or adult', type: 'select', options: ['Child', 'Adult']}, {key: 'signs', label: 'Any of these now', type: 'multi', options: ['Sweating or vomiting', 'Cold hands and feet', 'Trouble breathing', 'Swollen face or lips', 'Drowsy or fainted']}],
    nb_pregnancy: [{key: 'months', label: 'Months pregnant (about)', type: 'number'}]
  };
  const FAMILY_CHANGES = ['Baby born', 'Death in the family', 'Someone moved in', 'Someone moved out', 'Marriage', 'New phone number', 'Pregnancy', 'Other'];

  /** Services a family can request. Emergencies are not requests: the app shows 108 / 112. */
  const REQUEST_KINDS = {
    home_visit: {label: 'Home visit for a sick person', icon: '🤒', role: 'ASHA / ANM', days: 1},
    bp_sugar: {label: 'BP / sugar check', icon: '🩸', role: 'Volunteer / CHO', days: 7},
    medicine: {label: 'Medicine refill (BP, sugar, TB…)', icon: '💊', role: 'CHO / ANM', days: 3},
    pregnancy: {label: 'Pregnancy check / registration', icon: '🤰', role: 'ANM', days: 7},
    vaccine: {label: 'Child vaccination query', icon: '💉', role: 'ANM', days: 7},
    nutrition: {label: 'Child not eating / growth worry', icon: '🥣', role: 'Anganwadi / ANM', days: 7},
    elderly: {label: 'Help for an elderly or bedridden person', icon: '🧓', role: 'Volunteer', days: 7},
    counselling: {label: 'Talk to someone (stress, alcohol, family problems)', icon: '💬', role: 'Counsellor / MO', days: 7},
    certificate: {label: 'Help with a scheme or certificate (birth, disability, PMJAY card)', icon: '📄', role: 'Volunteer', days: 14},
    spray: {label: 'Mosquito spray / fogging request', icon: '🌫', role: 'Environment team', days: 7},
    other: {label: 'Other', icon: '🙋', role: 'Volunteer', days: 7}
  };
  const EMERGENCY = 'For an emergency (unconscious, severe bleeding, difficulty breathing, labour pains, snake bite, scorpion sting in a child, accident) call 108 now. Police: 112.';

  /** Order life: placed -> accepted -> ready -> delivered; placed/accepted -> cancelled (by family) or declined (by shop). */
  const ORDER_NEXT = {placed: ['accepted', 'declined', 'cancelled'], accepted: ['ready', 'delivered', 'declined', 'cancelled'], ready: ['delivered', 'declined'], delivered: [], cancelled: [], declined: []};
  const canMove = (from, to) => (ORDER_NEXT[from] || []).includes(to);

  const days = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);

  /** Hygiene grade from the volunteer's checklist: A no problems, B 1-2, C 3 or more or any urgent sign. */
  function shopGrade(place, urgentChecks) {
    const probs = (place.checks || []).filter((c) => c && c !== 'none');
    if (!place.inspected) return {grade: null, problems: [], label: 'Not checked yet'};
    const urgent = probs.some((c) => (urgentChecks || []).includes(c));
    const grade = urgent || probs.length >= 3 ? 'C' : probs.length ? 'B' : 'A';
    return {grade, problems: probs, label: {A: 'A · Clean, checked by health team', B: 'B · Small problems to fix', C: 'C · Needs to improve'}[grade]};
  }

  /** Credit book (udhaar): entries {who, amount (+ given on credit, - paid back), date}. Balance per customer. */
  function creditBook(entries) {
    const by = new Map();
    for (const e of entries || []) {
      if (e.deleted) continue;
      const k = e.who || '?';
      const c = by.get(k) || {who: k, label: e.label || k, balance: 0, last: null, entries: 0};
      c.balance += +e.amount || 0; c.entries++; if (!c.last || e.date > c.last) c.last = e.date; if (e.label) c.label = e.label;
      by.set(k, c);
    }
    const list = [...by.values()].map((c) => Object.assign(c, {balance: Math.round(c.balance)})).sort((a, b) => b.balance - a.balance);
    return {list, owed: list.reduce((s, c) => s + Math.max(0, c.balance), 0)};
  }

  /** Sales summary for a shop: today, 7 and 30 days; UPI share; orders. */
  function salesSummary(purchases, orders, on) {
    const sum = (from) => { const xs = (purchases || []).filter((p) => !p.deleted && p.date >= from); return {n: xs.length, value: Math.round(xs.reduce((s, p) => s + (+p.total || 0), 0)), upi: xs.filter((p) => p.pay === 'UPI').length, families: new Set(xs.map((p) => p.familyId || p.personId).filter(Boolean)).size}; };
    const back = (n) => { const d = new Date(on); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };
    const os = (orders || []).filter((o) => !o.deleted);
    return {today: sum(on), week: sum(back(6)), month: sum(back(29)),
      orders: {open: os.filter((o) => ['placed', 'accepted', 'ready'].includes(o.status)).length, delivered30: os.filter((o) => o.status === 'delivered' && (o.deliveredOn || '') >= back(29)).length}};
  }

  /** An order total from its lines and the shop catalogue (price per unit). */
  function orderTotal(lines, catalog) {
    const price = new Map(((catalog && catalog.items) || []).map((i) => [i.key, +i.price || 0]));
    return Math.round((lines || []).reduce((s, l) => s + (+l.qty || 0) * (l.price != null ? +l.price : price.get(l.key) || 0), 0));
  }
  /** The purchase record a delivered order becomes (so family nutrition counts it). Items keyed by food when known. */
  function orderToPurchase(o, on) {
    return {familyId: o.familyId, placeId: o.shopId, shopId: o.shopId, date: on, source: 'Bought', pay: o.pay || 'Cash', orderId: o.id,
      items: (o.lines || []).filter((l) => l.food).map((l) => ({food: l.food, qty: +l.qty || 0, price: l.price != null ? +l.price * (+l.qty || 0) : null})), total: o.billTotal != null ? o.billTotal : o.total, by: 'shop'};
  }

  /** Shops for a family to order from: enrolled, nearest first, better grade first among the near ones. */
  function shopsFor(point, infos, grades, catalogs, hasPoint, distance) {
    const g = new Map((grades || []).map((x) => [x.shopId, x])), c = new Map((catalogs || []).map((x) => [x.shopId, x]));
    return (infos || []).filter((s) => !s.deleted && s.active !== false).map((s) => {
      const d = point && hasPoint(point) && hasPoint(s) ? Math.round(distance(point, s)) : null;
      const cat = c.get(s.shopId);
      return {info: s, grade: g.get(s.shopId) || null, catalog: cat || null, items: cat ? (cat.items || []).filter((i) => i.inStock !== false).length : 0, d,
        delivers: !!s.delivers && (d == null || !s.radiusM || d <= s.radiusM)};
    }).sort((a, b) => ((a.d == null) - (b.d == null)) || (Math.round((a.d || 0) / 300) - Math.round((b.d || 0) / 300)) || String((a.grade || {}).grade || 'Z').localeCompare(String((b.grade || {}).grade || 'Z')) || (a.d || 0) - (b.d || 0));
  }

  /** Reports a department should act on, oldest first, with days open and overdue flag. */
  function agencyQueue(reports, agency, on) {
    return (reports || []).filter((r) => !r.deleted && r.agency === agency && ['accepted', 'in_progress', 'done'].includes(r.status)).map((r) => {
      const K = REPORT_KINDS[r.kind] || REPORT_KINDS.other;
      const open = days(r.acceptedOn || r.reportedOn || on, on);
      return {report: r, kind: K, open, overdue: r.status !== 'done' && open > (K.days || 7)};
    }).sort((a, b) => (a.report.status === 'done') - (b.report.status === 'done') || (b.kind.urgent ? 1 : 0) - (a.kind.urgent ? 1 : 0) || b.open - a.open);
  }

  /** Team inbox counts and lists. */
  function inbox(all) {
    const live = (col) => (all[col] || []).filter((x) => !x.deleted);
    const reports = live('reports').filter((r) => r.status === 'new');
    const requests = live('requests').filter((r) => ['new', 'accepted'].includes(r.status));
    const joins = live('joins').filter((j) => j.status === 'pending');
    const fixed = live('reports').filter((r) => r.status === 'done' && !r.closedOn);
    return {reports, requests, joins, fixed, total: reports.length + requests.length + joins.length + fixed.length};
  }

  /* ---------- scope rules for phones (used by the sync server) ---------- */
  const FAMILY_WRITE = ['purchases', 'pantry', 'meals', 'requests', 'reports', 'orders', 'reminders', 'rewards'];
  const FAMILY_READ = FAMILY_WRITE.concat(['shopinfo', 'shopgrade', 'catalog', 'config', 'opd']);
  const SHOP_WRITE = ['purchases', 'catalog', 'shopinfo', 'orders', 'credit', 'rewards'];
  const SHOP_READ = SHOP_WRITE.concat(['shopgrade', 'config']);
  const CLINIC_COLS = ['consults', 'messages', 'opd', 'labs', 'stores', 'stockmoves', 'facreports', 'nursing', 'otlist', 'faccheck'];
  const TEAM_HIDDEN = ['credit', 'orders']; // a shop's credit book and families' orders stay between family and shop
  const PUBLIC = ['shopinfo', 'shopgrade', 'catalog', 'config'];
  const SENDS = {family: FAMILY_WRITE, shop: SHOP_WRITE, agency: ['reports'], clinic: CLINIC_COLS};
  const RECEIVES = {family: FAMILY_READ, shop: SHOP_READ, agency: ['reports'], clinic: CLINIC_COLS.concat(['config'])};

  /** What a department phone sees of a report: place and problem, never who reported it. */
  function forAgency(r) {
    const out = {};
    for (const k of ['id', 'col', 'rev', 'updatedAt', 'kind', 'placeType', 'agency', 'lat', 'lon', 'acc', 'photo', 'fields', 'checks', 'note', 'status', 'reportedOn', 'acceptedOn', 'checkedNote', 'action', 'placeId', 'gridId', 'landmark']) if (r[k] !== undefined) out[k] = r[k];
    return out;
  }

  /** May a phone with this scope receive this record? Returns the record (possibly trimmed) or null.
      scope: {mode: 'team'|'family'|'shop'|'agency', familyId, shopId, agency} */
  /** Collections that belong to no one grid: every team phone gets them. */
  const GRID_FREE = ['staff', 'grids', 'formdefs', 'govdata', 'placetypes', 'config', 'catalog', 'shopinfo', 'shopgrade', 'joins', 'facilities', 'stores', 'stockmoves', 'facreports', 'faccheck', 'otlist', 'consults', 'messages', 'links'];
  /** The grid a record belongs to: its gridId, else that of its house, family, person or place (get(id) looks a record up). null = no one grid. */
  function gridOfRecord(r, get, depth) {
    if (!r || GRID_FREE.includes(r.col) || (depth || 0) > 4) return null;
    if (r.gridId) return r.gridId;
    for (const k of ['houseId', 'familyId', 'personId', 'placeId', 'animalId']) {
      const p = r[k] && get ? get(r[k]) : null;
      const g = p && gridOfRecord(p, get, (depth || 0) + 1);
      if (g) return g;
    }
    return null;
  }
  /** scope.grids (team): null = all grids; an array = only records of those grids, plus records of no one grid. get(id) looks records up. */
  function readable(scope, r, get) {
    if (!r) return null;
    if (scope.mode === 'team') {
      if (TEAM_HIDDEN.includes(r.col)) return null;
      if (!Array.isArray(scope.grids)) return r;
      const g = gridOfRecord(r, get);
      return !g || scope.grids.includes(g) ? r : null;
    }
    if (scope.mode === 'family') {
      if (PUBLIC.includes(r.col)) return r;
      if (r.col === 'opd') return r.familyId && r.familyId === scope.familyId && r.shareWithFamily !== false ? forFamily(r) : null;
      return FAMILY_READ.includes(r.col) && r.familyId && r.familyId === scope.familyId ? r : null;
    }
    if (scope.mode === 'shop') return SHOP_READ.includes(r.col) && r.shopId && r.shopId === scope.shopId ? r : null;
    if (scope.mode === 'clinic') return (CLINIC_COLS.includes(r.col) && r.facilityId && r.facilityId === scope.facilityId) || r.col === 'config' ? r : null;
    if (scope.mode === 'agency') return r.col === 'reports' && r.agency === scope.agency && ['accepted', 'in_progress', 'done'].includes(r.status) ? forAgency(r) : null;
    return null;
  }

  /** May a phone write this record? cur = the server's copy {rec, from} or null; device = the phone's id.
      Returns the record to store (a merged one for orders and department updates) or null to refuse. */
  function writable(scope, r, cur, device) {
    if (!r || typeof r.id !== 'string' || typeof r.col !== 'string') return null;
    const old = cur && cur.rec;
    const bump = (x) => Object.assign(x, {rev: Math.max(+r.rev || 1, old ? (+old.rev || 1) + 1 : 1), updatedAt: r.updatedAt || new Date().toISOString()});
    if (scope.mode === 'team') return r.col === 'credit' ? null : r;
    if (scope.mode === 'family') {
      if (!FAMILY_WRITE.includes(r.col) || r.familyId !== scope.familyId) return null;
      if (!old) {
        if (r.col === 'rewards') return Object.assign({}, r, {status: 'asked', givenOn: null});
        if (r.col === 'orders') return r.status === 'placed' ? r : null;
        if (r.col === 'reports' || r.col === 'requests') return Object.assign({}, r, {status: 'new'});
        return r;
      }
      if (old.familyId !== scope.familyId) return null;
      if (r.col === 'rewards') return null; // asked once; only the team records it as given
      if (r.col === 'orders') return r.status === 'cancelled' && canMove(old.status, 'cancelled') ? bump(Object.assign({}, old, {status: 'cancelled', cancelledOn: r.cancelledOn || null})) : null;
      if (r.col === 'reports' || r.col === 'requests') return old.status === 'new' && cur.from === device ? Object.assign({}, r, {status: 'new'}) : null;
      if (r.col === 'reminders' && !(cur.from === device || old.device === device)) return bump(Object.assign({}, old, {log: r.log || old.log || {}, stopped: !!r.stopped})); // a reminder the team set: the family may tick it or stop it
      return cur.from === device || old.device === device ? r : null; // the phone that made it may update it (e.g. accept the AI's list); no other phone can
    }
    if (scope.mode === 'shop') {
      if (!SHOP_WRITE.includes(r.col)) return null;
      if (r.col === 'orders') {
        if (!old || old.shopId !== scope.shopId || !canMove(old.status, r.status) || r.status === 'cancelled') return null;
        const keep = {status: r.status, shopNote: r.shopNote, billTotal: r.billTotal, acceptedOn: r.acceptedOn, readyOn: r.readyOn, deliveredOn: r.deliveredOn};
        Object.keys(keep).forEach((k) => keep[k] === undefined && delete keep[k]);
        return bump(Object.assign({}, old, keep));
      }
      if (r.shopId !== scope.shopId || (old && old.shopId !== scope.shopId)) return null;
      if (r.col === 'rewards') return old ? null : Object.assign({}, r, {status: 'asked', givenOn: null});
      if (r.col === 'purchases' && old && cur.from !== device) return null;
      return r;
    }
    if (scope.mode === 'family' || scope.mode === 'shop') { /* handled above */ }
    if (scope.mode === 'clinic') {
      if (!CLINIC_COLS.includes(r.col) || r.facilityId !== scope.facilityId) return null;
      if (r.col === 'consults' && !old && r.followUp) r = Object.assign({}, r, {followUp: {date: r.followUp.date, what: r.followUp.what, done: false}});
      if (r.col === 'messages') return old ? null : Object.assign({}, r, {from: 'clinic'});
      if (r.col === 'stockmoves') { // a ledger: lines are added, never changed, except marking a delivery as received
        if (!old) return r;
        return old.facilityId === scope.facilityId && old.type === 'transfer_in' && old.pending ? bump(Object.assign({}, old, {pending: false, receivedOn: r.receivedOn || null})) : null;
      }
      if (r.col !== 'consults') { if (old && old.facilityId !== scope.facilityId) return null; return old ? Object.assign({}, r, {familyId: old.familyId || r.familyId || null}) : r; }
      if (!old) return r.direction === 'facility-to-field' ? r : null;
      if (old.facilityId !== scope.facilityId) return null;
      const keep = {};
      for (const k of CONSULT_CLINIC_FIELDS) if (r[k] !== undefined) keep[k] = r[k];
      if (keep.followUp) { const o = old.followUp || {}; keep.followUp = {date: keep.followUp.date, what: keep.followUp.what, done: !!o.done, doneOn: o.doneOn || null, result: o.result || '', doneById: o.doneById || null}; } // only the field team marks it done
      return bump(Object.assign({}, old, keep));
    }
    if (scope.mode === 'agency') {
      if (r.col !== 'reports' || !old || old.agency !== scope.agency || !['accepted', 'in_progress', 'done'].includes(old.status) || !['in_progress', 'done'].includes(r.status)) return null;
      return bump(Object.assign({}, old, {status: r.status, action: r.action || old.action || null, doneOn: r.status === 'done' ? (r.doneOn || null) : null}));
    }
    if (scope.mode === 'limited') { // old shared upload-only tokens
      return ['purchases', 'pantry', 'meals'].includes(r.col) && (!cur || cur.from === device) ? r : null;
    }
    return null;
  }

  /** What a family phone sees of a visit to the facility: the prescription, what was given, advice and the next date.
      Never the diagnosis, findings or lab results (those stay with the health team). */
  function forFamily(o) {
    const keep = ['id', 'col', 'rev', 'updatedAt', 'familyId', 'personId', 'date', 'facilityName', 'rx', 'dispensed', 'pharmacy', 'givenOn', 'advice', 'followUp', 'doctor', 'shareWithFamily'];
    const out = {}; for (const k of keep) if (o[k] !== undefined) out[k] = o[k];
    out.patient = {name: (o.patient || {}).name || ''};
    return out;
  }
  /* ---------- consultations: field worker <-> doctor / ANM / CHO at the sub-centre, PHC or hospital ---------- */
  const CONSULT_TO = ['Medical Officer', 'ANM', 'CHO (Community Health Officer)', 'Staff nurse', 'Specialist', 'Counsellor'];
  const CONSULT_URGENCY = ['Emergency: sending now', 'Today', 'This week', 'Routine'];
  const CONSULT_ACTIONS = {advice: 'Advice: the field worker manages at home', come: 'Come to the facility on a date', refer: 'Refer to a higher centre', visit: 'Home visit by the ANM / CHO', tests: 'Tests first, then review'};
  const CONSULT_CLINIC_FIELDS = ['repliedAt', 'status', 'advice', 'action', 'comeOn', 'referTo', 'rx', 'doctor', 'regNo', 'seenBy', 'seenOn', 'followUp', 'readField'];
  /** A short patient summary the field worker sends with a consultation (only what the doctor needs). */
  function snapshot(p, ctx) {
    ctx = ctx || {};
    return {name: p.name, sexAge: ctx.sexAge || '', hdssId: p.hdssId || '', village: ctx.village || '', phone: p.phone || ctx.phone || '', conditions: (p.conditions || []).filter((c) => c && !/^none$/i.test(c)),
      pregnant: !!ctx.pregnant, lmp: ctx.pregnant ? p.lmp || null : null, vitals: ctx.vitals || null, medicines: ctx.medicines || []};
  }
  const consultState = (c) => (c.status === 'closed' ? 'closed' : c.followUp && c.followUp.date && !c.followUp.done ? 'followup' : c.status === 'advised' ? 'advised' : c.status === 'seen' ? 'seen' : 'waiting');

  return {forFamily, EVENT_FIELDS, CONSULT_TO, CONSULT_URGENCY, CONSULT_ACTIONS, CONSULT_CLINIC_FIELDS, snapshot, consultState, AGENCIES, REPORT_KINDS, FAMILY_CHANGES, REQUEST_KINDS, EMERGENCY, ORDER_NEXT, canMove, shopGrade, creditBook, salesSummary, orderTotal, orderToPurchase,
    shopsFor, agencyQueue, inbox, GRID_FREE, gridOfRecord, readable, writable, forAgency, SENDS, RECEIVES, TEAM_HIDDEN};
});
