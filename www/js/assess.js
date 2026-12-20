/* Assessments: a library of forms, their scores, which form to suggest for whom, and the interventions scores trigger.
   Built-in forms (each question cites a reference, like questions.js):
     house_env     House environment checklist (tick only what is wrong, weighted)
     house_behav   Household behaviour and practices (WASH, vectors, smoke, care-seeking)
     diet24        24-hour diet recall (multiple-pass; dietary diversity: MDD-W 10 groups / IYCF 8 groups)
     iycf          Infant and young child feeding (0-23 months)
     cbac          CBAC Part A NCD risk score (30+ years, NP-NCD)
     env_measure   Noise, PM2.5/PM10, temperature/humidity at a fixed grid point
     school_screen RBSK screening session at a school / Anganwadi
   Plus custom forms written by supervisors in a one-line-per-question format (parseCustom).
   Consolidated scores: houseRisk (0-100), gridScore; scoreActions() turns them into plans with reasons. */
(function (root, factory) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const api = isNode ? factory(require('./core.js'), require('./surveillance.js')) : factory(root.CG.core, root.CG.surveillance);
  if (isNode) module.exports = api; else { root.CG = root.CG || {}; root.CG.assess = api; }
})(typeof window !== 'undefined' ? window : globalThis, function (core, surv) {
  'use strict';
  const YN = ['Yes', 'No'];
  const band = (pct, lo, hi) => (pct >= (hi ?? 40) ? 'high' : pct >= (lo ?? 20) ? 'moderate' : 'low');

  /* ---------- 1. House environment checklist ---------- */
  const ENV_ITEMS = [
    {key: 'stagnant', text: 'Stagnant water or water-holding containers around the house', w: 3, action: 'Empty, scrub and cover containers; weekly "dry day"; temephos for tanks that cannot be emptied', refs: ['ncvbdc', 'who_dengue2009']},
    {key: 'garbage', text: 'Garbage dumped next to the house', w: 2, action: 'Use a covered bin; ask the panchayat for door-to-door collection', refs: ['sbm2020']},
    {key: 'drain', text: 'Open or blocked drain next to the house', w: 2, action: 'Request drain cleaning; do not throw waste in drains', refs: ['sbm2020', 'ncvbdc']},
    {key: 'smoke', text: 'Cooking smoke inside the living area (no chimney / no separate kitchen)', w: 3, action: 'Cook outside or in a ventilated kitchen; LPG connection (PMUY); keep children away from the stove', refs: ['who_hap2014']},
    {key: 'vent', text: 'No cross-ventilation (windows closed or absent)', w: 2, action: 'Keep windows open by day; ventilation lowers smoke and TB/ARI spread', refs: ['who_hhgl2018']},
    {key: 'damp', text: 'Damp walls or mould', w: 1, action: 'Fix leaks and improve ventilation', refs: ['who_damp2009']},
    {key: 'crowd', text: 'Overcrowded (more than 3 people per sleeping room)', w: 3, auto: true, action: 'Ventilate; screen anyone with cough over 2 weeks for TB; housing scheme referral (PMAY-G)', refs: ['unhabitat2004', 'who_hhgl2018', 'ntep']},
    {key: 'animals', text: 'Animals sleep inside the living area', w: 2, action: 'Keep animals in a separate shed away from the kitchen and beds', refs: ['onehealth2022']},
    {key: 'rodents', text: 'Rat / rodent signs (droppings, burrows)', w: 1, action: 'Store grain in closed containers; rodent-proof; leptospirosis advice', refs: ['who_lepto2003']},
    {key: 'unsafe', text: 'Unsafe structure (cracks, loose roof, uncovered well, open electric wires)', w: 2, action: 'Injury prevention advice; report to panchayat housing scheme', refs: ['who_hhgl2018']},
    {key: 'hot', text: 'Very hot house (metal / asbestos roof, no fan)', w: 2, action: 'Heat-wave advice: cool roof (white paint / shade), water and ORS, avoid noon work; check elderly and infants', refs: ['ndma2019', 'who_hhgl2018']},
    {key: 'notoilet', text: 'No toilet, or toilet not used', w: 3, action: 'Toilet under SBM-G; demonstrate safe use and child faeces disposal', refs: ['sbm2020', 'jmp']},
    {key: 'farwater', text: 'Drinking water more than 30 minutes away (round trip)', w: 2, auto: true, action: 'Link to nearest safe source; safe storage advice; report to Jal Jeevan Mission / panchayat', refs: ['jmp']},
    {key: 'noelec', text: 'No electricity', w: 1, action: 'Refer to the electricity scheme; safe lighting (no kerosene lamps)', refs: ['who_hhgl2018']}
  ];
  const ENV_MAX = ENV_ITEMS.reduce((s, i) => s + i.w, 0);

  /* ---------- 2. Household behaviour and practices ---------- */
  const FREQ = ['Always', 'Sometimes', 'Never'];
  const BEHAV = [
    {key: 'hwToilet', label: 'Wash hands with soap after using the toilet', options: FREQ, risk: {Sometimes: 1, Never: 2}, action: 'Hand-washing with soap at the 5 critical times: demonstrate', refs: ['curtis2003', 'jmp']},
    {key: 'hwFood', label: 'Wash hands with soap before cooking / eating / feeding a child', options: FREQ, risk: {Sometimes: 1, Never: 2}, action: 'Hand-washing before food: demonstrate; keep soap near the kitchen', refs: ['curtis2003']},
    {key: 'treat', label: 'Drinking water is boiled, filtered or chlorinated', options: YN, risk: {No: 1}, action: 'Boil or chlorinate drinking water; give chlorine tablets if the source is unsafe', refs: ['who_dwq2022']},
    {key: 'store', label: 'Stored drinking water is covered and taken out with a ladle or tap', options: YN, risk: {No: 2}, action: 'Cover stored water; use a long-handled ladle; clean the pot weekly', refs: ['who_dwq2022', 'who_dengue2009']},
    {key: 'toiletAll', label: 'Everyone in the family uses the toilet', options: YN.concat(['No toilet']), risk: {No: 2, 'No toilet': 2}, action: 'Toilet use by all; children\'s faeces into the toilet', refs: ['sbm2020']},
    {key: 'childFaeces', label: 'Young children\'s faeces are put in the toilet', options: YN.concat(['No young child']), risk: {No: 1}, action: 'Dispose children\'s faeces in the toilet; wash hands after', refs: ['jmp']},
    {key: 'dryDay', label: 'Containers are emptied and scrubbed every week ("dry day")', options: YN, risk: {No: 2}, action: 'Weekly dry day: empty, scrub and dry coolers, tanks, pots, plant trays', refs: ['ncvbdc', 'who_dengue2009']},
    {key: 'net', label: 'Family sleeps under a bed net or uses repellent', options: YN, risk: {No: 1}, action: 'Bed nets (LLIN) / repellents, especially for pregnant women and children', refs: ['ncvbdc', 'who_gvcr2017']},
    {key: 'waste', label: 'Household waste goes into a bin / collection (not thrown or burnt)', options: YN, risk: {No: 1}, action: 'Segregate wet and dry waste; no burning', refs: ['sbm2020', 'who_aq2021']},
    {key: 'smokeIn', label: 'Anyone smokes inside the house', options: YN, risk: {Yes: 2}, action: 'Smoke-free home; quit-line 1800-112-356 and NTCP tobacco cessation', refs: ['gats2017']},
    {key: 'chew', label: 'Anyone chews tobacco / gutka / paan', options: YN, risk: {Yes: 1}, action: 'Tobacco cessation counselling; oral cancer screening at AAM', refs: ['gats2017', 'npncd2016']},
    {key: 'salt', label: 'Uses packaged iodised salt', options: YN, risk: {No: 1}, action: 'Use packaged iodised (or double-fortified) salt; less salt for BP', refs: ['nfhs5']},
    {key: 'ors', label: 'Someone can prepare ORS correctly', options: YN, risk: {No: 1}, action: 'Teach ORS and zinc for diarrhoea', refs: ['idsp']},
    {key: 'careSeek', label: 'A sick child with fever is taken for care the same day', options: YN, risk: {No: 1}, action: 'Danger signs and same-day care; fever test for malaria/dengue', refs: ['idsp', 'ncvbdc']}
  ];
  const BEHAV_MAX = BEHAV.reduce((s, q) => s + Math.max(...Object.values(q.risk)), 0);

  /* ---------- 3. Diet: 24-hour recall ---------- */
  const MDDW = ['Grains, white roots, tubers, plantains (rice, roti, ragi)', 'Pulses (dal, beans, chana)', 'Nuts and seeds (groundnut, sesame)', 'Milk and milk products (curd, buttermilk)',
    'Meat, poultry, fish', 'Eggs', 'Dark green leafy vegetables (palak, gongura, drumstick leaves)', 'Other vitamin A-rich fruits and vegetables (carrot, pumpkin, mango, papaya)', 'Other vegetables', 'Other fruits'];
  const IYCF8 = ['Breast milk', 'Grains, roots, tubers', 'Pulses, nuts, seeds', 'Milk products (milk, curd, formula)', 'Flesh foods (meat, fish, poultry)', 'Eggs', 'Vitamin A-rich fruits and vegetables', 'Other fruits and vegetables'];
  const HDDS12 = ['Cereals (rice, wheat, ragi, jowar)', 'Roots and tubers (potato, sweet potato, tapioca)', 'Vegetables', 'Fruits', 'Meat, poultry, offal', 'Eggs', 'Fish and seafood (incl. dry fish)', 'Pulses, legumes, nuts', 'Milk and milk products', 'Oils and fats', 'Sugar, jaggery, honey', 'Miscellaneous (tea, coffee, condiments)'];
  const OILS = ['Groundnut', 'Sunflower', 'Rice bran', 'Palm / palmolein', 'Mustard', 'Sesame (gingelly)', 'Coconut', 'Soybean', 'Cottonseed', 'Vanaspati / dalda', 'Ghee / butter', 'Loose (unbranded) oil'];
  const AUDIT1 = ['Never', 'Monthly or less', '2-4 times a month', '2-3 times a week', '4 or more times a week'];
  const AUDIT2 = ['1 or 2', '3 or 4', '5 or 6', '7 to 9', '10 or more'];
  const AUDIT3 = ['Never', 'Less than monthly', 'Monthly', 'Weekly', 'Daily or almost daily'];
  const TTF = ['Within 5 minutes', '6-30 minutes', '31-60 minutes', 'After 60 minutes'];
  const PHQ = ['Not at all', 'Several days', 'More than half the days', 'Nearly every day'];
  const JUNK = ['Sugary drinks / sweetened tea more than 2 cups', 'Packaged chips / biscuits / instant noodles', 'Fried snacks (bajji, samosa)', 'Sweets / bakery items'];

  /* ---------- 4. CBAC Part A (NP-NCD) ---------- */
  function cbacScore(v, ctx) {
    const age = ctx.age || 0, items = [];
    const ageP = age >= 50 ? 2 : age >= 40 ? 1 : 0;
    items.push(['Age ' + Math.floor(age) + ' y', ageP]);
    items.push(['Tobacco', {'Never': 0, 'Used to / sometimes': 1, 'Daily': 2}[v.tobacco] || 0]);
    items.push(['Alcohol daily', v.alcohol === 'Yes' ? 1 : 0]);
    const w = +v.waist || 0;
    const wP = !w ? 0 : ctx.sex === 'F' ? (w > 90 ? 2 : w > 80 ? 1 : 0) : (w > 100 ? 2 : w > 90 ? 1 : 0);
    items.push(['Waist ' + (w || '-') + ' cm', wP]);
    items.push(['Physical activity under 150 min/week', v.activity === 'No' ? 1 : 0]);
    items.push(['Family history (HTN / DM / heart disease)', v.family === 'Yes' ? 2 : 0]);
    const score = items.reduce((s, i) => s + i[1], 0);
    return {score, max: 10, pct: score * 10, band: score > 4 ? 'high' : score >= 3 ? 'moderate' : 'low', items: items.filter((i) => i[1]).map((i) => i[0] + ' (+' + i[1] + ')'),
      label: score > 4 ? 'CBAC score ' + score + ' (> 4): screen for hypertension, diabetes and common cancers' : 'CBAC score ' + score};
  }

  /* ---------- 5. Environmental measurements ---------- */
  // CPCB Noise Rules 2000, dB(A) Leq. Day 06-22, night 22-06. Silence zone = 100 m around hospitals, schools, courts.
  const NOISE_LIMITS = {Industrial: [75, 70], Commercial: [65, 55], Residential: [55, 45], 'Silence zone (school / hospital within 100 m)': [50, 40]};
  const ZONES = Object.keys(NOISE_LIMITS).concat(['Roadside (classify by area)']);
  // India NAQI breakpoints for PM2.5 (µg/m³, 24-h basis). A spot reading is only an indication.
  const PM25_AQI = [[30, 'Good'], [60, 'Satisfactory'], [90, 'Moderate'], [120, 'Poor'], [250, 'Very poor'], [Infinity, 'Severe']];
  function heatIndexC(tC, rh) {
    if (tC == null || rh == null) return null;
    const T = tC * 9 / 5 + 32;
    let hi = 0.5 * (T + 61 + (T - 68) * 1.2 + rh * 0.094);
    if ((hi + T) / 2 >= 80) {
      hi = -42.379 + 2.04901523 * T + 10.14333127 * rh - 0.22475541 * T * rh - 0.00683783 * T * T - 0.05481717 * rh * rh + 0.00122874 * T * T * rh + 0.00085282 * T * rh * rh - 0.00000199 * T * T * rh * rh;
      if (rh < 13 && T >= 80 && T <= 112) hi -= ((13 - rh) / 4) * Math.sqrt((17 - Math.abs(T - 95)) / 17);
      else if (rh > 85 && T >= 80 && T <= 87) hi += ((rh - 85) / 10) * ((87 - T) / 5);
    }
    return Math.round(((hi - 32) * 5 / 9) * 10) / 10;
  }
  // NWS bands: Caution 80-90 °F, Extreme caution 90-103, Danger 103-124, Extreme danger 125+ (converted to °C)
  const heatBand = (hiC) => (hiC == null ? null : hiC >= 51.7 ? 'Extreme danger' : hiC >= 39.4 ? 'Danger' : hiC >= 32.2 ? 'Extreme caution' : hiC >= 26.7 ? 'Caution' : 'No heat risk');
  function classifyMeasure(v, when) {
    const out = {flags: [], layers: {}};
    const hour = when ? new Date(when).getHours() : 12;
    const night = hour >= 22 || hour < 6;
    if (v.noise != null && v.noise !== '') {
      const lim = NOISE_LIMITS[v.zone] || NOISE_LIMITS.Residential;
      const L = night ? lim[1] : lim[0];
      const over = +v.noise - L;
      out.layers.noise = {value: +v.noise, limit: L, level: over > 10 ? 'red' : over > 0 ? 'amber' : 'green'};
      if (over > 0) out.flags.push({level: over > 10 ? 'high' : 'moderate', text: `Noise ${v.noise} dB(A) is ${Math.round(over)} dB over the ${night ? 'night' : 'day'} limit of ${L} for this zone`, refs: ['cpcb_noise2000', 'who_noise2018']});
    }
    if (v.pm25 != null && v.pm25 !== '') {
      const cat = PM25_AQI.find(([max]) => +v.pm25 <= max)[1];
      out.layers.pm25 = {value: +v.pm25, category: cat, level: +v.pm25 > 90 ? 'red' : +v.pm25 > 60 ? 'amber' : +v.pm25 > 15 ? 'yellow' : 'green'};
      if (+v.pm25 > 60) out.flags.push({level: +v.pm25 > 120 ? 'high' : 'moderate', text: `PM2.5 ${v.pm25} µg/m³ (${cat}): above the Indian 24-hour standard (60); WHO guideline is 15`, refs: ['naaqs2009', 'who_aq2021']});
    }
    const hi = heatIndexC(v.temp === '' ? null : +v.temp, v.rh === '' ? null : +v.rh);
    if (hi != null) {
      const b = heatBand(hi);
      out.layers.heat = {value: hi, category: b, level: hi >= 39.4 ? 'red' : hi >= 32.2 ? 'amber' : hi >= 26.7 ? 'yellow' : 'green'};
      if (hi >= 32.2) out.flags.push({level: hi >= 39.4 ? 'high' : 'moderate', text: `Heat index ${hi} °C (${b})`, refs: ['noaa_hi', 'ndma2019']});
    }
    return out;
  }
  /** Recommended measuring plan (in the app and docs/ENVIRONMENT.md). */
  const PROTOCOL = {
    points: 'Fixed points per grid, the same every round: the grid centre, plus each hotspot (main road, market, school / Anganwadi / facility = silence zone, industry / kiln / dump). Usually 4-8 points, at least 100 m apart. Take GPS every time.',
    noise: 'Sound level meter (Class 2) or a calibrated phone app for screening. 1.2-1.5 m above ground, at least 1 m from walls. 5-minute LAeq. Day round 10:00-12:00 monthly; one night round 22:00-23:00 each season. Note traffic or events.',
    pm: 'Low-cost PM2.5 sensor. 1.5 m height, away from direct smoke. 15-minute average at 07:00-09:00 and 18:00-20:00. Weekly from October to February (burning and winter inversion season), monthly otherwise. Spot readings show exposure; they are not compliance with the 24-hour standard.',
    heat: 'Shaded thermometer and hygrometer at 1.5 m, 14:00-16:00. Daily during the heat-action season (March-June) at 2 points, plus indoor readings in a sample of metal / asbestos-roof houses; monthly otherwise.',
    intervals: {Hot: 1, Burning: 7, Other: 30}
  };
  /** Days between rounds for a point in a given month. */
  function measureInterval(month) { return month >= 3 && month <= 6 ? 1 : month >= 10 || month <= 2 ? 7 : 30; }

  /* ---------- the form library ---------- */
  const fq = (key, label, type, options, why, refs, extra) => Object.assign({key, label, type, options, why, refs, vital: true}, extra || {});
  const FORMS = {
    house_env: {title: 'House environment checklist', icon: '🏠', target: 'house', interval: 180, refs: ['who_hhgl2018', 'jmp'],
      why: 'Finds housing hazards for vector-borne, water-borne and respiratory disease, injury and heat. Tick only what is wrong.',
      questions: () => [fq('items', 'Problems seen (tick only what is wrong)', 'multi', ['none'].concat(ENV_ITEMS.filter((i) => !i.auto).map((i) => i.text)), 'Each item is a known housing risk; overcrowding and water distance are added automatically.', ['who_hhgl2018'], {required: true})],
      score: (v, ctx) => {
        const ticked = ENV_ITEMS.filter((i) => (v.items || []).includes(i.text) || (i.key === 'crowd' && ctx.overcrowded) || (i.key === 'farwater' && ctx.farWater));
        const s = ticked.reduce((a, i) => a + i.w, 0), pct = Math.round((s / ENV_MAX) * 100);
        return {score: s, max: ENV_MAX, pct, band: band(pct), items: ticked.map((i) => i.text), actions: ticked.map((i) => ({text: i.action, refs: i.refs}))};
      }},
    house_behav: {title: 'Household behaviour and practices', icon: '🧼', target: 'house', interval: 180, refs: ['curtis2003', 'jmp', 'ncvbdc'],
      why: 'Hygiene, water, vector and tobacco practices that families can change. Ask the person who cooks.',
      questions: () => BEHAV.map((q) => fq(q.key, q.label, 'select', q.options, q.action, q.refs)),
      score: (v) => {
        const bad = BEHAV.filter((q) => q.risk[v[q.key]]);
        const s = bad.reduce((a, q) => a + q.risk[v[q.key]], 0), pct = Math.round((s / BEHAV_MAX) * 100);
        return {score: s, max: BEHAV_MAX, pct, band: band(pct, 15, 35), items: bad.map((q) => q.label + ': ' + v[q.key]), actions: bad.map((q) => ({text: q.action, refs: q.refs}))};
      }},
    diet24: {title: '24-hour diet recall', icon: '🍛', target: 'person', interval: 90, refs: ['mddw2016', 'iycf2021', 'ampm2008', 'nin2024'],
      why: 'What the person ate and drank yesterday, from waking to waking. Counts food groups (dietary diversity), a strong marker of micronutrient adequacy.',
      eligible: (c) => c.ageDays >= 183,
      questions: (c) => [
        fq('usual', 'Was yesterday a usual day?', 'select', ['Yes', 'No (festival / fasting / ill)'], 'Unusual days are recalled again on another day.', ['ampm2008']),
        fq('quicklist', 'Quick list: everything eaten or drunk yesterday (morning to night)', 'text', null, 'Pass 1 of the multiple-pass method: let them list freely, then probe for snacks, drinks, tea, and foods eaten outside.', ['ampm2008'], {hint: 'e.g. tea, idli + chutney, rice + dal + gongura, banana, buttermilk, biscuits'}),
        fq('groups', c.ageDays < 730 ? 'Food groups eaten yesterday (tick all, any amount)' : 'Food groups eaten yesterday (tick a group only if at least 1 tablespoon, about 15 g)', 'multi', c.ageDays < 730 ? IYCF8 : MDDW, c.ageDays < 730 ? 'WHO/UNICEF IYCF: 8 groups; 5 or more = minimum dietary diversity (6-23 months).' : 'MDD-W: 10 groups; 5 or more = minimum dietary diversity.', c.ageDays < 730 ? ['iycf2021'] : ['mddw2016'], {required: true}),
        fq('meals', 'Meals and snacks yesterday (number)', 'number', null, 'Meal frequency; for children 6-23 months, minimum meal frequency depends on age and breastfeeding.', ['iycf2021', 'nin2024']),
        fq('junk', 'Unhealthy foods yesterday (tick, or None)', 'multi', ['none'].concat(JUNK), 'High sugar, salt and fat foods displace nutritious food and raise NCD risk.', ['nin2024'])],
      score: (v, c) => {
        const groups = (v.groups || []).length, need = 5, max = c.ageDays < 730 ? 8 : 10;
        const junk = (v.junk || []).filter((x) => x !== 'none');
        const missing = (c.ageDays < 730 ? IYCF8 : MDDW).filter((g) => !(v.groups || []).includes(g));
        const acts = [];
        if (groups < need) acts.push({text: 'Diet counselling: add ' + missing.slice(0, 3).join('; ') + '. Kitchen garden; Anganwadi THR / hot-cooked meal for eligible members', refs: ['nin2024', 'poshan']});
        if (junk.length) acts.push({text: 'Cut down: ' + junk.join(', '), refs: ['nin2024']});
        return {score: groups, max, pct: Math.round((groups / max) * 100), band: groups < 3 ? 'high' : groups < need ? 'moderate' : 'low', items: [groups + ' of ' + max + ' food groups' + (groups >= need ? ' (adequate)' : ' (below 5)')].concat(junk.length ? ['Unhealthy: ' + junk.join(', ')] : []), actions: acts,
          label: (c.ageDays < 730 ? 'MDD (IYCF) ' : c.sex === 'F' && c.age >= 15 && c.age < 50 ? 'MDD-W ' : 'Dietary diversity score ') + groups + '/' + max + (groups >= need ? ' (met)' : ' (not met)')};
      }},
    iycf: {title: 'Infant and young child feeding', icon: '🍼', target: 'person', interval: 60, refs: ['iycf2021', 'hbnc2014'],
      why: 'Early and exclusive breastfeeding and timely complementary feeding prevent infection, wasting and stunting.',
      eligible: (c) => c.ageDays >= 0 && c.ageDays < 730,
      questions: (c) => [
        fq('early', 'Breastfed within 1 hour of birth', 'select', ['Yes', 'No', "Don't know"], 'Early initiation of breastfeeding.', ['iycf2021']),
        fq('breastYday', 'Breastfed yesterday', 'select', YN, 'Continued breastfeeding.', ['iycf2021']),
        c.ageDays < 183 ? fq('onlyBreast', 'Only breast milk yesterday (no water, honey, other milk)', 'select', YN, 'Exclusive breastfeeding under 6 months.', ['iycf2021'])
          : fq('solids', 'Started solid / semi-solid food', 'select', ['At 6 months', 'Before 6 months', 'After 8 months', 'Not yet'], 'Complementary feeding starts at 6 months.', ['iycf2021']),
        fq('bottle', 'Fed from a bottle with a nipple yesterday', 'select', YN, 'Bottles are hard to clean and cause diarrhoea.', ['iycf2021'])],
      score: (v, c) => {
        const bad = [];
        if (v.early === 'No') bad.push(['Late initiation of breastfeeding', 1]);
        if (v.breastYday === 'No') bad.push(['Not breastfed', 2]);
        if (c.ageDays < 183 && v.onlyBreast === 'No') bad.push(['Not exclusively breastfed under 6 months', 3]);
        if (c.ageDays >= 183 && ['Before 6 months', 'After 8 months', 'Not yet'].includes(v.solids)) bad.push(['Complementary food ' + v.solids.toLowerCase(), 2]);
        if (v.bottle === 'Yes') bad.push(['Bottle feeding', 1]);
        const s = bad.reduce((a, b) => a + b[1], 0);
        return {score: s, max: 7, pct: Math.round((s / 7) * 100), band: s >= 3 ? 'high' : s ? 'moderate' : 'low', items: bad.map((b) => b[0]),
          actions: bad.length ? [{text: 'IYCF counselling at home; mother support group / Anganwadi; recheck growth in 2 weeks', refs: ['iycf2021', 'poshan']}] : []};
      }},
    cbac: {title: 'CBAC: NCD risk (30+)', icon: '❤️', target: 'person', interval: 365, refs: ['npncd2016', 'cbac'],
      why: 'Community Based Assessment Checklist (NP-NCD). Score over 4 means screening for hypertension, diabetes and common cancers at the AAM.',
      eligible: (c) => c.age >= 30,
      questions: (c) => [
        fq('tobacco', 'Smoke or chew tobacco', 'select', ['Never', 'Used to / sometimes', 'Daily'], 'Tobacco: 0 / 1 / 2 points.', ['cbac', 'gats2017']),
        fq('alcohol', 'Drink alcohol daily', 'select', YN, 'Daily alcohol: 1 point.', ['cbac']),
        fq('waist', 'Waist (cm, at the navel)', 'number', null, c.sex === 'F' ? 'Women: 80 or less = 0, 81-90 = 1, over 90 = 2.' : 'Men: 90 or less = 0, 91-100 = 1, over 100 = 2.', ['cbac']),
        fq('activity', 'At least 150 minutes of physical activity a week', 'select', YN, 'Less than 150 minutes: 1 point.', ['cbac']),
        fq('family', 'Parent or sibling with high BP, diabetes or heart disease', 'select', YN, 'Family history: 2 points.', ['cbac'])],
      score: (v, c) => { const r = cbacScore(v, c); return Object.assign(r, {actions: r.score > 4 ? [{text: 'Refer to the Ayushman Arogya Mandir for BP, blood sugar and oral / breast / cervical cancer screening', refs: ['npncd2016']}, {text: 'Lifestyle counselling: tobacco, salt, activity, weight', refs: ['npncd2016', 'nin2024']}] : []}); }},
    env_measure: {title: 'Environment measurement', icon: '📟', target: 'grid', interval: 30, refs: ['cpcb_noise2000', 'naaqs2009', 'who_aq2021', 'noaa_hi'],
      why: 'Noise, particulate matter and heat at fixed points in the grid. Readings build map layers and the grid risk profile.',
      questions: () => [
        fq('point', 'Measuring point name', 'text', null, 'Use the same point names every round so trends can be compared.', ['who_gis'], {required: true, hint: 'e.g. P1 grid centre, P2 market, P3 school gate'}),
        fq('gps', 'Location (GPS)', 'gps', null, 'Each reading becomes a point on the map layer.', ['who_gis']),
        fq('zone', 'Area type (for noise limits)', 'select', ZONES, 'CPCB noise limits differ for industrial, commercial, residential and silence zones.', ['cpcb_noise2000'], {required: true}),
        fq('noise', 'Noise, dB(A) LAeq over 5 minutes', 'number', null, 'Noise raises blood pressure and disturbs sleep and learning.', ['cpcb_noise2000', 'who_noise2018']),
        fq('pm25', 'PM2.5, µg/m³ (15-minute average)', 'number', null, 'Fine particles cause pneumonia, COPD, heart disease and low birth weight.', ['naaqs2009', 'who_aq2021']),
        fq('pm10', 'PM10, µg/m³', 'number', null, 'Coarse dust from roads, construction and quarries.', ['naaqs2009']),
        fq('temp', 'Air temperature, °C (shade)', 'number', null, 'With humidity gives the heat index.', ['noaa_hi', 'ndma2019']),
        fq('rh', 'Relative humidity, %', 'number', null, 'Humid heat stops sweat cooling the body.', ['noaa_hi']),
        fq('device', 'Instrument', 'text', null, 'Record the device so readings can be corrected later.', ['who_aq2021'], {remember: true}),
        fq('note', 'What is happening (traffic, burning, event)', 'text', null, 'Explains unusual readings.', ['who_gis'])],
      score: (v, c) => {
        const k = classifyMeasure(v, c.when);
        const order = {high: 2, moderate: 1};
        const worst = k.flags.reduce((m, f) => Math.max(m, order[f.level] || 0), 0);
        return {score: k.flags.length, max: 3, pct: worst * 50, band: worst === 2 ? 'high' : worst ? 'moderate' : 'low', items: k.flags.map((f) => f.text), layers: k.layers,
          actions: k.flags.map((f) => ({text: /Noise/.test(f.text) ? 'Report to the Pollution Control Board / police; IEC on horns and loudspeakers; protect schools (silence zone)' : /PM2.5/.test(f.text) ? 'Find the source (burning, kiln, dust); advise masks and indoor stay for children, elderly, asthma and COPD patients' : 'Heat action: warn the grid through the volunteer; water and ORS points; avoid outdoor work 12-16 h; check elderly and infants', refs: f.refs}))};
      }},
    school_screen: {title: 'School / Anganwadi health screening (RBSK)', icon: '🏫', target: 'place', placeTypes: ['school', 'anganwadi'], interval: 365, refs: ['rbsk2013'],
      why: 'RBSK teams screen children for the 4 Ds: defects at birth, diseases, deficiencies and developmental delays. Anganwadis twice a year, schools once a year.',
      questions: () => [
        fq('date', 'Screening date', 'date', null, 'For the yearly (school) / six-monthly (Anganwadi) cycle.', ['rbsk2013'], {required: true}),
        fq('enrolled', 'Children enrolled', 'number', null, 'Denominator for coverage.', ['rbsk2013']),
        fq('screened', 'Children screened', 'number', null, 'Coverage = screened / enrolled.', ['rbsk2013'], {required: true}),
        fq('defects', 'Found: defects at birth', 'number', null, '4 Ds.', ['rbsk2013']), fq('diseases', 'Found: diseases (skin, ear, dental, RHD…)', 'number', null, '4 Ds.', ['rbsk2013']),
        fq('deficiencies', 'Found: deficiencies (anaemia, SAM, vitamin A, goitre)', 'number', null, '4 Ds.', ['rbsk2013']), fq('delays', 'Found: developmental delays / disability', 'number', null, '4 Ds.', ['rbsk2013']),
        fq('referred', 'Referred to DEIC / PHC', 'number', null, 'Referrals must be followed up.', ['rbsk2013'])],
      score: (v) => {
        const cov = v.enrolled > 0 ? Math.round((v.screened / v.enrolled) * 100) : null;
        const found = ['defects', 'diseases', 'deficiencies', 'delays'].reduce((s, k) => s + (+v[k] || 0), 0);
        const acts = [];
        if (cov != null && cov < 90) acts.push({text: 'Coverage ' + cov + '%: plan a mop-up session for absent children', refs: ['rbsk2013']});
        if (+v.referred) acts.push({text: 'Follow up ' + v.referred + ' referred children within 2 weeks (DEIC / PHC)', refs: ['rbsk2013']});
        return {score: found, max: +v.screened || 0, pct: v.screened ? Math.round((found / v.screened) * 100) : 0, band: cov != null && cov < 70 ? 'high' : acts.length ? 'moderate' : 'low',
          items: [(cov == null ? '' : 'Coverage ' + cov + '% · ') + found + ' children with findings'], actions: acts};
      }},
    household_diet: {title: 'Household diet (HDDS) and cooking', icon: '🥘', target: 'house', interval: 180, refs: ['hdds2006', 'nin2024', 'who_salt2012', 'who_sugar2015', 'fssai_oil'],
      why: 'What the household ate yesterday (12 food groups), how much oil, salt and sugar it uses in a month, and how it cooks. Ask the person who cooks.',
      questions: () => [
        fq('groups', 'Food groups anyone in the household ate yesterday', 'multi', HDDS12, 'Household Dietary Diversity Score (FANTA): count of 12 groups, a proxy for household food access.', ['hdds2006'], {required: true}),
        fq('members', 'People who usually eat here', 'number', null, 'To work out oil, salt and sugar per person per day.', ['nin2024'], {required: true}),
        fq('oilLitres', 'Cooking oil used in a month (litres)', 'number', null, 'Too much oil means excess calories and NCD risk. ICMR-NIN advises limiting visible fat and oil.', ['nin2024']),
        fq('oilTypes', 'Oils and fats used (tick all)', 'multi', OILS, 'Mixing or rotating oils gives a better fatty-acid balance; vanaspati and repeatedly heated oil add trans fats.', ['nin2024', 'fssai_oil']),
        fq('reuse', 'Oil left after frying is used again', 'select', ['Never', 'Sometimes', 'Always'], 'Re-heating oil forms polar compounds and trans fats; FSSAI limits re-use.', ['fssai_oil']),
        fq('fry', 'Deep-fried food cooked at home', 'select', ['Rarely', 'Weekly', 'Daily'], 'Frequent deep frying raises oil intake.', ['nin2024']),
        fq('saltKg', 'Salt used in a month (kg)', 'number', null, 'WHO: less than 5 g salt per person a day. Pickles and papad add more.', ['who_salt2012', 'nin2024']),
        fq('pickle', 'Pickles / papad / dry fish eaten daily', 'select', YN, 'Hidden salt.', ['who_salt2012']),
        fq('sugarKg', 'Sugar / jaggery used in a month (kg)', 'number', null, 'WHO: free sugars under 10% of energy, ideally under 5% (about 25 g a day).', ['who_sugar2015']),
        fq('methods', 'Usual cooking practices (tick all)', 'multi', ['Pressure cooking', 'Vegetables washed before cutting', 'Rice water (ganji) thrown away', 'Vegetables over-cooked', 'Food kept and re-heated next day'], 'Some practices lose vitamins (throwing away rice water, cutting before washing, over-cooking).', ['nin2024'])],
      score: (v) => {
        const g = (v.groups || []).length, n = +v.members || 0, flags = [], acts = [];
        const perDay = (kgOrL, gramsPerUnit) => (n && kgOrL ? Math.round((kgOrL * gramsPerUnit) / n / 30) : null);
        const oil = perDay(+v.oilLitres, 910), salt = perDay(+v.saltKg, 1000), sugar = perDay(+v.sugarKg, 1000);
        if (g < 4) flags.push(['Low household dietary diversity (' + g + '/12)', 3]); else if (g < 6) flags.push(['Moderate household dietary diversity (' + g + '/12)', 1]);
        if (oil != null && oil > 30) flags.push(['Oil about ' + oil + ' g per person a day (above the 30 g working cut-off)', oil > 45 ? 3 : 2]);
        if (salt != null && salt > 5) flags.push(['Salt about ' + salt + ' g per person a day (WHO < 5)', salt > 10 ? 3 : 2]);
        if (sugar != null && sugar > 25) flags.push(['Sugar about ' + sugar + ' g per person a day', 2]);
        if (v.reuse === 'Always') flags.push(['Frying oil always re-used', 2]); else if (v.reuse === 'Sometimes') flags.push(['Frying oil sometimes re-used', 1]);
        if ((v.oilTypes || []).includes('Vanaspati / dalda')) flags.push(['Uses vanaspati (trans fat)', 2]);
        if (v.fry === 'Daily') flags.push(['Deep-fried food daily', 2]);
        if (v.pickle === 'Yes') flags.push(['Pickles / papad daily (hidden salt)', 1]);
        const lost = (v.methods || []).filter((m) => /thrown|over-cooked/.test(m));
        if (lost.length) flags.push(['Vitamin loss: ' + lost.join(', '), 1]);
        if (g < 6) acts.push({text: 'Add pulses, green leafy vegetables, fruit, milk or eggs; kitchen garden; PDS and Anganwadi entitlements', refs: ['nin2024', 'nfsa2013', 'poshan']});
        if ((oil != null && oil > 30) || v.reuse !== 'Never' || v.fry === 'Daily' || (v.oilTypes || []).includes('Vanaspati / dalda')) acts.push({text: 'Measure oil for the month; use less; mix or rotate oils; do not re-use frying oil; avoid vanaspati', refs: ['nin2024', 'fssai_oil']});
        if ((salt != null && salt > 5) || v.pickle === 'Yes') acts.push({text: 'Less salt: no extra salt at the table, fewer pickles and papad; BP check for adults', refs: ['who_salt2012', 'npncd2016']});
        if (sugar != null && sugar > 25) acts.push({text: 'Cut sugar in tea and sweets; avoid sugary drinks', refs: ['who_sugar2015']});
        const s = flags.reduce((a, f) => a + f[1], 0), pct = Math.min(100, Math.round((s / 14) * 100));
        return {score: g, max: 12, pct, band: band(pct, 20, 40), label: 'HDDS ' + g + '/12' + (oil != null ? ' · oil ' + oil + ' g' : '') + (salt != null ? ' · salt ' + salt + ' g' : ''), items: flags.map((f) => f[0]), actions: acts,
          perPerson: {oil, salt, sugar}};
      }},
    personal: {title: 'Personal history and addictions', icon: '🚬', target: 'person', interval: 365, refs: ['gats2017', 'auditc1998', 'assist2010', 'phq2_2003'],
      why: 'Tobacco, alcohol and other substances, mood, sleep and past illness. Ask privately, without judging. Answers are confidential.',
      eligible: (c) => c.age >= 10,
      questions: (c) => [
        fq('smoke', 'Smokes (bidi / cigarette / hookah)', 'select', ['Never', 'Quit', 'Bidi', 'Cigarette', 'Both / other'], 'Tobacco is the leading preventable cause of cancer, heart and lung disease.', ['gats2017']),
        fq('perDay', 'Number smoked per day', 'number', null, 'With years smoked gives pack-years (per day ÷ 20 × years).', ['hsi1989'], {when: (x) => /Bidi|Cigarette|Both/.test(x.smoke || ''), whenText: 'if smoking'}),
        fq('years', 'Years of smoking', 'number', null, 'Pack-years above 20 raise lung-cancer and COPD risk.', ['hsi1989'], {when: (x) => /Bidi|Cigarette|Both|Quit/.test(x.smoke || ''), whenText: 'if smoking now or before'}),
        fq('firstUse', 'Time from waking to first smoke / chew', 'select', TTF, 'Heaviness of Smoking Index: time to first use (0-3) + number per day (0-3); 5-6 = high dependence.', ['hsi1989'], {when: (x) => /Bidi|Cigarette|Both/.test(x.smoke || '') || /Gutka|Khaini|Paan/.test(x.chew || ''), whenText: 'if using tobacco'}),
        fq('chew', 'Chews tobacco', 'select', ['Never', 'Quit', 'Gutka / pan masala', 'Khaini / zarda', 'Paan with tobacco'], 'Smokeless tobacco causes oral cancer; India has the most users.', ['gats2017']),
        fq('a1', 'Alcohol: how often', 'select', AUDIT1, 'AUDIT-C question 1 (0-4 points). Total 4 or more in men, 3 or more in women = hazardous drinking.', ['auditc1998', 'bradley2007', 'audit2001']),
        fq('a2', 'Alcohol: drinks on a typical drinking day', 'select', AUDIT2, 'AUDIT-C question 2. One drink = a small peg (30 ml spirit), a small beer or a glass of toddy.', ['auditc1998'], {when: (x) => x.a1 && x.a1 !== 'Never', whenText: 'if drinks'}),
        fq('a3', 'Alcohol: 6 or more drinks on one occasion', 'select', AUDIT3, 'AUDIT-C question 3 (binge drinking).', ['auditc1998'], {when: (x) => x.a1 && x.a1 !== 'Never', whenText: 'if drinks'}),
        fq('drugs', 'Other substances in the last 3 months (tick, or None)', 'multi', ['none', 'Ganja / bhang (cannabis)', 'Opium / heroin / other opioids', 'Sleeping pills without prescription', 'Whitener / glue / inhalants', 'Other'], 'WHO ASSIST substance list; any use needs a brief intervention.', ['assist2010']),
        fq('phq1', 'Last 2 weeks: little interest or pleasure in doing things', 'select', PHQ, 'PHQ-2 question 1 (0-3).', ['phq2_2003'], {when: (x) => (x.age || 0) >= 12, whenText: '12 years and older'}),
        fq('phq2', 'Last 2 weeks: feeling down, depressed or hopeless', 'select', PHQ, 'PHQ-2 question 2; total 3 or more = screen further.', ['phq2_2003'], {when: (x) => (x.age || 0) >= 12, whenText: '12 years and older'}),
        fq('sleep', 'Hours of sleep at night', 'number', null, 'Short sleep is linked to hypertension, diabetes and poor mood.', ['nin2024']),
        fq('past', 'Past illness (tick, or None)', 'multi', ['none', 'TB in the past', 'Admitted to hospital in the last year', 'Surgery', 'Major injury / accident', 'Snake / dog bite', 'Jaundice', 'Malaria / dengue'], 'Past TB and recent admissions change follow-up and risk.', ['ntep', 'idsp']),
        fq('meds', 'Medicines taken regularly', 'text', null, 'Checks adherence and harmful self-medication.', ['npncd2016']),
        fq('allergy', 'Drug or food allergy', 'text', null, 'Safety before any treatment.', ['npncd2016'])].map((q) => (c.age < 15 && /^(smoke|perDay|years|firstUse|chew|a1|a2|a3)$/.test(q.key) ? Object.assign(q, {vital: false}) : q)),
      score: (v, c) => {
        const flags = [], acts = [];
        const smoking = /Bidi|Cigarette|Both/.test(v.smoke || ''), chewing = /Gutka|Khaini|Paan/.test(v.chew || '');
        const packYears = v.perDay && v.years ? Math.round((v.perDay / 20) * v.years * 10) / 10 : null;
        const ttf = TTF.indexOf(v.firstUse), cpd = +v.perDay || 0;
        const hsi = ttf < 0 ? null : (3 - ttf) + (smoking ? (cpd >= 31 ? 3 : cpd >= 21 ? 2 : cpd >= 11 ? 1 : 0) : 0);
        const dep = hsi == null ? '' : hsi >= 5 ? ', high dependence (HSI ' + hsi + ')' : hsi >= 2 ? ', medium dependence (HSI ' + hsi + ')' : ', low dependence (HSI ' + hsi + ')';
        if (smoking || chewing) flags.push(['Uses tobacco' + (packYears ? ' (' + packYears + ' pack-years)' : '') + dep, hsi >= 5 ? 3 : 2]);
        const audit = AUDIT1.indexOf(v.a1 || 'Never') + Math.max(0, AUDIT2.indexOf(v.a2)) + Math.max(0, AUDIT3.indexOf(v.a3));
        const auditPos = audit >= (c.sex === 'F' ? 3 : 4);
        if (auditPos) flags.push(['AUDIT-C ' + audit + ': hazardous drinking', audit >= 8 ? 3 : 2]);
        const drugs = (v.drugs || []).filter((d) => d !== 'none');
        if (drugs.length) flags.push(['Substance use: ' + drugs.join(', '), 3]);
        const phq = Math.max(0, PHQ.indexOf(v.phq1)) + Math.max(0, PHQ.indexOf(v.phq2));
        if (phq >= 3) flags.push(['PHQ-2 score ' + phq + ': possible depression', 3]);
        if (v.sleep && +v.sleep < 6) flags.push(['Sleeps under 6 hours', 1]);
        if ((v.past || []).includes('TB in the past')) flags.push(['Past TB: screen if cough', 1]);
        if (smoking || chewing) acts.push({text: 'Brief advice to quit (5 A\'s); national quit-line 1800-112-356; Tobacco Cessation Centre referral' + (packYears >= 20 ? '; ask about breathlessness (COPD)' : ''), refs: ['ntcp', 'gats2017']});
        if (auditPos || drugs.length) acts.push({text: 'Brief intervention; referral to the District Mental Health Programme / de-addiction centre; Tele-MANAS 14416', refs: ['audit2001', 'assist2010', 'telemanas']});
        if (phq >= 3) acts.push({text: 'PHQ-9 by the MO / CHO; Tele-MANAS 14416; ask about self-harm and refer the same day if any', refs: ['phq2_2003', 'telemanas']});
        const s = flags.reduce((a, f) => a + f[1], 0);
        return {score: s, max: 13, pct: Math.min(100, Math.round((s / 13) * 100)), band: flags.some((f) => f[1] >= 3) ? 'high' : flags.length ? 'moderate' : 'low', items: flags.map((f) => f[0]), actions: acts,
          label: flags.length ? flags.map((f) => f[0]).join('; ') : 'No risk found', audit, packYears, phq, hsi};
      }}
  };

  /* ---------- custom forms: one line per question ----------
     Question text | type | options (mark risky options with *) | why (optional)
     types: yesno, select, multi, number, text, date.  Example:
       Mosquito coil used daily | yesno | Yes, No* | Personal protection
       Main problem | select | None, Water*, Waste*, Drain* */
  function parseCustom(def) {
    const lines = String(def.lines || '').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
    const qs = lines.map((l, i) => {
      const [label, type0, opts, why] = l.split('|').map((s) => (s || '').trim());
      const type = (type0 || 'text').toLowerCase();
      if (!label) throw new Error('Line ' + (i + 1) + ': question text is missing');
      if (!['yesno', 'select', 'multi', 'number', 'text', 'date'].includes(type)) throw new Error('Line ' + (i + 1) + ': unknown type "' + type0 + '"');
      let options = type === 'yesno' ? (opts ? opts.split(',') : ['Yes', 'No']) : opts ? opts.split(',') : null;
      if ((type === 'select' || type === 'multi') && !(options && options.length)) throw new Error('Line ' + (i + 1) + ': options are needed');
      const risky = (options || []).filter((o) => o.trim().endsWith('*')).map((o) => o.trim().replace(/\*$/, '').trim());
      options = options && options.map((o) => o.trim().replace(/\*$/, '').trim());
      return {key: 'q' + (i + 1), label, type: type === 'yesno' ? 'select' : type, options, risky, why: why || 'Custom question added by ' + (def.by || 'a supervisor') + '.', refs: [], vital: true};
    });
    if (!qs.length) throw new Error('Add at least one question');
    const max = qs.filter((q) => q.risky.length).length;
    return {id: 'custom_' + def.id, custom: true, title: def.title, icon: '📝', target: def.target || 'house', interval: +def.interval || 365, why: def.why || 'Custom form.', refs: [],
      questions: () => qs,
      score: (v) => {
        const bad = qs.filter((q) => q.risky.length && [].concat(v[q.key] || []).some((x) => q.risky.includes(x)));
        const pct = max ? Math.round((bad.length / max) * 100) : 0;
        return {score: bad.length, max, pct, band: band(pct, 25, 50), items: bad.map((q) => q.label + ': ' + [].concat(v[q.key]).join(', ')), actions: []};
      }};
  }

  /** All forms: built-in + custom definitions. */
  function library(customDefs) {
    const out = Object.entries(FORMS).map(([id, f]) => Object.assign({id}, f));
    for (const d of customDefs || []) { try { out.push(parseCustom(d)); } catch (e) { /* skip broken drafts */ } }
    return out;
  }
  const findForm = (lib, id) => lib.find((f) => f.id === id);

  /** Context for a person / house used by eligibility, questions and scores. */
  function personCtx(p, on) { const d = core.ageDays(p.dob, on); return {ageDays: d == null ? -1 : d, age: d == null ? -1 : d / 365.25, sex: p.sex}; }

  /** Forms to suggest for a target, with a plain reason and whether due. responses = this target's earlier responses. */
  function suggest(lib, targetType, target, ctx, responses, on) {
    on = on || core.today();
    const out = [];
    for (const f of lib) {
      if (f.target !== targetType) continue;
      if (f.placeTypes && !f.placeTypes.includes(target.type)) continue;
      if (f.eligible && !f.eligible(ctx)) continue;
      const last = (responses || []).filter((r) => r.formId === f.id).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
      let interval = f.interval;
      if (f.id === 'school_screen' && target.type === 'anganwadi') interval = 182;
      if (last && last.result && last.result.band === 'high') interval = Math.min(interval, 90); // recheck sooner when high risk
      const due = last ? core.addDays(last.date, interval) : on;
      let reason = '';
      if (!last) reason = 'Not done yet';
      else if (due <= on) reason = 'Last done ' + last.date + (last.result && last.result.band === 'high' ? ' (high risk: recheck)' : '');
      if (f.id === 'diet24' && ctx.pregnant) reason = (reason ? reason + '; ' : '') + 'pregnant: diet matters for anaemia and birth weight';
      if (f.id === 'cbac' && ctx.conditions && ctx.conditions.length) reason = (reason ? reason + '; ' : '') + 'already has ' + ctx.conditions.join(', ');
      out.push({formId: f.id, title: f.title, icon: f.icon, due, isDue: due <= on, reason: reason || 'Next due ' + due, last: last || null});
    }
    return out.sort((a, b) => (b.isDue - a.isDue) || (a.due < b.due ? -1 : 1));
  }

  /* ---------- consolidated scores ---------- */
  const latest = (responses, formId, targetId) => responses.filter((r) => r.formId === formId && r.targetId === targetId).sort((a, b) => (a.date < b.date ? 1 : -1))[0] || null;
  /** House risk 0-100 from 6 parts. Parts not yet assessed are marked missing and the total is scaled over what is known. */
  function houseRisk(h, ctx) {
    const parts = [];
    const env = latest(ctx.responses, 'house_env', h.id), beh = latest(ctx.responses, 'house_behav', h.id);
    parts.push({name: 'Housing environment', max: 35, value: env ? Math.round(env.result.pct * 0.35) : null});
    parts.push({name: 'Behaviour and practices', max: 30, value: beh ? Math.round(beh.result.pct * 0.30) : null});
    const recentLarvae = h.entoDate && core.daysBetween(h.entoDate, ctx.on || core.today()) <= 30;
    parts.push({name: 'Larvae in containers (30 days)', max: 10, value: h.entoDate ? (recentLarvae && +h.containersPositive > 0 ? 10 : 0) : null});
    parts.push({name: 'Overcrowding', max: 10, value: ctx.crowding && ctx.crowding.perRoom != null ? (ctx.crowding.overcrowded ? 10 : 0) : null});
    parts.push({name: 'Drinking water far / unsafe', max: 5, value: h.water ? ((+h.waterTime > 30 || ['Open well', 'Pond / river', 'Tanker'].includes(h.water) || (ctx.waterDistance > 500 && h.water !== 'Piped into house')) ? 5 : 0) : null});
    parts.push({name: 'Solid fuel / no toilet', max: 10, value: h.fuel || h.toilet ? ((/Wood|Coal|Kerosene/.test(h.fuel || '') ? 5 : 0) + (/Open defecation|not used/.test(h.toilet || '') ? 5 : 0)) : null});
    const known = parts.filter((p) => p.value != null);
    const maxKnown = known.reduce((s, p) => s + p.max, 0);
    const score = maxKnown ? Math.round((known.reduce((s, p) => s + p.value, 0) / maxKnown) * 100) : null;
    return {score, band: score == null ? 'unknown' : band(score, 25, 45), parts, complete: known.length === parts.length};
  }
  /** Grid profile: house-risk distribution, measurements, latest suggestions from surveillance, schools nearby. */
  function gridScore(b, on) {
    on = on || core.today();
    const resp = b.responses || [];
    const houses = (b.houses || []).map((h) => ({h, r: houseRisk(h, {responses: resp, on, crowding: b.crowding && b.crowding[h.id], waterDistance: b.waterDistance && b.waterDistance[h.id]})}));
    const scored = houses.filter((x) => x.r.score != null);
    const high = scored.filter((x) => x.r.band === 'high');
    const meas = resp.filter((r) => r.formId === 'env_measure' && core.daysBetween(r.date, on) <= 90);
    const pctOver = (layer, test) => { const m = meas.filter((r) => r.result.layers && r.result.layers[layer]); return m.length ? Math.round((m.filter((r) => test(r.result.layers[layer])).length / m.length) * 100) : null; };
    const ind = surv.indicators(b, on);
    const parts = [
      {name: 'Houses at high risk', value: scored.length ? Math.round((high.length / scored.length) * 100) : null, unit: '%', bad: 20},
      {name: 'Breteau Index', value: ind.ento.BI, unit: '', bad: 20},
      {name: 'Noise readings over limit (90 d)', value: pctOver('noise', (l) => l.value > l.limit), unit: '%', bad: 50},
      {name: 'PM2.5 readings over 60 (90 d)', value: pctOver('pm25', (l) => l.value > 60), unit: '%', bad: 30},
      {name: 'Heat index in Danger band (90 d)', value: pctOver('heat', (l) => l.value >= 39.4), unit: '%', bad: 20},
      {name: 'Fully immunised 12-23 m', value: ind.fullyImmunisedPct, unit: '%', bad: -90},
      {name: 'Houses visited in 90 days', value: ind.coveragePct, unit: '%', bad: -80}
    ];
    const flagged = parts.filter((p) => p.value != null && (p.bad < 0 ? p.value < -p.bad : p.value >= p.bad));
    const tier = flagged.length >= 3 ? 'high' : flagged.length ? 'moderate' : 'low';
    const noChecklist = (b.houses || []).filter((h) => !latest(resp, 'house_env', h.id)).length;
    return {noChecklist, tier, parts, flagged, houses: houses.map((x) => ({id: x.h.id, houseNo: x.h.houseNo, score: x.r.score, band: x.r.band})), assessed: scored.length, measurements: meas.length};
  }
  /** Schools and Anganwadis within `metres` of the grid centre, with their screening status. */
  function schoolPlan(centre, places, responses, on) {
    on = on || core.today();
    return core.within(centre, (places || []).filter((p) => p.type === 'school' || p.type === 'anganwadi'), 2000).map((p) => {
      const last = latest(responses || [], 'school_screen', p.id);
      const every = p.type === 'anganwadi' ? 182 : 365;
      const due = last ? core.addDays(last.values.date || last.date, every) : on;
      return {place: p, distance: p.d, last, due, isDue: due <= on};
    });
  }
  /** Score-based interventions, same shape as surveillance.suggest(). */
  function scoreActions(b, on) {
    on = on || core.today();
    const out = [];
    const g = gridScore(b, on);
    const resp = b.responses || [];
    const add = (s) => out.push(Object.assign({level: 'routine', targets: [], refs: [], actions: [], dueDays: 14}, s));
    for (const x of g.houses.filter((y) => y.band === 'high')) {
      const env = latest(resp, 'house_env', x.id), beh = latest(resp, 'house_behav', x.id);
      const acts = [].concat(env ? env.result.actions || [] : [], beh ? beh.result.actions || [] : []);
      add({key: 'hrisk_' + x.id, level: 'high', title: `House ${x.houseNo}: high risk score ${x.score}/100`, why: 'Consolidated house score (environment, practices, larvae, crowding, water, fuel/toilet) is 45 or more.',
        actions: ['Counselling visit within 7 days with the family; agree 2-3 changes'].concat(acts.slice(0, 5).map((a) => a.text)), refs: [...new Set(['who_hhgl2018'].concat(...acts.map((a) => a.refs || [])))], targets: [{type: 'house', id: x.id}], dueDays: 7});
    }
    const pctHigh = g.parts[0].value;
    if (pctHigh != null && pctHigh >= 20) add({key: 'grid_wash', level: 'high', title: `${pctHigh}% of assessed houses are high risk: community campaign`, why: 'One in five or more houses is high risk: a grid-wide approach works better than house by house.', actions: ['Community meeting with the volunteer, VHSNC and SHG groups', 'Grid "dry day" and clean-up drive with the panchayat', 'Hand-washing and safe water demonstrations at the Anganwadi / school'], refs: ['curtis2003', 'sbm2020', 'ncvbdc'], dueDays: 14});
    for (const r of resp.filter((x) => (x.formId === 'cbac' || x.formId === 'diet24' || x.formId === 'iycf') && x.result && x.result.band === 'high' && core.daysBetween(x.date, on) <= 90)) {
      const f = FORMS[r.formId];
      add({key: 'resp_' + r.id, level: r.formId === 'iycf' ? 'high' : 'routine', title: `${f.title}: ${r.result.label || r.result.band} (${r.personName || ''})`, why: (r.result.items || []).join('; '), actions: (r.result.actions || []).map((a) => a.text), refs: f.refs, targets: [{type: 'person', id: r.targetId}], dueDays: r.formId === 'iycf' ? 7 : 30});
    }
    for (const r of resp.filter((x) => x.formId === 'env_measure' && x.result && x.result.band !== 'low' && core.daysBetween(x.date, on) <= 14)) {
      add({key: 'meas_' + r.id, level: r.result.band === 'high' ? 'high' : 'routine', title: `Environment: ${r.values.point || 'point'} (${r.date})`, why: r.result.items.join('; '), actions: r.result.actions.map((a) => a.text), refs: [...new Set([].concat(...r.result.actions.map((a) => a.refs)))], dueDays: 7});
    }
    for (const s of schoolPlan(b.grid && b.grid.centre, b.allPlaces || b.places, resp, on).filter((x) => x.isDue)) {
      add({key: 'school_' + s.place.id, title: `Plan RBSK screening: ${s.place.name || 'school'} (${core.distanceText(s.distance)})`, why: s.last ? 'Last screening ' + (s.last.values.date || s.last.date) : 'No screening recorded.', actions: ['Fix a date with the head teacher / AWW and the RBSK mobile team', 'Take the class / AWC register; list children found in this grid'], refs: ['rbsk2013'], targets: [{type: 'place', id: s.place.id}], dueDays: 30});
    }
    return out.map((s) => Object.assign(s, {due: core.addDays(on, s.dueDays)}));
  }


  /* ---------- low-cost community screening (what is needed, feasible and cheap at grid level) ----------
     Chosen by Wilson-Jungner principles: common or serious condition, a simple cheap test a volunteer / ASHA / ANM can do,
     and free treatment available in the public system. cost = approximate consumables per person in ₹ (equipment is extra); check local rates. */
  const SCREENINGS = [
    {id: 'bp', label: 'Blood pressure', who: 'Adults 30+ (and 18+ with CBAC > 4)', eligible: (c) => c.age >= 30, interval: 365, tool: 'Validated digital BP monitor (about ₹1,500-2,500 each)', cost: 0, by: 'ASHA / volunteer, confirmed by CHO / MO', priority: 1,
      why: 'Hypertension is common and mostly undetected; drugs are free under NP-NCD.', refs: ['npncd_og2023', 'npncd2016']},
    {id: 'sugar', label: 'Blood sugar (random capillary)', who: 'Adults 30+', eligible: (c) => c.age >= 30, interval: 365, tool: 'Glucometer + strip and lancet', cost: 15, by: 'ANM / CHO / trained volunteer', priority: 1,
      why: 'Diabetes is common and silent; free drugs at AAM / PHC.', refs: ['npncd_og2023']},
    {id: 'oral', label: 'Oral cancer (mouth look)', who: 'Adults 30+, all tobacco users first', eligible: (c) => c.age >= 30, interval: 1826, tool: 'Torch, gloves, tongue depressor', cost: 5, by: 'ANM / CHO (trained)', priority: 2,
      why: 'Oral cancer is very common in India because of smokeless tobacco; early lesions are visible.', refs: ['npncd_og2023', 'gats2017']},
    {id: 'breast', label: 'Breast (clinical breast examination)', who: 'Women 30+', eligible: (c) => c.age >= 30 && c.sex === 'F', interval: 1826, tool: 'Trained hands, privacy', cost: 0, by: 'ANM / CHO (female)', priority: 2,
      why: 'Commonest cancer in Indian women; most present late.', refs: ['npncd_og2023']},
    {id: 'cervix', label: 'Cervix (VIA with acetic acid)', who: 'Women 30-65', eligible: (c) => c.age >= 30 && c.age <= 65 && c.sex === 'F', interval: 1826, tool: 'Acetic acid, speculum, lamp (at the AAM / PHC)', cost: 20, by: 'Trained ANM / staff nurse at facility: the grid team mobilises', priority: 2,
      why: 'Cervical cancer is preventable with screen-and-treat.', refs: ['npncd_og2023']},
    {id: 'hb', label: 'Anaemia (haemoglobin)', who: 'Pregnant women, women 15-49, adolescents 10-19, children 6-59 months', eligible: (c) => c.pregnant || (c.sex === 'F' && c.age >= 15 && c.age < 50) || (c.age >= 10 && c.age < 20) || (c.ageDays >= 183 && c.ageDays < 1826), interval: 182, tool: 'Digital haemoglobinometer + strip (Anemia Mukt Bharat: test, treat, talk)', cost: 25, by: 'ANM / trained volunteer', priority: 1,
      why: 'More than half of Indian women and children are anaemic (NFHS-5); iron-folic acid is free.', refs: ['amb2018', 'nfhs5']},
    {id: 'muac', home: true, label: 'Child growth and MUAC', who: 'Children under 5', eligible: (c) => c.ageDays >= 0 && c.ageDays < 1826, interval: 30, tool: 'Weighing scale, length board, MUAC tape (₹10)', cost: 0, by: 'AWW / volunteer', priority: 1,
      why: 'Finds SAM / MAM early; the app already gives z-scores.', refs: ['who_mgrs2006', 'who_sam2013', 'poshan']},
    {id: 'tb', home: true, label: 'TB symptoms (cough 2 weeks, fever, weight loss, night sweats)', who: 'Everyone 15+; close contacts of TB, diabetics, malnourished, elderly, smokers first', eligible: (c) => c.age >= 15, interval: 182, tool: 'Questions; sputum / chest X-ray / NAAT at the facility if positive', cost: 0, by: 'ASHA / volunteer', priority: 1,
      why: 'Active case finding finds TB earlier and cuts spread; testing and treatment are free (NTEP).', refs: ['ntep']},
    {id: 'vision', label: 'Vision (Snellen chart, near and distance)', who: 'School children and adults 50+ (cataract, near vision)', eligible: (c) => (c.age >= 6 && c.age < 18) || c.age >= 50, interval: 365, tool: 'Snellen / E chart and a 6 m rope (about ₹100)', cost: 0, by: 'Volunteer / teacher / ANM', priority: 2,
      why: 'Refractive error and cataract are the main causes of avoidable blindness; free spectacles and surgery under NPCBVI.', refs: ['npcbvi']},
    {id: 'leprosy', home: true, label: 'Leprosy (skin patch with loss of feeling)', who: 'Everyone, during house visits', eligible: () => true, interval: 365, tool: 'Look at skin, test sensation with cotton wisp', cost: 0, by: 'ASHA / volunteer (LCDC)', priority: 3,
      why: 'India has the most new leprosy cases; early treatment prevents disability.', refs: ['nlep']},
    {id: 'mental', home: true, label: 'Depression (PHQ-2, then PHQ-9)', who: 'Adults 18+, all postnatal mothers', eligible: (c) => c.age >= 18, interval: 365, tool: 'Questions', cost: 0, by: 'Volunteer / ANM; MO confirms', priority: 2,
      why: 'Common and mostly untreated; Tele-MANAS gives free support.', refs: ['phq2_2003', 'telemanas']},
    {id: 'elderly', home: true, label: 'Elderly function (falls, vision, hearing, memory, mobility)', who: 'Adults 60+', eligible: (c) => c.age >= 60, interval: 365, tool: 'Questions; whisper test; timed walk', cost: 0, by: 'Volunteer / CHO', priority: 3,
      why: 'Falls and disability are preventable; NPHCE offers services.', refs: ['nphce2011']},
    {id: 'sickle', label: 'Sickle cell disease', who: 'Only in tribal / high-prevalence areas: everyone 0-40', eligible: (c, g) => !!(g && (g.sickleArea === 'Yes' || g.sickleArea === true)) && c.age <= 40, interval: 0, tool: 'Solubility test / point-of-care test (once in life)', cost: 50, by: 'ANM / lab', priority: 3,
      why: 'National Sickle Cell Anaemia Elimination Mission screens 0-40 years in tribal areas.', refs: ['nscaem2023']},
    {id: 'water', label: 'Drinking-water test (H2S strip / field test kit)', who: 'Every public water source in the grid, and houses with diarrhoea', eligible: () => false, interval: 30, tool: 'H2S vial / FTK (supplied under Jal Jeevan Mission)', cost: 30, by: 'Volunteer / trained women of the village', priority: 1,
      why: 'Finds faecal contamination before outbreaks.', refs: ['jjm_wq2021', 'who_dwq2022']}
  ];
  /**
   * Screening plan for a grid: for each test, how many people are eligible, how many were screened within the interval,
   * how many are positive / referred, and a suggestion (house-to-house or camp). people = active people; responses with formId 'screening'.
   */
  function screeningPlan(people, responses, grid, on) {
    on = on || core.today();
    const done = (responses || []).filter((r) => r.formId === 'screening');
    return SCREENINGS.filter((t) => t.id !== 'water').map((t) => {
      const elig = people.filter((p) => { const c = Object.assign(personCtx(p, on), extraCtx(p, responses)); c.pregnant = surv.isPregnant(p, on); return c.ageDays >= 0 && t.eligible(c, grid); });
      const last = (pid) => done.filter((r) => r.targetId === pid && r.values && r.values.test === t.id).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
      let screened = 0, positive = 0;
      const due = [];
      for (const p of elig) {
        const l = last(p.id);
        if (l && (!t.interval || core.daysBetween(l.date, on) < t.interval)) { screened++; if (l.values.result && l.values.result !== 'Normal') positive++; } else due.push(p);
      }
      const pct = elig.length ? Math.round((screened / elig.length) * 100) : null;
      const mode = t.home ? (due.length ? 'During house visits (' + due.length + ' due)' : 'Up to date') : due.length >= 15 ? 'Camp at the Anganwadi / school with the CHO (one day covers about 40-60 people)' : due.length ? 'During house visits' : 'Up to date';
      return Object.assign({}, t, {eligible: elig.length, screened, positive, coverage: pct, due: due.map((p) => p.id), mode, totalCost: due.length * t.cost});
    }).filter((x) => x.eligible);
  }
  /** Which screenings a person is due for now. */
  function screeningsDue(p, responses, grid, on) {
    on = on || core.today();
    const c = Object.assign(personCtx(p, on), extraCtx(p, responses)); c.pregnant = surv.isPregnant(p, on);
    if (c.ageDays < 0) return [];
    return SCREENINGS.filter((t) => t.id !== 'water' && t.eligible(c, grid)).map((t) => {
      const l = (responses || []).filter((r) => r.formId === 'screening' && r.targetId === p.id && r.values && r.values.test === t.id).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
      return {test: t, last: l || null, isDue: !l || (t.interval > 0 && core.daysBetween(l.date, on) >= t.interval)};
    });
  }
  /** Other modules add person facts (e.g. work exposures) used by screening eligibility: (person, responses) => {...}. */
  const CTX_HOOKS = [];
  const extraCtx = (p, responses) => Object.assign({}, ...CTX_HOOKS.map((h) => h(p, responses)));
  const SCREEN_RESULTS = ['Normal', 'Abnormal: referred', 'Abnormal: already on treatment', 'Refused'];

  /* ---------- grid environment rolled up from house records and house checklists ----------
     Fields the house visits can answer are filled automatically (marked "from houses"); the rest stay as the walk-through answers. */
  function envFromHouses(b) {
    const hs = (b.houses || []), n = hs.length;
    if (!n) return {n: 0, values: {}, stats: []};
    const pct = (f) => { const k = hs.filter((h) => h[f.key] != null && h[f.key] !== ''); return k.length ? Math.round((k.filter(f.test).length / k.length) * 100) : null; };
    const has = (h, a) => (h.animals || []).includes(a);
    const resp = b.responses || [];
    const envR = hs.map((h) => latest(resp, 'house_env', h.id)).filter(Boolean);
    const behR = hs.map((h) => latest(resp, 'house_behav', h.id)).filter(Boolean);
    const tick = (txt) => envR.filter((r) => ((r.values || {}).items || []).some((x) => x.startsWith(txt))).length;
    const values = {
      population: (b.people || []).length || undefined,
      ownedDogs: hs.reduce((s, h) => s + (+h.dogs || 0), 0) || undefined,
      pipedWater: pct({key: 'water', test: (h) => h.water === 'Piped into house'}),
      openDefecation: hs.some((h) => h.toilet === 'Open defecation') ? 'Yes' : hs.some((h) => h.toilet) ? 'No' : undefined,
      poultry: hs.some((h) => has(h, 'Poultry')) ? 'Yes' : undefined,
      rodents: tick('Rat') ? 'Yes' : undefined
    };
    for (const k of Object.keys(values)) if (values[k] == null) delete values[k];
    const avgWait = hs.filter((h) => +h.waterTime > 0).map((h) => +h.waterTime);
    const stats = [
      ['Houses recorded', n],
      ['Piped water into house', pct({key: 'water', test: (h) => h.water === 'Piped into house'}), '%'],
      ['Water more than 30 min away', pct({key: 'water', test: (h) => +h.waterTime > 30}), '%'],
      ['Mean time to fetch water (non-piped)', avgWait.length ? Math.round(avgWait.reduce((s, x) => s + x, 0) / avgWait.length) : null, ' min'],
      ['Open defecation', pct({key: 'toilet', test: (h) => h.toilet === 'Open defecation'}), '%'],
      ['Wastewater collects near house / open drain', pct({key: 'wastewater', test: (h) => /Collects|Open drain/.test(h.wastewater || '')}), '%'],
      ['Solid fuel / kerosene', pct({key: 'fuel', test: (h) => /Wood|Coal|Kerosene/.test(h.fuel || '')}), '%'],
      ['Garbage thrown or burnt', pct({key: 'garbage', test: (h) => /Thrown|Burnt/.test(h.garbage || '')}), '%'],
      ['Kutcha / temporary houses', pct({key: 'houseType', test: (h) => /Kutcha|Hut/.test(h.houseType || '')}), '%'],
      ['Metal / asbestos / plastic roof (heat)', pct({key: 'roof', test: (h) => /Asbestos|Plastic/.test(h.roof || '')}), '%'],
      ['Water not treated', pct({key: 'treat', test: (h) => h.treat === 'Not treated'}), '%'],
      ['No bed nets', pct({key: 'nets', test: (h) => h.nets === 'No'}), '%'],
      ['Houses with dogs', pct({key: 'animals', test: (h) => has(h, 'Dogs') || +h.dogs > 0}), '%'],
      ['Pet dogs (count)', values.ownedDogs || 0, ''],
      ['Houses with pigs', hs.filter((h) => has(h, 'Pigs')).length, ''],
      ['Houses with cattle', hs.filter((h) => has(h, 'Cattle')).length, ''],
      ['Houses with larvae (last check)', hs.filter((h) => +h.containersPositive > 0).length, ''],
      ['House environment checklists done', envR.length, ''],
      ['Stagnant water / containers (checklist)', tick('Stagnant'), ''],
      ['Cooking smoke indoors (checklist)', tick('Cooking smoke'), ''],
      ['Behaviour checklists done', behR.length, ''],
      ['No hand-washing after toilet (behaviour)', behR.filter((r) => r.values.hwToilet && r.values.hwToilet !== 'Always').length, '']
    ].filter((s) => s[1] != null);
    return {n, values, stats};
  }

  return {CTX_HOOKS, envFromHouses, SCREENINGS, SCREEN_RESULTS, screeningPlan, screeningsDue, ENV_ITEMS, BEHAV, MDDW, IYCF8, HDDS12, OILS, AUDIT1, AUDIT2, AUDIT3, PHQ, NOISE_LIMITS, PM25_AQI, PROTOCOL, FORMS, library, findForm, parseCustom, personCtx, suggest, cbacScore,
    heatIndexC, heatBand, classifyMeasure, measureInterval, houseRisk, gridScore, schoolPlan, scoreActions, latest};
});
