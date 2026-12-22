/* Animal health (One Health): animals kept by households, free-roaming animals, and animal bites.
   - Household animals ("holdings", collection 'animals'): one record per house per species, with where the animals
     are kept (inside the house, attached, separate shed, shed away from the house, free-roaming), distance from the
     house, last vaccinations, sick and dead animals, raw milk, home slaughter and dung handling.
   - Free-roaming animals: a built-in place type 'roaming' (street dogs, cats, monkeys, pigs, cattle, rats, birds, bats)
     counted at the same spots each round, with deaths, aggressive or sick animals, ear-notched (sterilised) and
     vaccinated dogs, what feeds them, and bites.
   - Animal bite form (NRCP 2019): category, wound washing, vaccine route and doses, RIG, animal outcome; next dose due.
   - Signals the health team acts on and passes to the veterinary officer: unusual poultry or bird deaths (avian
     influenza), sudden livestock deaths (anthrax), monkey deaths (Kyasanur Forest Disease areas), abortions
     (brucellosis), suspected rabid animals, pigs close to houses (JE).
   Vaccine intervals for animals are planning reminders; follow the veterinary officer and the state schedule. */
(function (root, factory) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const api = isNode ? factory(require('./core.js'), require('./assess.js'), require('./questions.js'), require('./stock.js'))
    : factory(root.CG.core, root.CG.assess, root.CG.questions, root.CG.stock);
  if (isNode) module.exports = api; else { root.CG = root.CG || {}; root.CG.animals = api; }
})(typeof window !== 'undefined' ? window : globalThis, function (core, assess, Q, stock) {
  'use strict';
  const YN = ['Yes', 'No'];
  const LIVESTOCK_VAX = {
    fmd: {label: 'FMD (foot-and-mouth disease)', every: 182},
    hsbq: {label: 'HS / BQ (before the monsoon)', every: 365},
    lsd: {label: 'Lumpy skin disease', every: 365},
    brucella: {label: 'Brucellosis (female calves 4-8 months, once)', once: true},
    ppr: {label: 'PPR (goat plague)', every: 1095},
    et: {label: 'Enterotoxaemia', every: 365},
    csf: {label: 'Classical swine fever', every: 365},
    rd: {label: 'Ranikhet (Newcastle disease)', every: 182},
    arv: {label: 'Rabies', every: 365}
  };
  const SPECIES = {
    cattle: {label: 'Cattle (cows, bullocks)', icon: '🐄', milk: true, dung: true, vaccines: ['fmd', 'hsbq', 'lsd', 'brucella'], zoonoses: 'brucellosis, bovine TB (raw milk), anthrax, leptospirosis'},
    buffalo: {label: 'Buffaloes', icon: '🐃', milk: true, dung: true, vaccines: ['fmd', 'hsbq', 'brucella'], zoonoses: 'brucellosis, bovine TB (raw milk), anthrax, leptospirosis'},
    goat: {label: 'Goats', icon: '🐐', milk: true, slaughter: true, vaccines: ['ppr', 'et', 'fmd'], zoonoses: 'brucellosis, Q fever, anthrax'},
    sheep: {label: 'Sheep', icon: '🐑', slaughter: true, vaccines: ['ppr', 'et', 'fmd'], zoonoses: 'brucellosis, anthrax, hydatid disease'},
    pig: {label: 'Pigs', icon: '🐖', slaughter: true, vaccines: ['csf', 'fmd'], zoonoses: 'Japanese encephalitis (pigs amplify the virus), tapeworm / neurocysticercosis, swine influenza'},
    poultry: {label: 'Poultry (backyard chickens)', icon: '🐓', bird: true, slaughter: true, vaccines: ['rd'], zoonoses: 'avian influenza, Salmonella, Campylobacter'},
    duck: {label: 'Ducks', icon: '🦆', bird: true, slaughter: true, vaccines: [], zoonoses: 'avian influenza, Salmonella'},
    dog: {label: 'Pet dogs', icon: '🐕', pet: true, vaccines: ['arv'], zoonoses: 'rabies, hydatid disease, roundworm (toxocara)'},
    cat: {label: 'Pet cats', icon: '🐈', pet: true, vaccines: ['arv'], zoonoses: 'rabies, toxoplasmosis (pregnancy), cat-scratch disease'},
    other: {label: 'Other animals', icon: '🐾', vaccines: [], zoonoses: 'ask the veterinary officer'}
  };
  const KEPT = ['Inside the living house', 'Attached to the house (shared wall / verandah)', 'Separate shed in the compound', 'Shed away from the house', 'Free-roaming / grazing in the open'];
  const close = (h) => KEPT.indexOf(h.kept) <= 1 || (h.distanceM != null && h.distanceM !== '' && +h.distanceM < 50);
  const SIGNS = ['Sudden death (no illness seen)', 'Abortion / retained placenta', 'Blisters in mouth or feet, drooling', 'Skin nodules (lumps)', 'Diarrhoea', 'Breathing trouble / nasal discharge',
    'Twisted neck / cannot stand (birds)', 'Behaviour change, biting, paralysis', 'Bleeding from nose, mouth or anus', 'Not eating / weak'];
  const DUNG = ['Dung pit / compost', 'Biogas plant', 'Dung cakes for cooking fuel', 'Heaped near the house', 'Sold / taken away'];

  /** Questions for one holding (asked in the house page dialog). */
  function holdingFields(species, v) {
    const S = SPECIES[species] || SPECIES.other;
    v = v || {};
    const f = [
      {key: 'count', label: 'How many (adults and young)', type: 'number', value: v.count ?? ''},
      {key: 'kept', label: 'Where are they kept at night', type: 'select', options: KEPT, value: v.kept || ''},
      {key: 'distanceM', label: 'Distance from the house (metres; blank if attached)', type: 'number', value: v.distanceM ?? ''}];
    for (const id of S.vaccines) f.push({key: 'vax_' + id, label: 'Last vaccinated: ' + LIVESTOCK_VAX[id].label, type: 'date', value: (v.vaccines || {})[id] || ''});
    f.push({key: 'dewormed', label: 'Last dewormed', type: 'date', value: v.dewormed || ''},
      {key: 'sick', label: 'Sick now (number)', type: 'number', value: v.sick ?? '0'},
      {key: 'deaths', label: 'Died in the last 30 days (number)', type: 'number', value: v.deaths ?? '0'},
      {key: 'signs', label: 'Signs seen (if any sick or dead)', type: 'select', options: [['', 'None'], ...SIGNS.map((s) => [s, s])], value: (v.signs || [])[0] || ''});
    if (S.milk) f.push({key: 'rawMilk', label: 'Family drinks milk without boiling', type: 'select', options: YN, value: v.rawMilk || ''});
    if (S.slaughter) f.push({key: 'slaughter', label: 'Animals / birds slaughtered at home', type: 'select', options: YN, value: v.slaughter || ''});
    if (S.dung) f.push({key: 'dung', label: 'Dung goes to', type: 'select', options: DUNG, value: v.dung || ''});
    f.push({key: 'vet', label: 'Sick or dead animals reported to the veterinary officer', type: 'select', options: ['Not needed', 'Yes', 'No'], value: v.vet || 'Not needed'});
    return f;
  }
  /** Turn dialog answers into a holding record patch. */
  function fromDialog(species, r) {
    const S = SPECIES[species] || SPECIES.other;
    const out = {species, count: +r.count || 0, kept: r.kept, distanceM: r.distanceM === '' || r.distanceM == null ? null : +r.distanceM, vaccines: {},
      dewormed: r.dewormed || null, sick: +r.sick || 0, deaths: +r.deaths || 0, signs: r.signs ? [r.signs] : [], vet: r.vet || 'Not needed'};
    for (const id of S.vaccines) if (r['vax_' + id]) out.vaccines[id] = r['vax_' + id];
    for (const k of ['rawMilk', 'slaughter', 'dung']) if (r[k] != null) out[k] = r[k];
    return out;
  }

  /** What one holding means for people's health. Each flag: {level: urgent|high|routine, text, action, refs, notifyVet}. */
  function holdingFlags(h, on) {
    on = on || core.today();
    const S = SPECIES[h.species] || SPECIES.other, signs = h.signs || [], out = [];
    const add = (level, text, action, refs, notifyVet) => out.push({level, text, action, refs, notifyVet: !!notifyVet});
    const recent = h.updated ? core.daysBetween(h.updated, on) <= 30 : true;
    if (recent && h.deaths > 0 && signs.includes('Sudden death (no illness seen)') && ['cattle', 'buffalo', 'goat', 'sheep'].includes(h.species))
      add('urgent', `${h.deaths} sudden death(s) in ${S.label.toLowerCase()}: suspect anthrax`, 'Do not open, skin or eat the carcass; bury deep with lime; tell the veterinary officer today; watch handlers for skin sores', ['who_anthrax2008', 'onehealth2022'], true);
    if (recent && S.bird && (h.deaths >= 3 || signs.includes('Twisted neck / cannot stand (birds)')))
      add('urgent', `${h.deaths} bird death(s) in a month: possible avian influenza or Ranikhet`, 'Do not handle dead birds bare-handed; tell the veterinary officer for samples; ask about fever and cough in the family for 10 days', ['dahd_ai2021', 'onehealth2022'], true);
    if (recent && signs.includes('Behaviour change, biting, paralysis'))
      add('urgent', `${S.label}: behaviour change or biting: possible rabies`, 'Tie up or isolate the animal; anyone bitten, scratched or licked on broken skin needs anti-rabies vaccine today; tell the veterinary officer', ['nrcp2019', 'who_rabies2018'], true);
    if (recent && signs.includes('Abortion / retained placenta'))
      add('high', 'Abortion in animals: possible brucellosis', 'Handle the placenta and foetus with gloves and bury them; boil milk; tell the veterinary officer (blood test)', ['nadcp2019', 'onehealth2022'], true);
    if (recent && (signs.includes('Blisters in mouth or feet, drooling') || signs.includes('Skin nodules (lumps)')))
      add('high', signs.includes('Skin nodules (lumps)') ? 'Skin nodules: possible lumpy skin disease' : 'Blisters and drooling: possible foot-and-mouth disease', 'Separate sick animals; tell the veterinary officer; boil milk', ['nadcp2019'], true);
    if (h.vet === 'No' && (h.sick > 0 || h.deaths > 0)) add('high', 'Sick or dead animals not reported to the veterinary officer', 'Report to the veterinary officer / para-vet', ['onehealth2022'], true);
    if (h.species === 'pig' && close(h)) add('high', 'Pigs kept within 50 m of the house (JE amplifiers)', 'Keep pigs at least 50 m from houses (ideally further); mosquito control; JE vaccination of children in endemic districts', ['who_je2015', 'uip2017']);
    if (h.kept === KEPT[0]) add('high', 'Animals kept inside the living house', 'Move animals to a separate shed; keep floors dry; dispose of dung away from the house', ['onehealth2022', 'who_hhgl2018']);
    if (h.rawMilk === 'Yes') add('high', 'Milk drunk without boiling', 'Boil milk before drinking (brucellosis, TB)', ['nadcp2019', 'onehealth2022']);
    if (S.pet && !(h.vaccines && h.vaccines.arv && core.daysBetween(h.vaccines.arv, on) <= 365)) add('high', `${S.label}: no rabies vaccine in the last year`, 'Rabies vaccine for the dog / cat every year at the veterinary dispensary', ['napre2021', 'who_rabies2018']);
    if (h.dung === 'Heaped near the house') add('routine', 'Dung heaped near the house (flies)', 'Compost pit or biogas away from the house', ['onehealth2022']);
    if (h.dung === 'Dung cakes for cooking fuel') add('routine', 'Dung cakes used as cooking fuel (smoke)', 'LPG (PM Ujjwala); improved stove; cook outside', ['who_hap2014']);
    if (h.slaughter === 'Yes') add('routine', 'Slaughter at home', 'Clean surface and water; bury or dispose of waste (feeds stray dogs and flies); cook meat well', ['fssai2011', 'onehealth2022']);
    for (const id of S.vaccines.filter((x) => x !== 'arv')) {
      const vx = LIVESTOCK_VAX[id], last = (h.vaccines || {})[id];
      if (vx.once ? false : !last || core.daysBetween(last, on) > vx.every) add('routine', `${vx.label} vaccine due for ${S.label.toLowerCase()}`, 'Free vaccination at the veterinary dispensary / NADCP campaign', ['nadcp2019']);
    }
    return out;
  }

  /* ---------- free-roaming animals: built-in place type ---------- */
  const ROAM_SPECIES = ['Street dogs', 'Cats', 'Monkeys', 'Pigs (free-roaming)', 'Cattle (stray)', 'Rats / bandicoots', 'Crows / birds', 'Bats', 'Other'];
  const ROAMING = {label: 'Free-roaming animals (count spot)', icon: '🐕', colour: '#8C5A2B', refs: ['napre2021', 'abc2023', 'onehealth2022'], houseDistance: 0,
    why: 'Counting street dogs, monkeys, rats and birds at the same spots every round shows where bites, rabies, leptospirosis and bird-flu signals come from, and tracks dog sterilisation and vaccination.',
    fields: [
      {key: 'species', label: 'Which animal', type: 'select', options: ROAM_SPECIES, why: 'Each animal brings different diseases: dogs rabies, rats leptospirosis and plague, birds avian influenza, monkeys rabies and KFD.', refs: ['onehealth2022']},
      {key: 'count', label: 'How many seen (count, same time of day each round)', type: 'number', why: 'A repeated count at fixed spots gives the trend; early morning is best for dogs.', refs: ['napre2021']},
      {key: 'dead', label: 'Dead animals found', type: 'number', why: 'Unusual deaths are an early warning: crows and poultry (avian influenza), monkeys (KFD), rats (plague, rare).', refs: ['dahd_ai2021', 'idsp']},
      {key: 'behaviour', label: 'Seen today (tick all)', type: 'multi', options: ['Normal', 'Aggressive / chasing / biting', 'Sick, weak or limping', 'Mange / skin disease', 'Pups / young'],
        why: 'Aggression and paralysis in dogs may be rabies; pups mean the population is growing (no sterilisation).', refs: ['nrcp2019', 'abc2023']},
      {key: 'notched', label: 'Dogs with an ear notch (sterilised)', type: 'number', why: 'ABC Rules 2023: sterilised dogs are ear-notched; about 70% of dogs sterilised and vaccinated controls the population and rabies.', refs: ['abc2023', 'napre2021']},
      {key: 'vaccinated', label: 'Dogs with a collar / paint mark (vaccinated)', type: 'number', why: '70% dog vaccination coverage interrupts rabies transmission.', refs: ['who_rabies2018', 'napre2021']},
      {key: 'food', label: 'What feeds them here', type: 'multi', options: ['Garbage', 'Meat / fish shop waste', 'Hotel waste', 'People feed them'], why: 'Garbage and meat waste keep dogs, rats and crows around houses.', refs: ['sbm2020', 'abc2023']},
      {key: 'bites', label: 'People bitten here in the last month', type: 'number', why: 'Bite hotspots need targeted dog vaccination and sterilisation, and IEC.', refs: ['nrcp2019']}
    ],
    checks: ['Garbage / meat waste feeding animals', 'Near a school or Anganwadi', 'Dead animal not removed'],
    risky: (p) => { const f = p.fields || {}; return p.status !== 'closed' && (+f.dead > 0 || +f.bites > 0 || (f.behaviour || []).some((b) => /Aggressive|Sick/.test(b)) || (p.checks || []).some((c) => c !== 'none')); }};
  Q.PLACE_TYPES.roaming = ROAMING;

  /* ---------- animal bite form (person) ---------- */
  const fq = (key, label, type, options, why, refs, extra) => Object.assign({key, label, type, options, why, refs, vital: true}, extra || {});
  const CAT = ['I: touch, feeding, lick on intact skin', 'II: nibbling of bare skin, minor scratch without bleeding', 'III: bite or scratch through the skin, lick on broken skin or mouth / eyes, any bat contact'];
  const ROUTES = {'Intradermal (4 visits: days 0, 3, 7, 28)': [0, 3, 7, 28], 'Intramuscular (5 doses: days 0, 3, 7, 14, 28)': [0, 3, 7, 14, 28]};
  const NO_PEP = /Rat|Squirrel/;
  const FORMS = {
    animal_bite: {title: 'Animal bite follow-up (rabies)', icon: '🐕', target: 'person', interval: 30, eligible: (c) => !!c.bitten, refs: ['nrcp2019', 'who_rabies2018'],
      why: 'Every animal bite is a rabies emergency until shown otherwise. Tracks wound washing, the right category, the vaccine course, RIG for category III and the animal\'s outcome.',
      questions: () => [
        fq('date', 'Date of the bite / exposure', 'date', null, 'Vaccine days are counted from this date (day 0).', ['nrcp2019'], {required: true}),
        fq('animal', 'Animal', 'select', ['Dog', 'Cat', 'Monkey', 'Mongoose / jackal / fox', 'Wild pig / bear / other wild mammal', 'Cattle / goat / pig', 'Bat', 'Rat / mouse / squirrel', 'Other'], 'Dogs cause most human rabies in India; any mammal can carry it.', ['nrcp2019'], {required: true}),
        fq('owner', 'Whose animal', 'select', ['Pet of this house', 'Neighbour\'s pet', 'Stray / street', 'Wild'], 'Pets can be observed for 10 days; strays usually cannot.', ['nrcp2019']),
        fq('category', 'Category of exposure', 'select', CAT, 'Category II needs vaccine; category III needs vaccine and rabies immunoglobulin (RIG).', ['nrcp2019', 'who_rabies2018'], {required: true}),
        fq('washed', 'Wound washed with soap and running water for 15 minutes', 'select', ['Yes', 'Briefly', 'No'], 'Thorough washing at once removes much of the virus; do not stitch or apply chilli / oil.', ['nrcp2019']),
        fq('prior', 'Completed rabies vaccine before (PrEP or PEP)', 'select', YN, 'Previously vaccinated people need only 2 booster doses (days 0 and 3) and no RIG.', ['nrcp2019']),
        fq('route', 'Vaccine schedule', 'select', Object.keys(ROUTES), 'The intradermal schedule uses less vaccine and is preferred in public facilities.', ['nrcp2019']),
        fq('doses', 'Doses received so far', 'number', null, 'Missed doses are the commonest failure of PEP.', ['nrcp2019']),
        fq('rig', 'Rabies immunoglobulin (RIG)', 'select', ['Given', 'Not given', 'Not needed'], 'Category III: RIG infiltrated into and around the wound as soon as possible.', ['nrcp2019', 'who_rabies2018']),
        fq('animalOutcome', 'The animal after 10 days', 'select', ['Alive and well', 'Died / killed', 'Not known / ran away', 'Still under observation'], 'A dog or cat that dies or changes behaviour within 10 days probably had rabies.', ['nrcp2019'])],
      score: (v) => {
        const flags = [], acts = [], dates = [];
        const cat = (v.category || '').slice(0, 3).trim();
        if (NO_PEP.test(v.animal || '')) {
          return {score: 0, max: 4, pct: 0, band: 'low', label: 'Rodent bite: wound care, no rabies vaccine usually needed', items: ['Rodent bite'], actions: [{text: 'Wash the wound; tetanus; antibiotics if infected. Rodent bites do not usually need rabies PEP (NRCP).', refs: ['nrcp2019']}]};
        }
        const sched = v.prior === 'Yes' ? [0, 3] : (ROUTES[v.route] || ROUTES[Object.keys(ROUTES)[0]]);
        const got = +v.doses || 0;
        const needVax = cat !== 'I:';
        if (v.washed === 'No') flags.push('Wound not washed');
        if (needVax && got < sched.length) {
          const next = v.date ? core.addDays(v.date, sched[got]) : null;
          flags.push(`Vaccine ${got}/${sched.length} doses` + (next ? `, next due ${next}` : ''));
          if (next) dates.push(next);
          acts.push({text: `Next anti-rabies vaccine dose ${next ? 'on ' + next : 'now'}; remind the family the day before`, refs: ['nrcp2019']});
        }
        const needRig = cat === 'III' && v.prior !== 'Yes';
        if (needRig && v.rig !== 'Given') { flags.push('Category III without RIG'); acts.push({text: 'Rabies immunoglobulin into and around the wound at the nearest centre with RIG (same day if possible)', refs: ['nrcp2019', 'who_rabies2018']}); }
        if (v.animalOutcome === 'Died / killed') { flags.push('Biting animal died: likely rabid'); acts.push({text: 'Complete the full course; tell the veterinary officer; search for others bitten by the same animal', refs: ['nrcp2019', 'napre2021']}); }
        const band = (needRig && v.rig !== 'Given') || v.animalOutcome === 'Died / killed' || (needVax && got === 0) ? 'high' : flags.length ? 'moderate' : 'low';
        return {score: flags.length, max: 4, pct: band === 'high' ? 100 : band === 'moderate' ? 50 : 0, band, label: `Category ${cat.replace(':', '')} · vaccine ${needVax ? got + '/' + sched.length : 'not needed'}`, items: flags, actions: acts, nextDue: dates[0] || null};
      }}
  };
  Object.assign(assess.FORMS, FORMS);

  /* ---------- supplies ---------- */
  const MORE = [
    {id: 'arv', name: 'Anti-rabies vaccine (cell culture), vial', unit: 'vial', cat: 'Medicine', use: 'Animal bite category II / III (1 vial serves several intradermal doses)'},
    {id: 'rig', name: 'Rabies immunoglobulin (ERIG / HRIG / mAb), vial', unit: 'vial', cat: 'Medicine', use: 'Category III bites'},
    {id: 'gloves_heavy', name: 'Heavy rubber gloves', unit: 'pair', cat: 'PPE', use: 'Handling dead animals / birds'}
  ];
  for (const m of MORE) if (!stock.ITEMS.some((x) => x.id === m.id)) stock.ITEMS.push(m);

  /* ---------- grid summary and suggestions ---------- */
  const latestRoaming = (places) => (places || []).filter((p) => p.type === 'roaming' && p.status !== 'closed').map((p) => (p.fields ? p : Object.assign({}, p, {fields: {}})));
  function gridAnimals(b, on) {
    on = on || core.today();
    const hold = (b.animals || []).filter((h) => !h.deleted);
    const bySpecies = {};
    for (const h of hold) { const s = bySpecies[h.species] || (bySpecies[h.species] = {species: h.species, animals: 0, households: 0, close: 0, sick: 0, deaths: 0}); s.animals += +h.count || 0; s.households++; if (close(h)) s.close++; s.sick += +h.sick || 0; s.deaths += +h.deaths || 0; }
    const pets = hold.filter((h) => h.species === 'dog' || h.species === 'cat');
    const petN = pets.reduce((s, h) => s + (+h.count || 0), 0);
    const petVax = pets.filter((h) => h.vaccines && h.vaccines.arv && core.daysBetween(h.vaccines.arv, on) <= 365).reduce((s, h) => s + (+h.count || 0), 0);
    const spots = latestRoaming(b.places);
    const dogs = spots.filter((p) => (p.fields || {}).species === 'Street dogs');
    const streetDogs = dogs.reduce((s, p) => s + (+p.fields.count || 0), 0);
    const notched = dogs.reduce((s, p) => s + (+p.fields.notched || 0), 0), dogVax = dogs.reduce((s, p) => s + (+p.fields.vaccinated || 0), 0);
    const bites = (b.events || []).filter((e) => e.syndrome === 'dogbite' && core.daysBetween(e.onset, on) <= 90);
    const biteForms = (b.responses || []).filter((r) => r.formId === 'animal_bite');
    const flags = [];
    for (const h of hold) for (const f of holdingFlags(h, on)) flags.push(Object.assign({holding: h}, f));
    const pct = (a, n) => (n ? Math.round((a / n) * 100) : null);
    return {households: new Set(hold.map((h) => h.houseId)).size, bySpecies: Object.values(bySpecies), petN, petVaxPct: pct(petVax, petN), streetDogs, spots: spots.length,
      sterilisedPct: pct(notched, streetDogs), dogVaxPct: pct(dogVax, streetDogs), bites90: bites.length, bitesFollowed: biteForms.length,
      biteHigh: biteForms.filter((r) => r.result && r.result.band === 'high').length, flags,
      urgent: flags.filter((f) => f.level === 'urgent').length};
  }

  function suggest(b, on) {
    on = on || core.today();
    const out = [];
    const add = (s) => out.push(Object.assign({level: 'routine', targets: [], refs: [], actions: [], dueDays: 30}, s, {due: core.addDays(on, s.dueDays || 30)}));
    const g = gridAnimals(b, on);
    for (const f of g.flags.filter((x) => x.level === 'urgent')) {
      add({key: 'an_' + f.holding.id + '_' + f.text.slice(0, 20), level: 'urgent', title: `${(SPECIES[f.holding.species] || {}).icon || ''} ${f.text}`, why: 'Reported at a household. Tell the veterinary officer (One Health): animal and human teams act together.',
        actions: [f.action], refs: f.refs, targets: [{type: 'house', id: f.holding.houseId}], dueDays: 0});
    }
    const birdHouses = (b.animals || []).filter((h) => SPECIES[h.species] && SPECIES[h.species].bird && h.deaths >= 2 && (!h.updated || core.daysBetween(h.updated, on) <= 30));
    const deadBirds = latestRoaming(b.places).filter((p) => p.fields.species === 'Crows / birds' && +p.fields.dead > 0);
    if (birdHouses.length >= 2 || deadBirds.reduce((s, p) => s + +p.fields.dead, 0) >= 3)
      add({key: 'an_ai_' + on.slice(0, 7), level: 'urgent', title: 'Bird deaths in several places: avian influenza alert', why: `${birdHouses.length} household(s) with poultry deaths and ${deadBirds.length} spot(s) with dead crows / birds in 30 days.`,
        actions: ['Tell the veterinary officer and the district surveillance unit today (samples, 1 km and 10 km zones)', 'Do not touch dead birds bare-handed; bury with lime', 'Fever and cough survey in the area for 10 days; refer cases'], refs: ['dahd_ai2021', 'idsp'], dueDays: 0});
    const monkeys = latestRoaming(b.places).filter((p) => p.fields.species === 'Monkeys' && +p.fields.dead > 0);
    if (monkeys.length) add({key: 'an_kfd_' + monkeys[0].id, level: 'high', title: 'Monkey deaths reported', why: 'In the Western Ghats (Karnataka, Kerala, Goa, Maharashtra, Tamil Nadu) monkey deaths come before Kyasanur Forest Disease in people.',
      actions: ['Report to the district surveillance unit and forest / veterinary department', 'Do not touch the carcass', 'In KFD areas: tick repellent and the KFD vaccine where offered'], refs: ['idsp', 'onehealth2022'], targets: monkeys.map((p) => ({type: 'place', id: p.id})), dueDays: 2});
    const biting = latestRoaming(b.places).filter((p) => (p.fields.behaviour || []).includes('Aggressive / chasing / biting') || +p.fields.bites > 0);
    if (biting.length) add({key: 'an_bite_spots', level: 'high', title: `Biting animals at ${biting.length} spot(s)`, why: 'Bite hotspots: rabies risk to children especially.',
      actions: ['Ask the municipality / veterinary department for dog vaccination and sterilisation at these spots', 'Bite first aid and "go for vaccine the same day" messages in nearby houses and schools'], refs: ['napre2021', 'abc2023', 'nrcp2019'], targets: biting.map((p) => ({type: 'place', id: p.id})), dueDays: 7});
    if (g.streetDogs >= 10 && (g.sterilisedPct == null || g.sterilisedPct < 70))
      add({key: 'an_abc', replaces: 'dog_programme', title: `Street dogs: ${g.streetDogs} counted, ${g.sterilisedPct ?? 0}% sterilised, ${g.dogVaxPct ?? 0}% vaccinated`, why: 'About 70% of dogs need to be sterilised and vaccinated to control the population and stop rabies.',
        actions: ['Share the counts and spots with the local body for an Animal Birth Control and vaccination drive', 'Reduce garbage and meat waste that feeds dogs'], refs: ['abc2023', 'napre2021'], dueDays: 30});
    const rats = latestRoaming(b.places).filter((p) => p.fields.species === 'Rats / bandicoots' && +p.fields.count >= 5);
    if (rats.length) add({key: 'an_rats', title: `Many rats at ${rats.length} spot(s)`, why: 'Rats spread leptospirosis (especially after floods) and contaminate food.',
      actions: ['Garbage clearance; rodent-proof food storage', 'After flooding: fever with muscle pain or jaundice → test for leptospirosis'], refs: ['who_lepto2003'], targets: rats.map((p) => ({type: 'place', id: p.id})), dueDays: 14});
    for (const r of (b.responses || []).filter((x) => x.formId === 'animal_bite' && x.result && x.result.nextDue && x.result.nextDue <= core.addDays(on, 2)))
      add({key: 'an_pep_' + r.id, level: 'high', title: 'Anti-rabies vaccine dose due ' + r.result.nextDue, why: r.result.label, actions: ['Remind the person; check they reach the vaccine centre'], refs: ['nrcp2019'], targets: [{type: 'person', id: r.targetId}], dueDays: 0});
    return out;
  }

  return {SPECIES, LIVESTOCK_VAX, KEPT, SIGNS, DUNG, ROAM_SPECIES, ROAMING, ROUTES, FORMS, holdingFields, fromDialog, holdingFlags, close, gridAnimals, suggest};
});
