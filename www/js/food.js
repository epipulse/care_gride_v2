/* Food environment and family nutrition from what families buy.
   - Built-in food sellers: grocery (kirana), vegetable / fruit shop or vendor, meat / chicken / fish shop, milk booth / dairy,
     restaurant / hotel / mess, cloud kitchen, street food / tiffin / tea stall, bakery / sweet shop. Each has a hygiene checklist
     (FSSAI Schedule 4), what it sells, prices, and its UPI ID for the payment QR. Ready-made food is counted per plate / piece / cup.
   - When a seller does not record the sale, the family (the payer) does: an item list, or just the amount with a photo of the
     bill or the food; the local AI suggests the items from the photo and the family or staff accept them.
   - Purchases (collection 'purchases'): itemised food bought by a family, entered at the shop counter (the shopkeeper
     scans the family QR card), by the family itself, or by staff. PDS ration, own farm / garden and Anganwadi / school
     food are entered the same way, so the picture is complete.
   - familyFood(): energy and protein per day against the family's needs (ICMR-NIN 2020, moderate activity), food groups
     bought (out of the 12 HDDS groups), animal-source foods, oil, sugar and salt per person, sugary / ultra-processed share.
     Purchases are not intake: food is shared, wasted, given away or eaten outside. Treat results as a screening signal
     and confirm with the 24-hour diet recall.
   - UPI: upiLink() builds a standard UPI payment link (upi://pay, NPCI linking specification) for the shop's UPI ID and
     the bill total. The customer pays in their own UPI app; CareGrid never handles money and cannot see the payment,
     so the shopkeeper ticks "paid by UPI" (optionally with the UPI reference number).
   - Stock check before the next purchase (collection 'pantry'): what is left of each food and what was thrown away.
     Eaten = what was left at the last check before the period + bought + PDS / own produce − left now − thrown away.
     Without checks, purchases stand in for what was eaten (marked as such).
   - Meal log (collection 'meals'): the mother photographs the cooked plate or pot and ticks the food groups in it; a local
     AI model (scripts/ai-meals.js, Ollama on the office laptop) can suggest groups and portions later, and the family /
     staff confirm. Photos are kept small (about 60-100 KB) and show food only.
   Nutrient values are rounded averages per unit as bought (edible part), from the Indian Food Composition Tables 2017. */
