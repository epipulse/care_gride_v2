/* Medicines and supplies: from the district store down to the ASHA / volunteer kit, and from the kit to the person or the site.
   - Stores form a tree: district warehouse → CHC / block → PHC → sub-centre / AAM → ASHA / volunteer kit (also camps).
   - A ledger of stock moves (records in the `stockmoves` collection), never edited: receipt, issue (out of one store, into
     another, "in transit" until received), dispense (to a person), use (at a place, e.g. temephos at a breeding site),
     adjust, expired / damaged, return. Stock on hand is always worked out from the ledger, so sync never loses stock.
   - Batches and expiry: issue and dispense pick the earliest-expiring batch first (FEFO).
   - Min-max (months of stock by level): indent = max − (stock on hand + in transit), plus what open field responses need.
   - Redistribution: surplus or near-expiry stock in one store is matched to shortage in another before ordering.
   - Utilisation linked to people: IFA for pregnant women, albendazole for children, ORS + zinc for diarrhoea, and so on.
   Max / min months are planning defaults (common practice; state DVDMS settings may differ). */
(function (root, factory) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const api = isNode ? factory(require('./core.js')) : factory(root.CG.core);
  if (isNode) module.exports = api; else { root.CG = root.CG || {}; root.CG.stock = api; }
})(typeof window !== 'undefined' ? window : globalThis, function (core) {
  'use strict';
  /** Catalogue. unit = smallest unit counted. use: who it is for (shown when dispensing). */
  const ITEMS = [
    {id: 'paracetamol', name: 'Paracetamol 500 mg tablet', unit: 'tablet', cat: 'Medicine', use: 'Fever, pain'},
    {id: 'paracetamol_syr', name: 'Paracetamol syrup 125 mg/5 ml', unit: 'bottle', cat: 'Medicine', use: 'Fever in children'},
    {id: 'ors', name: 'ORS packet (WHO low osmolarity)', unit: 'packet', cat: 'Medicine', use: 'Diarrhoea, dehydration'},
    {id: 'zinc', name: 'Zinc 20 mg dispersible tablet', unit: 'tablet', cat: 'Medicine', use: 'Diarrhoea in children (14 days)'},
    {id: 'ifa_adult', name: 'IFA tablet (60 mg iron + 500 µg folic acid, red)', unit: 'tablet', cat: 'Medicine', use: 'Pregnant / lactating women, women 20-49 (Anemia Mukt Bharat)'},
    {id: 'ifa_wifs', name: 'IFA tablet, adolescent (blue)', unit: 'tablet', cat: 'Medicine', use: 'Adolescents 10-19, weekly'},
    {id: 'ifa_child', name: 'IFA tablet, child (pink)', unit: 'tablet', cat: 'Medicine', use: 'Children 5-9, weekly'},
    {id: 'ifa_syrup', name: 'IFA syrup', unit: 'bottle', cat: 'Medicine', use: 'Children 6-59 months, twice weekly'},
    {id: 'albendazole', name: 'Albendazole 400 mg tablet', unit: 'tablet', cat: 'Medicine', use: 'Deworming 1-19 years (half tablet 1-2 y), every 6 months'},
    {id: 'calcium', name: 'Calcium 500 mg tablet', unit: 'tablet', cat: 'Medicine', use: 'Pregnancy (from 14 weeks) and lactation'},
    {id: 'vita', name: 'Vitamin A syrup (100,000 IU/ml)', unit: 'bottle', cat: 'Medicine', use: '9 months - 5 years, every 6 months'},
    {id: 'cotrim', name: 'Cotrimoxazole paediatric tablet', unit: 'tablet', cat: 'Medicine', use: 'As advised by the ANM / MO'},
    {id: 'amlodipine', name: 'Amlodipine 5 mg tablet', unit: 'tablet', cat: 'Medicine', use: 'Hypertension (on MO prescription)'},
    {id: 'metformin', name: 'Metformin 500 mg tablet', unit: 'tablet', cat: 'Medicine', use: 'Diabetes (on MO prescription)'},
    {id: 'chloroquine', name: 'Chloroquine 250 mg tablet', unit: 'tablet', cat: 'Medicine', use: 'P. vivax malaria (RDT / smear positive)'},
    {id: 'primaquine', name: 'Primaquine 7.5 mg tablet', unit: 'tablet', cat: 'Medicine', use: 'Malaria radical cure (no pregnancy, no infant)'},
    {id: 'act', name: 'ACT (artesunate + SP) adult pack', unit: 'pack', cat: 'Medicine', use: 'P. falciparum malaria'},
    {id: 'rdt_malaria', name: 'Malaria RDT (bivalent)', unit: 'test', cat: 'Diagnostic', use: 'Fever in a malaria area'},
    {id: 'hb_strip', name: 'Haemoglobin test strip / cuvette', unit: 'test', cat: 'Diagnostic', use: 'Anaemia screening'},
    {id: 'glucose_strip', name: 'Glucometer strip', unit: 'test', cat: 'Diagnostic', use: 'Diabetes screening'},
    {id: 'sputum_cup', name: 'Sputum container', unit: 'piece', cat: 'Diagnostic', use: 'TB testing'},
    {id: 'preg_kit', name: 'Pregnancy test kit (Nischay)', unit: 'test', cat: 'Diagnostic', use: 'Early pregnancy detection'},
    {id: 'temephos', name: 'Temephos 50% EC (for water containers)', unit: 'treatment', cat: 'Vector control', use: 'Aedes larvae in water that cannot be emptied'},
    {id: 'bti', name: 'Bti larvicide', unit: 'treatment', cat: 'Vector control', use: 'Anopheles / Culex larvae in pools and drains'},
    {id: 'llin', name: 'Long-lasting insecticidal net (LLIN)', unit: 'net', cat: 'Vector control', use: 'Malaria areas: 1 per 2 people'},
    {id: 'chlorine_tab', name: 'Chlorine tablet (NaDCC) for 20 L', unit: 'tablet', cat: 'Water', use: 'Household water disinfection'},
    {id: 'bleach', name: 'Bleaching powder', unit: 'kg', cat: 'Water', use: 'Well / tank chlorination'},
    {id: 'condom', name: 'Condom (Nirodh)', unit: 'piece', cat: 'Family planning', use: 'Contraception'},
    {id: 'ocp', name: 'Oral contraceptive pill (Mala-N)', unit: 'cycle', cat: 'Family planning', use: 'Contraception'},
    {id: 'sanitary_pad', name: 'Sanitary napkin pack', unit: 'pack', cat: 'Hygiene', use: 'Adolescent girls (menstrual hygiene scheme)'},
    {id: 'iec_leaflet', name: 'IEC leaflet / handbill', unit: 'piece', cat: 'IEC', use: 'Health messages'},
    {id: 'n95', name: 'N95 / P2 respirator', unit: 'piece', cat: 'PPE', use: 'Workers exposed to dust'}
  ];
  const item = (id) => ITEMS.find((x) => x.id === id) || {id, name: id, unit: 'unit', cat: 'Other'};
  /** Store levels with planning min / max months of stock. */
  const LEVELS = [
    {id: 'district', label: 'District warehouse', min: 3, max: 6},
    {id: 'block', label: 'CHC / block store', min: 2, max: 4},
    {id: 'phc', label: 'PHC store', min: 1, max: 3},
    {id: 'sc', label: 'Sub-centre / AAM', min: 1, max: 2},
    {id: 'kit', label: 'ASHA / volunteer kit', min: 0.5, max: 1},
    {id: 'camp', label: 'Camp / mobile team', min: 0, max: 0}
  ];
  const level = (id) => LEVELS.find((l) => l.id === id) || LEVELS[3];
  const MOVE_TYPES = {receipt: +1, transfer_in: +1, return_in: +1, adjust_plus: +1, transfer_out: -1, dispense: -1, use: -1, expired: -1, damaged: -1, adjust_minus: -1, return_out: -1};

  /* ---------- stock on hand ---------- */
  const counts = (m) => !(m.type === 'transfer_in' && m.pending);
  /** Batches in a store: [{itemId, batch, expiry, qty}] with qty > 0, earliest expiry first. */
  function batches(moves, storeId) {
    const k = {};
    for (const m of moves || []) {
      if (m.storeId !== storeId || m.deleted || !counts(m)) continue;
      const key = m.itemId + '|' + (m.batch || '') + '|' + (m.expiry || '');
      const b = k[key] = k[key] || {itemId: m.itemId, batch: m.batch || '', expiry: m.expiry || '', qty: 0};
      b.qty += (MOVE_TYPES[m.type] || 0) * Math.abs(+m.qty || 0);
    }
    return Object.values(k).filter((b) => b.qty > 0).sort((a, b) => (a.expiry || '9999') < (b.expiry || '9999') ? -1 : 1);
  }
  /** Pending (in transit) quantity into a store, per item. */
  function inTransit(moves, storeId) {
    const t = {};
    for (const m of moves || []) if (m.storeId === storeId && m.type === 'transfer_in' && m.pending && !m.deleted) t[m.itemId] = (t[m.itemId] || 0) + Math.abs(+m.qty || 0);
    return t;
  }
  /** Average monthly consumption (dispense + use + transfers out to lower stores) over the last `days` (default 90). */
  function amc(moves, storeId, itemId, on, days) {
    on = on || core.today(); days = days || 90;
    const from = core.addDays(on, -days);
    let n = 0, first = null;
    for (const m of moves || []) {
      if (m.storeId !== storeId || m.itemId !== itemId || m.deleted || m.date > on) continue;
      if (!first || m.date < first) first = m.date;
      if (m.date >= from && ['dispense', 'use', 'transfer_out'].includes(m.type)) n += Math.abs(+m.qty || 0);
    }
    if (!first) return 0;
    const span = Math.max(30, Math.min(days, core.daysBetween(first, on) || 30));
    return Math.round((n / span) * 30.4 * 10) / 10;
  }
  /** Full status of a store: one row per item that ever moved there. */
  function storeStatus(store, moves, on, extraNeed) {
    on = on || core.today();
    const L = level(store.level);
    const bs = batches(moves, store.id), tr = inTransit(moves, store.id);
    const ids = new Set((moves || []).filter((m) => m.storeId === store.id).map((m) => m.itemId).concat(Object.keys(extraNeed || {})));
    return [...ids].map((id) => {
      const mine = bs.filter((b) => b.itemId === id);
      const soh = mine.reduce((s, b) => s + b.qty, 0);
      const a = amc(moves, store.id, id, on);
      const minQ = Math.ceil(a * (store.minMonths != null ? store.minMonths : L.min)), maxQ = Math.ceil(a * (store.maxMonths != null ? store.maxMonths : L.max));
      const expired = mine.filter((b) => b.expiry && b.expiry < on).reduce((s, b) => s + b.qty, 0);
      const soon = mine.filter((b) => b.expiry && b.expiry >= on && core.daysBetween(on, b.expiry) <= 90);
      const usable = soh - expired;
      const need = (extraNeed || {})[id] || 0;
      const indent = Math.max(0, maxQ + need - usable - (tr[id] || 0));
      const state = usable <= 0 && (a > 0 || need > 0) ? 'stockout' : usable < minQ || usable < need ? 'low' : maxQ && usable > maxQ * 1.5 ? 'excess' : 'ok';
      return {itemId: id, item: item(id), soh: usable, expired, inTransit: tr[id] || 0, amc: a, mos: a ? Math.round((usable / a) * 10) / 10 : null, min: minQ, max: maxQ, need, indent, state,
        nextExpiry: (mine.find((b) => b.expiry && b.expiry >= on) || {}).expiry || '', expiringSoon: soon.reduce((s, b) => s + b.qty, 0), batches: mine};
    }).sort((x, y) => ({stockout: 0, low: 1, excess: 3, ok: 2}[x.state] - {stockout: 0, low: 1, excess: 3, ok: 2}[y.state]) || x.item.name.localeCompare(y.item.name));
  }
  /** FEFO pick: which batches to take `qty` from. Expired batches are never picked. Returns {picks, short}. */
  function pick(moves, storeId, itemId, qty, on) {
    on = on || core.today();
    const out = [];
    let left = qty;
    for (const b of batches(moves, storeId).filter((x) => x.itemId === itemId && !(x.expiry && x.expiry < on))) {
      if (left <= 0) break;
      const q = Math.min(b.qty, left);
      out.push({batch: b.batch, expiry: b.expiry, qty: q}); left -= q;
    }
    return {picks: out, short: Math.max(0, left)};
  }
  /** Move records for a transfer (FEFO), out of `from` and pending into `to`. */
  function transfer(moves, from, to, itemId, qty, on, extra) {
    on = on || core.today();
    const p = pick(moves, from.id, itemId, qty, on);
    const tid = 'tr_' + Math.random().toString(36).slice(2, 10);
    const recs = [];
    for (const b of p.picks) {
      recs.push(Object.assign({storeId: from.id, itemId, qty: b.qty, batch: b.batch, expiry: b.expiry, type: 'transfer_out', toStoreId: to.id, transferId: tid, date: on}, extra || {}));
      recs.push(Object.assign({storeId: to.id, itemId, qty: b.qty, batch: b.batch, expiry: b.expiry, type: 'transfer_in', fromStoreId: from.id, transferId: tid, date: on, pending: true}, extra || {}));
    }
    return {moves: recs, short: p.short, transferId: tid};
  }
  /** Move records to give `qty` to a person (dispense) or use at a place (use), FEFO. */
  function consume(moves, store, itemId, qty, target, on, extra) {
    on = on || core.today();
    const p = pick(moves, store.id, itemId, qty, on);
    const t = target.type === 'person' ? {type: 'dispense', personId: target.id} : {type: 'use', placeId: target.id};
    return {moves: p.picks.map((b) => Object.assign({storeId: store.id, itemId, qty: b.qty, batch: b.batch, expiry: b.expiry, date: on}, t, extra || {})), short: p.short};
  }
  /** Indent (request to the parent store) for one store. */
  function indent(store, moves, on, extraNeed) {
    return storeStatus(store, moves, on, extraNeed).filter((r) => r.indent > 0).map((r) => ({itemId: r.itemId, name: r.item.name, unit: r.item.unit, qty: r.indent, soh: r.soh, amc: r.amc, need: r.need}));
  }
  /** Children and all descendants of a store. */
  function descendants(stores, id) {
    const out = [];
    const walk = (pid) => { for (const s of stores.filter((x) => x.parentId === pid && !x.deleted)) { out.push(s); walk(s.id); } };
    walk(id);
    return out;
  }
  /** Stock of a store plus everything below it (higher-level visibility). {itemId: {own, below, total}} */
  function rollup(stores, moves, id, on) {
    const t = {};
    const add = (sid, k) => { for (const b of batches(moves, sid)) if (!(b.expiry && b.expiry < (on || core.today()))) { const r = t[b.itemId] = t[b.itemId] || {own: 0, below: 0, total: 0}; r[k] += b.qty; r.total += b.qty; } };
    add(id, 'own');
    for (const s of descendants(stores, id)) add(s.id, 'below');
    return t;
  }
  /** Redistribution: move surplus (above max) or near-expiry stock (that will not be used before expiry) to stores that are short.
      Same parent first (shortest trip), then any. Returns [{from, to, itemId, qty, why}]. */
  function redistribute(stores, moves, on) {
    on = on || core.today();
    const st = Object.fromEntries(stores.filter((s) => !s.deleted).map((s) => [s.id, storeStatus(s, moves, on)]));
    const give = [], take = [];
    for (const s of stores.filter((x) => !x.deleted)) for (const r of st[s.id] || []) {
      const useBeforeExpiry = r.nextExpiry ? Math.floor((core.daysBetween(on, r.nextExpiry) / 30.4) * r.amc) : Infinity; // not used here at all = none will be used
      const surplus = Math.max(r.max ? r.soh - r.max : 0, r.expiringSoon ? r.expiringSoon - useBeforeExpiry : 0);
      if (surplus > 0 && r.soh > 0) give.push({store: s, itemId: r.itemId, qty: Math.min(surplus, r.soh), why: r.expiringSoon > useBeforeExpiry ? 'expires ' + r.nextExpiry + ' before it can be used here' : 'above maximum'});
      if (r.state === 'stockout' || r.state === 'low') take.push({store: s, itemId: r.itemId, qty: Math.max(1, r.max - r.soh - r.inTransit)});
    }
    const out = [];
    for (const t of take) {
      const cands = give.filter((g) => g.itemId === t.itemId && g.store.id !== t.store.id && g.qty > 0).sort((a, b) => (a.store.parentId === t.store.parentId ? -1 : 0) - (b.store.parentId === t.store.parentId ? -1 : 0));
      let left = t.qty;
      for (const g of cands) {
        if (left <= 0) break;
        const q = Math.min(g.qty, left);
        out.push({from: g.store, to: t.store, itemId: t.itemId, qty: q, why: g.why}); g.qty -= q; left -= q;
      }
    }
    return out;
  }
  /** Alerts across stores (same shape as surveillance.suggest). */
  function suggest(stores, moves, on, needsByStore) {
    on = on || core.today();
    const out = [];
    const add = (s) => out.push(Object.assign({level: 'routine', targets: [], refs: ['fdsi2015', 'logistics2011'], actions: [], dueDays: 7}, s, {due: core.addDays(on, s.dueDays || 7)}));
    for (const s of stores.filter((x) => !x.deleted)) {
      const rows = storeStatus(s, moves, on, (needsByStore || {})[s.id]);
      const out0 = rows.filter((r) => r.state === 'stockout'), low = rows.filter((r) => r.state === 'low'), exp = rows.filter((r) => r.expired > 0), soon = rows.filter((r) => r.expiringSoon > 0);
      if (out0.length) add({key: 'so_' + s.id + '_' + on.slice(0, 7), level: 'high', title: `Stock-out at ${s.name}: ${out0.map((r) => r.item.name.split(' (')[0]).join(', ')}`, why: 'Items used here are finished; patients and field responses will be missed.', actions: ['Send the indent today; ask a nearby store for a transfer (see Redistribution)'], targets: [{type: 'store', id: s.id}], dueDays: 2});
      if (low.length) add({key: 'low_' + s.id + '_' + on.slice(0, 7), title: `Low stock at ${s.name}: ${low.length} item(s)`, why: low.map((r) => `${r.item.name.split(' (')[0]} ${r.soh} (min ${r.min}${r.need ? ', field need ' + r.need : ''})`).join('; '), actions: ['Raise the indent to the parent store'], targets: [{type: 'store', id: s.id}]});
      if (exp.length) add({key: 'exp_' + s.id + '_' + on.slice(0, 7), level: 'high', title: `Expired stock at ${s.name}`, why: exp.map((r) => `${r.item.name.split(' (')[0]} ${r.expired}`).join('; '), actions: ['Separate and label it; record as expired; return / dispose as per the store rules. Never dispense.'], targets: [{type: 'store', id: s.id}], dueDays: 1});
      if (soon.length) add({key: 'soon_' + s.id + '_' + on.slice(0, 7), title: `Expiring within 90 days at ${s.name}`, why: soon.map((r) => `${r.item.name.split(' (')[0]} ${r.expiringSoon} (by ${r.nextExpiry})`).join('; '), actions: ['Use these batches first; offer to stores that use more (Redistribution)'], targets: [{type: 'store', id: s.id}]});
      const pend = (moves || []).filter((m) => m.storeId === s.id && m.type === 'transfer_in' && m.pending && core.daysBetween(m.date, on) > 7);
      if (pend.length) add({key: 'pend_' + s.id, title: `${pend.length} supply line(s) sent to ${s.name} not received for over 7 days`, why: 'Stock in transit is not usable; it may be lost or not acknowledged.', actions: ['Receive it in the app, or check with the sending store'], targets: [{type: 'store', id: s.id}]});
    }
    return out;
  }

  /* ---------- utilisation linked to people ---------- */
  /** What reached the people who need it. people: active people of a grid; moves: all moves; events: illness reports. */
  function utilisation(people, moves, events, on) {
    on = on || core.today();
    const got = (pid, items, days) => (moves || []).some((m) => m.type === 'dispense' && m.personId === pid && items.includes(m.itemId) && core.daysBetween(m.date, on) <= days);
    const age = (p) => (p.dob ? core.ageDays(p.dob, on) / 365.25 : null);
    const preg = people.filter((p) => p.lmp && !p.delivered && core.daysBetween(p.lmp, on) <= 280 && core.daysBetween(p.lmp, on) >= 0);
    const kids = people.filter((p) => age(p) != null && age(p) >= 1 && age(p) < 20);
    const adol = people.filter((p) => age(p) != null && age(p) >= 10 && age(p) < 20);
    const diar = (events || []).filter((e) => /diarr/i.test(e.syndrome || '') && core.daysBetween(e.onset, on) <= 90);
    const row = (label, list, f, ref) => ({label, eligible: list.length, reached: list.filter(f).length, pct: list.length ? Math.round((list.filter(f).length / list.length) * 100) : null, ref});
    return [
      row('Pregnant women given IFA in the last 30 days', preg, (p) => got(p.id, ['ifa_adult'], 30), 'amb2018'),
      row('Pregnant women given calcium in the last 30 days', preg.filter((p) => core.daysBetween(p.lmp, on) >= 98), (p) => got(p.id, ['calcium'], 30), 'amb2018'),
      row('Children and adolescents 1-19 dewormed in the last 6 months', kids, (p) => got(p.id, ['albendazole'], 183), 'ndd'),
      row('Adolescents 10-19 given weekly IFA (last 30 days)', adol, (p) => got(p.id, ['ifa_wifs'], 30), 'amb2018'),
      row('Diarrhoea cases (90 days) given ORS', diar.map((e) => ({id: e.personId})), (p) => got(p.id, ['ors'], 90), 'idsp'),
      row('Diarrhoea cases under 5 given zinc', diar.map((e) => people.find((p) => p.id === e.personId)).filter((p) => p && age(p) < 5), (p) => got(p.id, ['zinc'], 90), 'idsp')
    ];
  }
  /** What a person has received (for their page). */
  const personHistory = (moves, personId) => (moves || []).filter((m) => m.type === 'dispense' && m.personId === personId && !m.deleted).sort((a, b) => (a.date < b.date ? 1 : -1));

  return {ITEMS, item, LEVELS, level, MOVE_TYPES, batches, inTransit, amc, storeStatus, pick, transfer, consume, indent, descendants, rollup, redistribute, suggest, utilisation, personHistory};
});