(function (root, factory) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const api = isNode ? factory(require('./core.js'), require('./questions.js'), require('./assess.js')) : factory(root.CG.core, root.CG.questions, root.CG.assess);
  if (isNode) module.exports = api; else { root.CG = root.CG || {}; root.CG.food = api; }
})(typeof window !== 'undefined' ? window : globalThis, function (core, Q, assess) {
  'use strict';
  // group: index into HDDS12 (0 cereals, 1 roots, 2 vegetables, 3 fruits, 4 meat, 5 eggs, 6 fish, 7 pulses/nuts, 8 milk, 9 oils, 10 sugar, 11 misc)
  const FOODS = [
    {id: 'rice', name: 'Rice', unit: 'kg', g: 0, kcal: 3560, prot: 79},
    {id: 'rice_f', name: 'Fortified rice (PDS)', unit: 'kg', g: 0, kcal: 3560, prot: 79, fortified: true},
    {id: 'atta', name: 'Wheat atta', unit: 'kg', g: 0, kcal: 3200, prot: 106},
    {id: 'millet', name: 'Ragi / jowar / bajra', unit: 'kg', g: 0, kcal: 3300, prot: 85},
    {id: 'cereal_other', name: 'Rava / poha / maida', unit: 'kg', g: 0, kcal: 3450, prot: 85},
    {id: 'bread', name: 'Bread / bun', unit: 'kg', g: 0, kcal: 2500, prot: 80},
    {id: 'potato', name: 'Potato / sweet potato / tapioca', unit: 'kg', g: 1, kcal: 700, prot: 14},
    {id: 'gleafy', name: 'Green leafy vegetables', unit: 'kg', g: 2, kcal: 280, prot: 25, leafy: true},
    {id: 'onion', name: 'Onion', unit: 'kg', g: 2, kcal: 450, prot: 11},
    {id: 'tomato', name: 'Tomato', unit: 'kg', g: 2, kcal: 200, prot: 9},
    {id: 'veg', name: 'Other vegetables', unit: 'kg', g: 2, kcal: 300, prot: 15},
    {id: 'banana', name: 'Banana', unit: 'kg', g: 3, kcal: 715, prot: 8},
    {id: 'fruit', name: 'Other fruits', unit: 'kg', g: 3, kcal: 410, prot: 6},
    {id: 'chicken', name: 'Chicken', unit: 'kg', g: 4, kcal: 1000, prot: 160, asf: true},
    {id: 'mutton', name: 'Mutton / goat meat', unit: 'kg', g: 4, kcal: 1200, prot: 150, asf: true},
    {id: 'meat_other', name: 'Other meat (pork, beef, buffalo)', unit: 'kg', g: 4, kcal: 1500, prot: 150, asf: true},
    {id: 'egg', name: 'Eggs', unit: 'egg', g: 5, kcal: 70, prot: 6.3, asf: true},
    {id: 'fish', name: 'Fish (fresh)', unit: 'kg', g: 6, kcal: 600, prot: 108, asf: true},
    {id: 'dryfish', name: 'Dry fish', unit: 'kg', g: 6, kcal: 3000, prot: 600, asf: true, salty: true},
    {id: 'toor', name: 'Toor / arhar dal', unit: 'kg', g: 7, kcal: 3400, prot: 217},
    {id: 'dal', name: 'Other dals and whole pulses', unit: 'kg', g: 7, kcal: 3400, prot: 220},
    {id: 'groundnut', name: 'Groundnut / nuts / seeds', unit: 'kg', g: 7, kcal: 5670, prot: 250},
    {id: 'milk', name: 'Milk', unit: 'L', g: 8, kcal: 650, prot: 32, asf: true},
    {id: 'curd', name: 'Curd / buttermilk', unit: 'kg', g: 8, kcal: 600, prot: 31, asf: true},
    {id: 'paneer', name: 'Paneer / cheese', unit: 'kg', g: 8, kcal: 2580, prot: 183, asf: true},
    {id: 'oil', name: 'Cooking oil', unit: 'L', g: 9, kcal: 8190, prot: 0, oilG: 910},
    {id: 'ghee', name: 'Ghee / butter / vanaspati', unit: 'kg', g: 9, kcal: 9000, prot: 0, oilG: 1000},
    {id: 'sugar', name: 'Sugar', unit: 'kg', g: 10, kcal: 3980, prot: 0, sugarG: 1000},
    {id: 'jaggery', name: 'Jaggery', unit: 'kg', g: 10, kcal: 3800, prot: 4, sugarG: 950},
    {id: 'salt', name: 'Salt (iodised)', unit: 'kg', g: 11, kcal: 0, prot: 0, saltG: 1000},
    {id: 'tea', name: 'Tea / coffee', unit: 'kg', g: 11, kcal: 0, prot: 0},
    {id: 'snacks', name: 'Biscuits / namkeen / chips', unit: 'kg', g: 11, kcal: 4800, prot: 70, upf: true},
    {id: 'noodles', name: 'Instant noodles', unit: 'kg', g: 0, kcal: 4500, prot: 90, upf: true},
    {id: 'softdrink', name: 'Soft drinks / packaged juice', unit: 'L', g: 10, kcal: 420, prot: 0, upf: true, sugarG: 100},
    // ready-made food (eaten out or brought home): per plate / piece / cup; rough averages of common recipes, so treat as estimates
    {id: 'd_meals', name: 'Meals / thali (rice, dal or sambar, curry)', unit: 'plate', g: 0, gs: [7, 2, 9], kcal: 750, prot: 20, oilG: 15, ready: true},
    {id: 'd_biryani', name: 'Biryani / non-veg meals', unit: 'plate', g: 0, gs: [4, 9], kcal: 850, prot: 30, oilG: 25, asf: true, ready: true},
    {id: 'd_tiffin', name: 'Idli / dosa / upma / pesarattu (tiffin)', unit: 'plate', g: 0, gs: [7, 9], kcal: 400, prot: 10, oilG: 10, ready: true},
    {id: 'd_roti', name: 'Chapati / roti with curry', unit: 'plate', g: 0, gs: [2, 9], kcal: 450, prot: 12, oilG: 12, ready: true},
    {id: 'd_parotta', name: 'Parotta / puri / poori', unit: 'plate', g: 0, gs: [9], kcal: 550, prot: 9, oilG: 25, ready: true},
    {id: 'd_fried', name: 'Samosa / bajji / vada / pakoda', unit: 'piece', g: 11, gs: [9], kcal: 150, prot: 3, oilG: 8, saltG: 0.4, ready: true},
    {id: 'd_egg', name: 'Egg dish (omelette, egg curry, boiled egg)', unit: 'plate', g: 5, gs: [9], kcal: 200, prot: 13, oilG: 8, asf: true, ready: true},
    {id: 'd_meat', name: 'Chicken / meat curry or fry', unit: 'plate', g: 4, gs: [9], kcal: 350, prot: 28, oilG: 15, asf: true, ready: true},
    {id: 'd_fish', name: 'Fish curry / fry', unit: 'plate', g: 6, gs: [9], kcal: 300, prot: 25, oilG: 12, asf: true, ready: true},
    {id: 'd_fastfood', name: 'Fried rice / noodles / manchurian', unit: 'plate', g: 0, gs: [9], kcal: 650, prot: 14, oilG: 20, saltG: 3, upf: true, ready: true},
    {id: 'd_burger', name: 'Burger / pizza / packaged fast food', unit: 'piece', g: 0, gs: [9], kcal: 450, prot: 15, saltG: 1.5, upf: true, ready: true},
    {id: 'd_tea', name: 'Tea / coffee with milk and sugar', unit: 'cup', g: 8, gs: [10], kcal: 70, prot: 2, sugarG: 8, ready: true},
    {id: 'd_juice', name: 'Fresh fruit juice', unit: 'glass', g: 3, gs: [10], kcal: 120, prot: 1, sugarG: 15, ready: true},
    {id: 'd_sweet', name: 'Sweets / mithai', unit: 'piece', g: 10, gs: [9], kcal: 150, prot: 2, sugarG: 15, ready: true},
    {id: 'd_bakery', name: 'Cake / pastry / puff / bun', unit: 'piece', g: 0, gs: [9, 10], kcal: 300, prot: 4, sugarG: 12, upf: true, ready: true},
    {id: 'other', name: 'Other (non-food or not listed)', unit: 'item', g: null, kcal: 0, prot: 0}
  ];
  const food = (id) => FOODS.find((f) => f.id === id) || FOODS[FOODS.length - 1];
  const SOURCES = ['Bought', 'PDS ration', 'Own farm / garden / animals', 'Anganwadi / school food (THR)', 'Gift'];
  const PAY = ['Cash', 'UPI', 'Credit (pay later)', 'Free / ration'];

  /* ---------- needs per person (ICMR-NIN 2020 RDA, moderate activity; rounded) ---------- */
  function need(p, on) {
    if (!p || !p.dob) return {kcal: 2130, prot: 46, assumed: true};
    const y = core.ageDays(p.dob, on) / 365.25, m = p.sex === 'M';
    let r;
    if (y < 0.5) r = [0, 0]; else if (y < 1) r = [680, 10]; else if (y < 4) r = [1110, 12.5]; else if (y < 7) r = [1360, 16]; else if (y < 10) r = [1700, 23];
    else if (y < 13) r = m ? [2220, 32] : [2060, 33]; else if (y < 16) r = m ? [2860, 45] : [2400, 43]; else if (y < 19) r = m ? [3320, 55] : [2500, 46];
    else if (y < 60) r = m ? [2710, 54] : [2130, 46]; else r = m ? [2110, 54] : [1660, 46];
    if (!m && p.pregnant === 'Yes') { r[0] += 350; r[1] += 15; }
    else if (!m && p.delivered && core.daysBetween(p.delivered, on) <= 183) { r[0] += 600; r[1] += 17; }
    return {kcal: r[0], prot: r[1]};
  }

  /** Nutrients in one purchase line. */
  function line(it) {
    const f = food(it.food), q = +it.qty || 0;
    return {f, q, kcal: f.kcal * q, prot: f.prot * q, oil: (f.oilG || 0) * q, sugar: (f.sugarG || 0) * q, salt: (f.saltG || 0) * q, price: +it.price || 0};
  }
  const total = (items) => Math.round((items || []).reduce((s, it) => s + (+it.price || 0), 0) * 100) / 100;

  /* ---------- stock checks: eaten = opening + bought − closing − thrown away ---------- */
  const DISCARD_REASONS = ['Spoiled / insects', 'Leftover cooked food thrown', 'Given to animals', 'Given away / sold', 'Other'];
  /** Per-food quantities eaten between two stock checks.
      closing = the latest check in [from, on] that has an earlier check (opening) to compare with.
      A family's first check only sets the starting stock: until a second one, purchases stand in for what was eaten.
      eaten = opening.left + bought (opening day .. day before closing) − closing.left − thrown away (recorded after opening, up to closing).
      Food bought on or after the closing day is still in the kitchen and is not counted.
      Without a closing check, everything bought in [from, on] counts as eaten (checked: false).
      Returns {qty: {foodId: q}, discarded: {foodId: q}, checked, start, end, days, purchases}. */
  function eatenQty(purchases, checks, from, on) {
    const qty = {}, discarded = {};
    const addTo = (o, id, q) => { o[id] = (o[id] || 0) + (+q || 0); };
    const all = (purchases || []).filter((x) => !x.deleted);
    const cs = (checks || []).filter((c) => !c.deleted && c.date <= on).sort((a, b) => (a.date < b.date ? -1 : 1));
    const closing = cs.filter((c) => c.date >= from && cs.some((o) => o.date < c.date)).slice(-1)[0];
    let start, end, ps;
    if (closing) {
      const opening = cs.filter((c) => c.date < closing.date).slice(-1)[0];
      start = opening.date; end = closing.date;
      ps = all.filter((x) => x.date >= start && x.date < end);
      if (opening) for (const [id, q] of Object.entries(opening.left || {})) addTo(qty, id, q);
      for (const [id, q] of Object.entries(closing.left || {})) addTo(qty, id, -q);
      for (const c of cs.filter((x) => x.date > start && x.date <= end)) for (const [id, q] of Object.entries(c.discarded || {})) { addTo(qty, id, -q); addTo(discarded, id, q); }
    } else {
      ps = all.filter((x) => x.date >= from && x.date <= on);
      start = ps.map((x) => x.date).sort()[0] || from; end = on;
    }
    for (const pu of ps) for (const it of pu.items || []) addTo(qty, it.food, it.qty);
    for (const id of Object.keys(qty)) if (qty[id] < 0) qty[id] = 0;
    return {qty, discarded, checked: !!closing, start, end, days: Math.max(1, core.daysBetween(start, end) + (closing ? 0 : 1)), purchases: ps};
  }

  /** Meal-log summary: days logged, average food groups per day, days with animal-source food. */
  function mealSummary(meals, from, on) {
    const ms = (meals || []).filter((m) => !m.deleted && m.date >= from && m.date <= on);
    const byDay = {};
    for (const m of ms) { const d = byDay[m.date] || (byDay[m.date] = new Set()); for (const g of m.groups || []) d.add(g); }
    const days = Object.keys(byDay);
    const ASF = [4, 5, 6, 8].map((i) => assess.HDDS12[i]);
    return {meals: ms.length, days: days.length, photos: ms.filter((m) => m.photo).length, aiPending: ms.filter((m) => m.photo && !m.ai).length,
      avgGroups: days.length ? Math.round((days.reduce((s, d) => s + byDay[d].size, 0) / days.length) * 10) / 10 : null,
      asfDays: days.filter((d) => ASF.some((g) => byDay[d].has(g))).length};
  }

  /** Family nutrition. members: active people of the family; purchases, checks (pantry) and meals: all of the family's. */
  function familyFood(members, purchases, on, windowDays, checks, meals) {
    on = on || core.today(); windowDays = windowDays || 30;
    const from = core.addDays(on, -windowDays + 1);
    const ps = (purchases || []).filter((x) => !x.deleted && x.date >= from && x.date <= on);
    const res = {records: ps.length, people: (members || []).length, days: 0, kcalDay: 0, protDay: 0, needKcal: 0, needProt: 0, energyPct: null, proteinPct: null,
      groups: [], groupCount: 0, asfDays: 0, oilG: null, sugarG: null, saltG: null, spendDay: 0, upfPct: null, bySource: {}, byGroup: {}, flags: [], band: null, complete: false,
      checked: false, discardedKcalPct: null, meals: mealSummary(meals, from, on)};
    for (const p of members || []) { const n = need(p, on); res.needKcal += n.kcal; res.needProt += n.prot; }
    if (!ps.length) return res;
    const first = ps.map((x) => x.date).sort()[0];
    res.days = Math.min(windowDays, Math.max(7, core.daysBetween(first, on) + 1));
    let kcal = 0, prot = 0, oil = 0, sugar = 0, salt = 0, spend = 0, upf = 0, boughtKcal = 0, wastedKcal = 0;
    const groups = new Set(), asfDates = new Set();
    for (const pu of ps) {
      res.bySource[pu.source || 'Bought'] = (res.bySource[pu.source || 'Bought'] || 0) + 1;
      if (!(pu.items || []).length) { spend += +pu.total || 0; res.noItems = (res.noItems || 0) + 1; }
      if ((pu.items || []).some((it) => food(it.food).ready)) res.eatenOut = (res.eatenOut || 0) + 1;
      for (const it of pu.items || []) {
        const l = line(it);
        spend += l.price;
        if (l.f.upf) upf += l.price;
        if (l.f.asf && l.q > 0) asfDates.add(pu.date);
      }
    }
    const e = eatenQty(purchases, checks, from, on);
    res.checked = e.checked;
    if (e.checked) { res.days = e.days; res.period = [e.start, e.end]; }
    for (const [id, q] of Object.entries(e.qty)) {
      const l = line({food: id, qty: q});
      kcal += l.kcal; prot += l.prot; oil += l.oil; sugar += l.sugar; salt += l.salt;
      if (l.f.g != null && l.q > 0) { groups.add(l.f.g); (l.f.gs || []).forEach((x) => groups.add(x)); res.byGroup[l.f.g] = (res.byGroup[l.f.g] || 0) + Math.round(l.kcal); }
    }
    for (const pu of e.purchases) for (const it of pu.items || []) boughtKcal += line(it).kcal;
    for (const [id, q] of Object.entries(e.discarded)) wastedKcal += line({food: id, qty: q}).kcal;
    res.discardedKcalPct = boughtKcal ? Math.round((wastedKcal / boughtKcal) * 100) : null;
    const n = Math.max(1, res.people), d = res.days;
    res.kcalDay = Math.round(kcal / d); res.protDay = Math.round(prot / d);
    res.energyPct = res.needKcal ? Math.round((res.kcalDay / res.needKcal) * 100) : null;
    res.proteinPct = res.needProt ? Math.round((res.protDay / res.needProt) * 100) : null;
    res.groups = [...groups].sort((a, b) => a - b).map((i) => assess.HDDS12[i]); res.groupCount = groups.size;
    res.asfDays = asfDates.size;
    res.oilG = oil ? Math.round(oil / n / d) : null; res.sugarG = sugar ? Math.round(sugar / n / d) : null; res.saltG = salt ? Math.round((salt / n / d) * 10) / 10 : null;
    res.spendDay = Math.round(spend / n / d); res.upfPct = spend ? Math.round((upf / spend) * 100) : null;
    res.complete = res.checked ? d >= 7 && e.purchases.length > 0 : ps.length >= 4 && d >= 14;
    if (res.noItems) res.flags.push([`${res.noItems} purchase(s) kept only as a photo or amount: items not counted yet (accept the AI list or enter them)`, 0]);
    const F = res.flags, add = (t, w) => F.push([t, w]);
    if (res.energyPct != null && res.energyPct < 70) add(`Food recorded gives ${res.energyPct}% of the family's energy needs`, res.energyPct < 50 ? 3 : 2);
    if (res.proteinPct != null && res.proteinPct < 70) add(`Protein ${res.proteinPct}% of needs`, 2);
    if (![7, 4, 5, 6, 8].some((g) => groups.has(g))) add('No pulses, milk, eggs, meat or fish bought', 3);
    else if (!res.asfDays) add('No milk, eggs, meat or fish bought', 1);
    if (!groups.has(2) && !groups.has(3)) add('No vegetables or fruits bought', 2);
    else if (!ps.some((pu) => (pu.items || []).some((it) => food(it.food).leafy))) add('No green leafy vegetables bought', 1);
    if (res.oilG != null && res.oilG > 30) add(`Oil about ${res.oilG} g per person a day`, res.oilG > 45 ? 3 : 2);
    if (res.sugarG != null && res.sugarG > 25) add(`Sugar about ${res.sugarG} g per person a day`, 2);
    if (res.saltG != null && res.saltG > 5) add(`Salt about ${res.saltG} g per person a day`, 2);
    if (res.discardedKcalPct != null && res.discardedKcalPct >= 10) add(`${res.discardedKcalPct}% of food bought was thrown away`, 1);
    if (res.meals.days >= 3 && res.meals.avgGroups < 4) add(`Meals logged: on average ${res.meals.avgGroups} food groups a day`, 2);
    if (res.upfPct != null && res.upfPct >= 20) add(`${res.upfPct}% of food spending on snacks, noodles and sugary drinks`, 2);
    const w = F.reduce((s, f) => s + f[1], 0);
    res.band = !res.complete ? 'incomplete' : w >= 5 ? 'high' : w >= 2 ? 'moderate' : 'low';
    return res;
  }

  /* ---------- shops (built-in place types) ---------- */
  const UPI_RE = /^[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9.]{1,63}$/;
  const upiField = {key: 'upiId', label: 'Shop UPI ID (for the payment QR, e.g. shopname@okaxis)', type: 'text', why: 'Shows a UPI QR with the bill amount at the counter; CareGrid never touches the money.', refs: ['npci_upi']};
  const fssaiField = {key: 'fssai', label: 'FSSAI registration / licence displayed', type: 'select', options: ['Seen', 'Not available', 'Not asked'], why: 'Every food business, including meat and vegetable sellers, must be registered or licensed.', refs: ['fssai2011']};
  const SHOPS = {
    meat_shop: {label: 'Meat / chicken / fish shop', icon: '🍗', colour: '#9B2C2C', refs: ['fssai2011', 'fssai_meat', 'onehealth2022'], houseDistance: 1000,
      why: 'Meat and fish shops are where animal and human health meet: food poisoning, bird flu in live-bird markets, and waste that feeds stray dogs, rats and crows.',
      fields: [
        {key: 'kinds', label: 'Sold here', type: 'multi', options: ['Broiler chicken', 'Country chicken', 'Mutton / goat', 'Fish', 'Dry fish', 'Pork', 'Beef / buffalo', 'Eggs'], why: 'Shows which animal-source foods are available to families nearby.', refs: ['nin2024']},
        {key: 'liveBirds', label: 'Live birds kept at the shop', type: 'select', options: ['Yes', 'No'], why: 'Live-bird markets spread avian influenza; dead birds must be reported.', refs: ['dahd_ai2021']},
        {key: 'birdDeaths', label: 'Live birds that died this week', type: 'number', why: 'Unusual deaths at a shop are an early bird-flu signal for the veterinary officer.', refs: ['dahd_ai2021']},
        {key: 'slaughter', label: 'Animals slaughtered', type: 'select', options: ['At a licensed slaughterhouse', 'At the shop', 'Not known'], why: 'Slaughter only in a licensed slaughterhouse with an ante- and post-mortem check.', refs: ['fssai_meat']},
        fssaiField,
        {key: 'chickenPrice', label: 'Chicken price (₹ per kg)', type: 'number', why: 'Prices track whether families can afford protein.', refs: ['nin2024']},
        {key: 'eggPrice', label: 'Egg price (₹ each)', type: 'number', why: 'Eggs are the cheapest complete protein.', refs: ['nin2024']},
        upiField],
      checks: ['Meat hung or displayed uncovered / flies', 'No cold storage for meat kept over hours', 'Waste thrown in the open (dogs, crows, rats)', 'Blood / waste water into an open drain', 'Sick or dead birds in the cages', 'Handler without apron or with open wounds', 'No safe water / no hand-washing'],
      risky: (p) => (p.checks || []).some((c) => c !== 'none') || +(p.fields || {}).birdDeaths >= 3 || (p.fields || {}).fssai === 'Not available'},
    grocery: {label: 'Grocery / kirana shop', icon: '🏪', colour: '#3F6E2A', refs: ['fssai2011', 'nin2024', 'poshan'], houseDistance: 500,
      why: 'The grocery is where families buy staples, oil, salt and sugar; it shows what food is affordable and whether fortified foods reach the village.',
      fields: [
        {key: 'staples', label: 'Available today', type: 'multi', options: ['Rice', 'Atta', 'Millets', 'Dals', 'Oil', 'Iodised salt', 'Milk', 'Eggs', 'Groundnut'], why: 'Missing staples mean families travel further or go without.', refs: ['nfsa2013']},
        {key: 'fortified', label: 'Fortified (+F) foods sold', type: 'multi', options: ['Rice', 'Atta', 'Oil', 'Double-fortified salt', 'Milk', 'None'], why: 'Fortified staples reduce anaemia and vitamin A and D deficiency.', refs: ['poshan']},
        fssaiField,
        {key: 'ricePrice', label: 'Rice (₹ per kg)', type: 'number', why: 'Staple prices drive what families can buy.', refs: ['nfsa2013']},
        {key: 'dalPrice', label: 'Toor dal (₹ per kg)', type: 'number', why: 'Pulses are the main protein for many families; price rises cut intake first.', refs: ['nin2024']},
        {key: 'oilPrice', label: 'Cooking oil (₹ per litre)', type: 'number', why: 'For the food price index of the grid.', refs: ['nin2024']},
        upiField],
      checks: ['Expired items on sale', 'Food stored on the floor / rats or insects', 'Loose unlabelled oil or packets', 'Non-iodised salt sold', 'Snacks and sugary drinks sold near a school', 'Tobacco sold near a school'],
      risky: (p) => (p.checks || []).some((c) => c !== 'none') || (p.fields || {}).fssai === 'Not available'},
    veg_shop: {label: 'Vegetable / fruit shop or vendor', icon: '🥬', colour: '#2F7D4F', refs: ['fssai2011', 'fssai_prs2011', 'nin2024'], houseDistance: 500,
      why: 'Shows whether families can get vegetables, greens and fruit nearby, and catches unsafe practices such as carbide ripening or washing produce in drain water.',
      fields: [
        {key: 'kinds', label: 'Available today', type: 'multi', options: ['Green leafy vegetables', 'Other vegetables', 'Potato / onion', 'Fruits', 'Local / seasonal produce'], why: 'Greens and fruit are the groups most often missing from diets.', refs: ['nin2024', 'mddw2016']},
        {key: 'days', label: 'Days a week selling here', type: 'number', why: 'A weekly vendor gives much less access than a daily shop.', refs: ['nin2024']},
        fssaiField,
        {key: 'onionPrice', label: 'Onion (₹ per kg)', type: 'number', why: 'For the food price index.', refs: ['nin2024']},
        {key: 'tomatoPrice', label: 'Tomato (₹ per kg)', type: 'number', why: 'For the food price index.', refs: ['nin2024']},
        {key: 'greensPrice', label: 'Greens (₹ per bunch)', type: 'number', why: 'For the food price index.', refs: ['nin2024']},
        upiField],
      checks: ['Fruit ripened with carbide (packets seen)', 'Produce washed in drain or dirty water', 'Sold on the ground next to a drain', 'Rotten produce mixed in', 'Artificial colour suspected'],
      risky: (p) => (p.checks || []).some((c) => c !== 'none')}
  };
  const eateryChecks = ['Food handlers without cap / clean clothes, or sick and working', 'Cooking oil reused many times (dark, thick, foamy)', 'Cooked food kept uncovered / flies',
    'No safe drinking water for customers', 'Plates and utensils washed in dirty or standing water', 'Garbage or waste water near the cooking area', 'Rats or cockroaches seen',
    'Newspaper used to wrap or drain food', 'Bright artificial colour in food', 'No handwashing for customers'];
  const eateryRisky = (p) => (p.checks || []).some((c) => c !== 'none') || (p.fields || {}).fssai === 'Not available';
  const hygRating = {key: 'rating', label: 'FSSAI hygiene rating / Eat Right certificate displayed', type: 'select', options: ['Yes', 'No', 'Not asked'], why: 'FSSAI rates eateries on hygiene; a displayed rating tells families what was found.', refs: ['fssai2011']};
  Object.assign(SHOPS, {
    restaurant: {label: 'Restaurant / hotel / mess', icon: '🍽', colour: '#8A4B12', refs: ['fssai2011', 'nin2024', 'ifct2017'], houseDistance: 1000,
      why: 'Many people, especially workers and students, eat one or more meals a day outside; hygiene here decides food poisoning and typhoid / hepatitis A outbreaks, and the menu shapes salt, oil and sugar intake.',
      fields: [{key: 'food', label: 'Serves', type: 'select', options: ['Veg', 'Non-veg', 'Both'], why: 'Non-veg kitchens need cold storage and separate handling.', refs: ['fssai2011']},
        {key: 'meals', label: 'Meals served', type: 'multi', options: ['Breakfast / tiffin', 'Lunch meals', 'Dinner', 'Snacks / tea', 'Parcel / home delivery'], why: 'Which meals families may be buying outside.', refs: ['nin2024']},
        {key: 'mealPrice', label: 'Price of a meals plate (₹)', type: 'number', why: 'For the food price index of the grid.', refs: ['nin2024']}, fssaiField, hygRating, upiField],
      checks: eateryChecks, risky: eateryRisky, sells: 'ready'},
    cloud_kitchen: {label: 'Cloud kitchen / home kitchen selling food', icon: '🥡', colour: '#7A3E65', refs: ['fssai2011', 'nin2024'], houseDistance: 2000,
      why: 'Kitchens that sell only by delivery or parcel are often run from homes; they still need FSSAI registration and safe handling, and nobody sees the kitchen.',
      fields: [{key: 'runFrom', label: 'Runs from', type: 'select', options: ['Home kitchen', 'Rented / commercial kitchen'], why: 'Home kitchens selling food need FSSAI registration too.', refs: ['fssai2011']},
        {key: 'orders', label: 'Takes orders by', type: 'multi', options: ['Swiggy / Zomato', 'ONDC', 'WhatsApp / phone', 'Walk-in parcel'], why: 'How far and to whom the food goes.', refs: ['fssai2011']},
        {key: 'mealPrice', label: 'Price of a meal (₹)', type: 'number', why: 'For the food price index.', refs: ['nin2024']}, fssaiField, upiField],
      checks: eateryChecks.concat(['Hot food packed in thin plastic bags', 'Food cooked many hours before delivery without cooling']), risky: eateryRisky, sells: 'ready'},
    street_food: {label: 'Street food / tiffin / tea / juice stall', icon: '🥟', colour: '#A0522D', refs: ['fssai2011', 'nin2024'], houseDistance: 500,
      why: 'Street stalls feed many people cheaply; unsafe water, ice, reused oil and flies make them a common source of diarrhoea, typhoid and hepatitis.',
      fields: [{key: 'kind', label: 'Sells', type: 'multi', options: ['Tiffin (idli / dosa / puri)', 'Tea / coffee', 'Chaat / pani puri', 'Fried snacks', 'Juice / sugarcane / ice', 'Fast food (noodles / fried rice)', 'Cut fruit'], why: 'Pani puri, juice with ice and cut fruit carry the most risk.', refs: ['fssai2011']},
        {key: 'fixed', label: 'Stall', type: 'select', options: ['Fixed place', 'Moving cart'], why: 'Moving carts are found again by their usual spot and time.', refs: ['fssai2011']},
        {key: 'water', label: 'Water used for cooking and drinking from', type: 'select', options: ['Tap / packaged', 'Can from home', 'Tank / unknown'], why: 'Unsafe water is the main risk at stalls.', refs: ['fssai2011']},
        {key: 'teaPrice', label: 'Tea (₹ a cup)', type: 'number', why: 'For the food price index.', refs: ['nin2024']}, fssaiField, upiField],
      checks: eateryChecks.concat(['Ice from an unknown source', 'Stall next to an open drain or garbage']), risky: eateryRisky, sells: 'ready'},
    bakery: {label: 'Bakery / sweet shop', icon: '🥐', colour: '#B5651D', refs: ['fssai2011', 'nin2024'], houseDistance: 1000,
      why: 'Sweets and bakery items are a large share of sugar and trans fat; colours, expiry and flies are the usual problems.',
      fields: [{key: 'made', label: 'Made', type: 'select', options: ['On site', 'Brought from outside'], why: 'An on-site kitchen needs its own check.', refs: ['fssai2011']}, fssaiField, upiField],
      checks: ['Items without labels or expiry dates', 'Expired items on sale', 'Bright artificial colour in sweets', 'Sweets uncovered / flies', 'Vanaspati / reused fat for frying', 'Rats or cockroaches seen'], risky: eateryRisky, sells: ['bread', 'd_bakery', 'd_sweet', 'snacks', 'd_fried', 'softdrink', 'egg', 'milk']},
    dairy: {label: 'Milk booth / dairy', icon: '🥛', colour: '#3A6EA5', refs: ['fssai2011', 'nin2024'], houseDistance: 500, essential: true,
      why: 'Milk is the main animal-source food for many children; loose milk can be diluted, adulterated or spoiled, and raw milk carries brucellosis and TB.',
      fields: [{key: 'milk', label: 'Milk sold', type: 'multi', options: ['Packet milk', 'Loose milk', 'Curd / buttermilk', 'Paneer / ghee'], why: 'Loose milk needs boiling and more checks.', refs: ['fssai2011']},
        {key: 'milkPrice', label: 'Milk (₹ per litre)', type: 'number', why: 'For the food price index.', refs: ['nin2024']}, fssaiField, upiField],
      checks: ['Loose milk kept in open cans', 'Milk kept without cooling for hours', 'Watery milk / adulteration suspected', 'Cans or measures washed in dirty water', 'Packets past their date'], risky: eateryRisky, sells: ['milk', 'curd', 'paneer', 'ghee', 'egg', 'bread', 'd_tea']}
  });
  SHOPS.grocery.essential = SHOPS.veg_shop.essential = SHOPS.meat_shop.essential = true;
  SHOPS.grocery.sells = FOODS.filter((f) => !f.ready && !['chicken', 'mutton', 'meat_other', 'fish', 'other'].includes(f.id)).map((f) => f.id);
  SHOPS.veg_shop.sells = ['gleafy', 'onion', 'tomato', 'veg', 'potato', 'banana', 'fruit', 'd_juice'];
  SHOPS.meat_shop.sells = ['chicken', 'mutton', 'meat_other', 'egg', 'fish', 'dryfish'];
  /** Food items a kind of seller usually sells (for its price list / menu and the buying screen). */
  const sellsOf = (kind) => { const S0 = SHOPS[kind]; if (!S0) return FOODS.filter((f) => f.id !== 'other'); return S0.sells === 'ready' ? FOODS.filter((f) => f.ready) : FOODS.filter((f) => (S0.sells || []).includes(f.id)); };
  Object.assign(Q.PLACE_TYPES, SHOPS);
  const isShop = (type) => !!SHOPS[type];

  /** UPI payment link (NPCI linking specification). Returns null if the UPI ID does not look valid. */
  function upiLink(upiId, payee, amount, note) {
    if (!upiId || !UPI_RE.test(String(upiId).trim())) return null;
    const enc = (x) => encodeURIComponent(x).replace(/%40/g, '@'); // some UPI apps reject an encoded @ in pa
    const parts = ['pa=' + enc(String(upiId).trim()), 'pn=' + enc(String(payee || 'Shop').slice(0, 50))];
    if (+amount > 0) parts.push('am=' + (Math.round(+amount * 100) / 100).toFixed(2));
    parts.push('cu=INR');
    if (note) parts.push('tn=' + enc(String(note).slice(0, 50)));
    return 'upi://pay?' + parts.join('&');
  }

  /** Shop dashboard: sales recorded, families reached, groups sold, latest prices. */
  function shopSummary(shop, purchases, on, days) {
    on = on || core.today(); days = days || 30;
    const from = core.addDays(on, -days + 1);
    const ps = (purchases || []).filter((x) => x.placeId === shop.id && !x.deleted && x.date >= from && x.date <= on);
    const sold = {};
    for (const pu of ps) for (const it of pu.items || []) { const f = food(it.food); const s = sold[f.id] || (sold[f.id] = {food: f, qty: 0, value: 0}); s.qty += +it.qty || 0; s.value += +it.price || 0; }
    return {sales: ps.length, families: new Set(ps.map((x) => x.familyId).filter(Boolean)).size, value: Math.round(ps.reduce((s, x) => s + (+x.total || total(x.items)), 0)),
      upi: ps.filter((x) => x.pay === 'UPI').length, items: Object.values(sold).sort((a, b) => b.value - a.value)};
  }

  /** Grid food environment: shops by kind, houses within reach, price index, families screened by purchases. */
  function gridFood(b, families, purchases, on, checks, meals) {
    on = on || core.today();
    const shops = (b.places || []).filter((p) => (isShop(p.type) || p.type === 'food' || p.type === 'market') && p.status !== 'closed');
    const houses = (b.houses || []).filter(core.hasPoint);
    const reach = {};
    for (const [k, T] of Object.entries(SHOPS)) {
      const s = shops.filter((p) => p.type === k && core.hasPoint(p));
      if (!houses.length) { reach[k] = null; continue; }
      reach[k] = s.length ? Math.round((houses.filter((h) => s.some((p) => core.distance(h, p) <= T.houseDistance)).length / houses.length) * 100) : 0;
    }
    const price = (key) => { const v = shops.map((p) => +(p.fields || {})[key]).filter((x) => x > 0); return v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length) : null; };
    const fams = (families || []).map((f) => ({family: f, r: familyFood(f.members, (purchases || []).filter((x) => x.familyId === f.id), on, 30, (checks || []).filter((x) => x.familyId === f.id), (meals || []).filter((x) => x.familyId === f.id))}));
    const ms = mealSummary(meals, core.addDays(on, -29), on);
    return {shops: shops.length, byType: Object.fromEntries(Object.keys(SHOPS).map((k) => [k, shops.filter((p) => p.type === k).length])), reach,
      prices: {rice: price('ricePrice'), dal: price('dalPrice'), oil: price('oilPrice'), chicken: price('chickenPrice'), egg: price('eggPrice'), onion: price('onionPrice'), tomato: price('tomatoPrice')},
      unsafe: shops.filter((p) => Q.PLACE_TYPES[p.type] && Q.PLACE_TYPES[p.type].risky && Q.PLACE_TYPES[p.type].risky(p)).length,
      mealsLogged: ms.meals, mealPhotos: ms.photos, aiPending: ms.aiPending,
      recording: fams.filter((x) => x.r.records > 0).length, complete: fams.filter((x) => x.r.complete).length,
      low: fams.filter((x) => x.r.complete && x.r.energyPct != null && x.r.energyPct < 70).map((x) => x.family), families: fams};
  }

  function suggest(b, families, purchases, on, checks, meals) {
    on = on || core.today();
    const out = [];
    const add = (s) => out.push(Object.assign({level: 'routine', targets: [], refs: [], actions: [], dueDays: 30}, s, {due: core.addDays(on, s.dueDays || 30)}));
    for (const p of (b.places || []).filter((x) => x.type === 'meat_shop' && +(x.fields || {}).birdDeaths >= 3 && x.status !== 'closed'))
      add({key: 'food_birds_' + p.id + '_' + (p.inspected || ''), level: 'urgent', title: `${p.name || 'Meat shop'}: ${p.fields.birdDeaths} live birds died this week`, why: 'Unusual deaths of live birds at a shop can be avian influenza.',
        actions: ['Tell the veterinary officer today for samples', 'Stop selling birds from the affected batch until checked', 'Gloves and masks for handlers; ask about fever and cough'], refs: ['dahd_ai2021'], targets: [{type: 'place', id: p.id}], dueDays: 0});
    const g = gridFood(b, families, purchases, on, checks, meals);
    for (const f of g.low) add({key: 'food_low_' + f.id + '_' + on.slice(0, 7), level: 'high', title: `Family of ${f.head || ''}: food recorded covers under 70% of energy needs`, why: 'From purchases, PDS and own produce recorded in the last 30 days. Check it is not just missing records.',
      actions: ['24-hour diet recall for the children and women', 'Check the ration card and PDS uptake; link to Anganwadi take-home ration', 'Growth / MUAC check of children'], refs: ['nfsa2013', 'poshan', 'nin2024'], targets: [{type: 'house', id: f.houseId}], dueDays: 7});
    for (const [k, pct] of Object.entries(g.reach)) if (SHOPS[k].essential && pct != null && pct < 50 && (b.houses || []).length >= 5)
      add({key: 'food_reach_' + k, title: `Only ${pct}% of houses have a ${SHOPS[k].label.toLowerCase()} within ${SHOPS[k].houseDistance} m`, why: 'Distance limits access to fresh and nutritious food.',
        actions: ['Map the nearest sellers and weekly markets', 'Kitchen gardens (nutri-gardens) through the Anganwadi / SHGs'], refs: ['nin2024', 'poshan'], dueDays: 60});
    return out;
  }

  const REFS_USED = ['ifct2017', 'icmr_rda2020', 'fao_flw2019', 'boushey2017']; // food values, needs, waste, photo-based diet assessment
  return {sellsOf, REFS_USED, DISCARD_REASONS, eatenQty, mealSummary, FOODS, food, SOURCES, PAY, SHOPS, isShop, need, line, total, familyFood, upiLink, UPI_RE, shopSummary, gridFood, suggest};
});
