/* Bites, stings and wild-animal injuries other than dog bites (dog and rabies follow-up is in animals.js).
   - Snake bite: urgent alert with first aid and the nearest facility that lists anti-snake venom; follow-up form
     (time to a facility, danger signs, venom given, late reaction, wound, urine, disability).
   - Scorpion sting: urgent for children, unknown age and danger signs; short follow-up form.
   - Wild animal injury (wild pig, monkey, bear, elephant, cattle...): wound care; a bite or scratch from a mammal also
     opens the rabies follow-up form.
   - Bee / wasp stings: allergic-reaction warning.
   - House check for snake and scorpion risk; a place type for spots where snakes or wild animals are seen.
   First aid differs on purpose: dog and other mammal wounds are WASHED for 15 minutes; a snake bite is NOT washed, cut,
   sucked or tied (MoHFW Standard Treatment Guidelines 2017). Never merge the two texts.
   Drug doses are left to the doctor and are not stated here. No national first-aid guideline was found for scorpion
   stings: a clinician should check that wording before use. */
(function (root, factory) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const api = isNode ? factory(require('./core.js'), require('./assess.js'), require('./questions.js'), require('./stock.js'))
    : factory(root.CG.core, root.CG.assess, root.CG.questions, root.CG.stock);
  if (isNode) module.exports = api; else { root.CG = root.CG || {}; root.CG.bites = api; }
})(typeof window !== 'undefined' ? window : globalThis, function (core, assess, Q, stock) {
  'use strict';
  const YN = ['Yes', 'No'];
  const SNAKE = ['snakebite_stg2017', 'who_snake2016'], SCORPION = ['scorpion_kumar2015', 'scorpion_bawaskar2011'], WILD = ['moefcc_hwc2021', 'nrcp2019'];
  const fq = (key, label, type, options, why, refs, extra) => Object.assign({key, label, type, options, why, refs, vital: true}, extra || {});
  const ticked = (x) => (x || []).filter((i) => i && i !== 'none');
  const dayOf = (v, ctx) => (v.date ? core.daysBetween(v.date, String((ctx && ctx.when) || core.today()).slice(0, 10)) : null);

  /* ---------- first aid (the same words in alerts, forms and the family app) ---------- */
  const FIRST_AID = {
    snake: {
      do: ['Call 108 and go to hospital at once, even with no pain or mark (a krait bite may leave no mark)', 'Keep the person calm and still: they must not walk, run or drive', 'Keep the bitten limb still with a splint, like a broken bone; do not tie it tightly',
        'Take off rings, watch, shoes and tight clothing from that limb', 'If drowsy or vomiting, lay them on the left side; nothing to eat or drink on the way'],
      dont: ['Do not tie a tourniquet or tight cloth', 'Do not cut, suck, wash, rub, burn or ice the bite', 'Do not lose time with a healer or herbs', 'Do not try to catch or kill the snake']},
    scorpion: {
      do: ['Take a child to hospital at once; an adult to a health facility the same day', 'Call 108 for sweating, vomiting, cold hands and feet, fast breathing, breathlessness or drowsiness', 'Keep the person calm and still; stay at the facility until the doctor says it is safe, because danger signs can start hours later'],
      dont: ['Do not cut, suck or tie the limb', 'Do not wait at home to see if signs appear in a child']},
    insect: {
      do: ['Call 108 at once for trouble breathing, swelling of the face, lips or throat, fainting, or a rash all over the body with vomiting', 'If faint, lay the person flat with the legs raised', 'Move away from the nest; take out any sting quickly', 'Many stings, or a sting in the mouth or throat: go to hospital even if well'],
      dont: ['Do not make a faint or breathless person stand or walk']},
    wild: {
      do: ['Heavy bleeding: press firmly with a clean cloth and call 108', 'Bite or scratch by any mammal: wash with soap and running water for 15 minutes, then rabies vaccine the same day', 'Hit, gored or trampled: keep still and go to hospital, even if there is no wound outside'],
      dont: ['Do not put chilli, oil, turmeric or lime on the wound', 'Do not go back near the animal']}
  };
  const say = (k) => FIRST_AID[k].do.concat(FIRST_AID[k].dont);

  /* ---------- follow-up forms (person) ---------- */
  const SNAKE_SIGNS = ['Drooping eyelids', 'Double vision, slurred speech or cannot swallow', 'Trouble breathing', 'Weakness or cannot hold the neck up', 'Bleeding from gums, nose, wound, urine or vomit', 'Swelling spreading up the limb', 'Passing little or no urine', 'Drowsy, fainting or fits'];
  const SCORPION_SIGNS = ['Heavy sweating', 'Vomiting', 'Cold hands and feet', 'Fast heartbeat', 'Trouble breathing or frothy cough', 'Drowsy, restless or fits', 'Painful erection (boys and men)'];
  const REACHED = ['Yes, treated and sent home', 'Yes, admitted now', 'No, not yet'];
  const OUTCOME = ['Recovered', 'Still under treatment', 'Left with a disability', 'Died'];
  const WILD_ANIMALS = ['Wild pig / boar', 'Monkey / langur', 'Bear', 'Elephant', 'Leopard / other wild cat', 'Jackal / fox / wolf', 'Bull / buffalo / stray cattle', 'Bison / nilgai / deer', 'Porcupine', 'Crocodile', 'Other'];
  const NOT_MAMMAL = /Crocodile/;
  const INJURY = ['Bite', 'Scratch or lick on broken skin', 'Gored or deep wound', 'Trampled, hit or thrown', 'Fall or injury while escaping'];
  /** Did a wild mammal break the skin (rabies follow-up needed)? */
  const rabiesRisk = (v) => !!v && !NOT_MAMMAL.test(v.animal || '') && (v.injury || []).some((i) => /^(Bite|Scratch)/.test(i));
  const finish = (flags, acts, high, label, nextDue) => {
    const band = high ? 'high' : flags.length ? 'moderate' : 'low';
    return {score: flags.length, max: 6, pct: band === 'high' ? 100 : band === 'moderate' ? 50 : 0, band, label, items: flags, actions: acts, nextDue: nextDue || null};
  };

  const FORMS = {
    snakebite: {title: 'Snake bite follow-up', icon: '🐍', target: 'person', interval: 30, eligible: (c) => !!c.snakebit, refs: SNAKE.concat('napse2024'),
      why: 'Fill it only after the person is on the way to hospital. Tracks how long treatment took, anti-snake venom, late reactions and lasting disability.',
      questions: () => [
        fq('date', 'Date of the bite', 'date', null, 'Follow-up days are counted from this date.', SNAKE, {required: true}),
        fq('time', 'Time of the bite', 'select', ['Morning', 'Afternoon', 'Evening (dusk)', 'Night, awake', 'Night, asleep'], 'Bites during sleep on the floor point to kraits and to bed nets and cots; dusk bites point to torches and footwear.', ['who_snake2016']),
        fq('place', 'Where it happened', 'select', ['Inside the house', 'Around the house', 'Farm / field', 'Road or path', 'Forest', 'Water / fishing', 'Other'], 'Shows where to act: the house, paths or farm work.', ['who_snake2016']),
        fq('reached', 'Reached a hospital or PHC', 'select', REACHED, 'Everyone bitten needs observation, even with no signs; signs can be delayed.', ['snakebite_stg2017'], {required: true}),
        fq('hours', 'Hours from the bite to the first health facility', 'number', null, 'Delay is the main avoidable cause of death.', ['napse2024', 'snakebite_stg2017']),
        fq('before', 'Done before reaching care', 'multi', ['none', 'Tied tightly (tourniquet)', 'Cut or sucked', 'Went to a healer first', 'Herbs, chemicals or burning'], 'These delay treatment and cause harm; the answers show what to teach in this area.', ['snakebite_stg2017']),
        fq('signs', 'Danger signs now', 'multi', ['none'].concat(SNAKE_SIGNS), 'Signs of venom on nerves, blood or kidneys, which can appear late or come back.', ['snakebite_stg2017'], {required: true}),
        fq('asv', 'Anti-snake venom given', 'select', ['Yes', 'No, doctor said not needed', 'No, not available', 'Not known'], 'Venom is given when the doctor finds signs of envenoming, not for every bite.', ['snakebite_stg2017']),
        fq('vials', 'Vials given (from the discharge slip)', 'number', null, 'For the stock plan of the PHC. The dose is decided by the doctor.', ['napse2024'], {vital: false}),
        fq('observed', 'Hours kept under observation', 'number', null, 'National guideline: 24 hours with no signs, 48 hours if anti-snake venom was given.', ['snakebite_stg2017']),
        fq('late', 'Fever, joint pain or joint swelling since then', 'select', YN, 'Serum sickness can come 5-10 days after anti-snake venom.', ['snakebite_stg2017']),
        fq('wound', 'The bite wound', 'select', ['Healed', 'Healing', 'Blackened, open or infected'], 'Dead tissue and infection need a surgeon; early care prevents amputation.', ['snakebite_stg2017']),
        fq('disability', 'Lasting problem', 'multi', ['none', 'Stiff or weak limb', 'Amputation', 'Kidney problem or dialysis', 'Eyesight', 'Fear, poor sleep or low mood'], 'Disability is under-counted; physiotherapy helps recovery of the limb.', ['napse2024', 'snakebite_stg2017']),
        fq('outcome', 'Outcome', 'select', OUTCOME, 'Deaths outside hospital are mostly missed by routine records.', ['napse2024'])],
      score: (v, ctx) => {
        const flags = [], acts = [], day = dayOf(v, ctx), signs = ticked(v.signs), bad = ticked(v.before), dis = ticked(v.disability);
        if (v.outcome === 'Died') return finish(['Died'], [{text: 'Tell the medical officer the same day; record the death and do a verbal autopsy', refs: ['napse2024']}], true, 'Snake bite death');
        const away = v.reached === 'No, not yet';
        // a bite weeks ago with no signs is past the danger period; with signs it is always urgent
        const goNow = signs.length > 0 || (away && (day == null || day <= 3));
        if (away) flags.push('Has not reached a health facility');
        if (signs.length) flags.push('Danger signs: ' + signs.join(', '));
        if (goNow) acts.push({text: 'Hospital now: call 108. ' + FIRST_AID.snake.do[1], refs: ['snakebite_stg2017']});
        if (v.asv === 'No, not available') { flags.push('Anti-snake venom not available'); acts.push({text: 'Tell the medical officer today: the facility had no anti-snake venom', refs: ['napse2024', 'snakebite_stg2017']}); }
        const need = v.asv === 'Yes' ? 48 : 24;
        if (!away && v.reached !== REACHED[1] && v.observed != null && v.observed !== '' && +v.observed < need) {
          flags.push(`Observed ${+v.observed} hours (guideline ${need})`);
          if (day != null && day <= 2) acts.push({text: 'Go back to the facility to complete the observation: signs can come late', refs: ['snakebite_stg2017']});
        }
        if (v.late === 'Yes') { flags.push('Possible serum sickness'); acts.push({text: 'See the doctor today: fever or joint pain after anti-snake venom', refs: ['snakebite_stg2017']}); }
        const deadWound = /Blackened/.test(v.wound || '');
        if (deadWound) { flags.push('Wound not healing'); acts.push({text: 'Refer to a surgeon for the wound', refs: ['snakebite_stg2017']}); }
        if (dis.length) { flags.push('Lasting problem: ' + dis.join(', ')); acts.push({text: 'Refer: physiotherapy for the limb, kidney check, counselling or a disability certificate as needed', refs: ['snakebite_stg2017', 'napse2024']}); }
        if (bad.length) { flags.push('Harmful first aid: ' + bad.join(', ')); acts.push({text: 'Teach the family and neighbours: no tying, cutting or healers; call 108', refs: ['snakebite_stg2017']}); }
        const next = !v.date ? null : v.asv === 'Yes' && day != null && day < 7 ? core.addDays(v.date, 7) : day != null && day < 30 ? core.addDays(v.date, 30) : null;
        const label = goNow ? 'Hospital now' : `Anti-snake venom: ${(v.asv || 'not recorded').toLowerCase()}` + (v.hours ? ` · reached care in ${+v.hours} h` : '');
        return finish(flags, acts, goNow || v.late === 'Yes' || deadWound, label, next);
      }},

    scorpion_sting: {title: 'Scorpion sting follow-up', icon: '🦂', target: 'person', interval: 30, eligible: (c) => !!c.stung, refs: SCORPION,
      why: 'Children can go into heart and lung failure within hours. Tracks danger signs, time to treatment and outcome.',
      questions: () => [
        fq('date', 'Date of the sting', 'date', null, 'Signs come within hours, so the first day matters most.', SCORPION, {required: true}),
        fq('reached', 'Reached a hospital or PHC', 'select', REACHED, 'Every child stung needs observation at a health facility.', SCORPION, {required: true}),
        fq('hours', 'Hours from the sting to the health facility', 'number', null, 'Late treatment goes with heart and lung complications.', SCORPION),
        fq('signs', 'Danger signs now', 'multi', ['none'].concat(SCORPION_SIGNS), 'Sweating, vomiting and cold limbs show venom acting on the heart and circulation.', SCORPION, {required: true}),
        fq('treated', 'Treatment on the slip', 'multi', ['none', 'Prazosin', 'Scorpion antivenom', 'Pain relief only', 'Not known'], 'Prazosin and antivenom are given by a doctor with blood-pressure checks, never at home.', SCORPION),
        fq('outcome', 'Outcome', 'select', OUTCOME, 'Counts deaths and complications that hospitals may not report.', SCORPION)],
      score: (v, ctx) => {
        const flags = [], acts = [], day = dayOf(v, ctx), signs = ticked(v.signs), age = ctx && ctx.age != null && ctx.age >= 0 ? ctx.age : null;
        if (v.outcome === 'Died') return finish(['Died'], [{text: 'Tell the medical officer the same day; record the death and do a verbal autopsy', refs: SCORPION}], true, 'Scorpion sting death');
        const recent = day == null || day <= 1, away = v.reached === 'No, not yet', child = age == null || age < 15;
        if (away && recent) flags.push('Has not reached a health facility');
        if (signs.length) flags.push('Danger signs: ' + signs.join(', '));
        const goNow = signs.length > 0 || (away && recent && child);
        if (goNow) acts.push({text: 'Hospital now: call 108', refs: SCORPION});
        else if (away && recent) acts.push({text: 'Health facility today; call 108 if any danger sign starts', refs: SCORPION});
        if (v.outcome === 'Left with a disability') { flags.push('Lasting problem'); acts.push({text: 'Refer to the doctor for a heart check', refs: ['scorpion_kumar2015']}); }
        return finish(flags, acts, goNow, goNow ? 'Hospital now' : (v.outcome || 'No danger signs'));
      }},

    wild_injury: {title: 'Wild or large animal injury', icon: '🐗', target: 'person', interval: 30, eligible: (c) => !!c.wildhurt, refs: WILD,
      why: 'Records the animal and the injury. A bite or scratch by a mammal also opens the rabies follow-up on this page.',
      questions: () => [
        fq('date', 'Date of the injury', 'date', null, 'Rabies vaccine days are counted from the first dose, which should be the same day.', WILD, {required: true}),
        fq('animal', 'Animal', 'select', WILD_ANIMALS, 'Shows which animal causes harm here, for the forest department or local body.', WILD, {required: true}),
        fq('injury', 'What happened (tick all)', 'multi', INJURY, 'Bites and scratches carry rabies risk; goring and trampling cause hidden injuries.', WILD, {required: true}),
        fq('place', 'Where it happened', 'select', ['Inside the house', 'Around the house', 'Farm / field', 'Road or path', 'Forest', 'Other'], 'Shows where warning and barriers are needed.', ['moefcc_hwc2021']),
        fq('reached', 'Reached a hospital or PHC', 'select', REACHED, 'Deep wounds and blunt injuries need a doctor even when they look small.', WILD, {required: true}),
        fq('washed', 'Wound washed with soap and water for 15 minutes', 'select', ['Yes', 'Briefly', 'No', 'No wound'], 'Washing removes much of the rabies virus.', ['nrcp2019']),
        fq('tetanus', 'Tetanus injection given or up to date', 'select', ['Yes', 'No', 'Not known'], 'Animal wounds are often dirty and deep.', ['nrcp2019']),
        fq('forest', 'Forest department told', 'select', ['Yes', 'No', 'Not a wild animal'], 'Needed to prevent the next attack and for any compensation claim.', ['moefcc_hwc2021']),
        fq('outcome', 'Outcome', 'select', OUTCOME, 'Counts deaths and disability from animal attacks.', WILD)],
      score: (v) => {
        const flags = [], acts = [];
        if (v.outcome === 'Died') return finish(['Died'], [{text: 'Tell the medical officer and the forest department the same day; record the death', refs: ['moefcc_hwc2021']}], true, 'Animal attack death');
        const away = v.reached === 'No, not yet', bad = (v.injury || []).some((i) => /^(Gored|Trampled)/.test(i)), rab = rabiesRisk(v);
        if (away) { flags.push('Has not reached a health facility'); acts.push({text: bad ? 'Hospital now: call 108' : 'Health facility today for wound care', refs: WILD}); }
        if (rab) { flags.push('Rabies risk: open the animal bite follow-up'); acts.push({text: 'Rabies vaccine the same day; fill the animal bite (rabies) form on this page', refs: ['nrcp2019', 'who_rabies2018']}); }
        if (rab && v.washed === 'No') { flags.push('Wound not washed'); acts.push({text: 'Wash with soap and running water for 15 minutes now', refs: ['nrcp2019']}); }
        if (v.tetanus === 'No') { flags.push('Tetanus injection needed'); acts.push({text: 'Tetanus injection at the facility', refs: ['nrcp2019']}); }
        if (v.forest === 'No') { flags.push('Forest department not told'); acts.push({text: 'Tell the forest department; keep the medical papers for any compensation claim', refs: ['moefcc_hwc2021']}); }
        return finish(flags, acts, away && (bad || rab), `${v.animal || 'Animal'}: ${(v.injury || []).join(', ').toLowerCase() || 'injury'}`);
      }}
  };

  /* ---------- house check: snakes and scorpions ---------- */
  const HOUSE_RISKS = [
    ['Someone sleeps on the floor', 3, 'Sleep on a cot, with a bed net tucked in all round'],
    ['No bed net used, or not tucked in', 2, 'Use a bed net tucked in all round, every night'],
    ['Rats, or grain kept loose in the sleeping room', 2, 'Store grain in closed containers away from beds; control rats, which attract snakes'],
    ['Woodpile, bricks, dung cakes or rubble next to the house', 2, 'Move piles away from the house; use a stick, not bare hands, to lift them'],
    ['Holes or cracks in walls, floor or under the door', 2, 'Fill holes and cracks; close the gap under the door'],
    ['Tall grass or bushes, or branches touching the roof', 1, 'Clear grass around the house; cut branches that touch it'],
    ['No torch when going out at night', 2, 'Use a torch every time after dark, also to go to the toilet'],
    ['Barefoot in the field or outside after dark', 2, 'Wear closed shoes or boots in the field and after dark'],
    ['Shoes and clothes kept on the floor and not shaken out', 1, 'Shake out shoes, clothes and bedding before use (scorpions)'],
    ['Poultry or animals kept inside or against the house', 1, 'Keep poultry and animals in a separate shed: they and their feed attract snakes'],
    ['Family does not know: no tying, no cutting, call 108', 2, 'Teach what to do for a snake bite; put 108 and the nearest hospital on the wall']
  ];
  const RISK_MAX = HOUSE_RISKS.reduce((s, r) => s + r[1], 0);
  FORMS.bite_risk = {title: 'Snake and scorpion risk check', icon: '🐍', target: 'house', interval: 365, refs: ['who_snake2016', 'napse2024'],
    why: 'Most bites happen at home, on paths at night or in fields, and simple changes prevent them. Best done before the monsoon. The points are a planning aid, not a tested score.',
    questions: () => [fq('items', 'Risks seen (tick only what is wrong)', 'multi', ['none'].concat(HOUSE_RISKS.map((r) => r[0])), 'Each item is a known way that snakes or scorpions meet people.', ['who_snake2016', 'napse2024'], {required: true})],
    score: (v) => {
      const hit = HOUSE_RISKS.filter((r) => (v.items || []).includes(r[0]));
      const s = hit.reduce((a, r) => a + r[1], 0), pct = Math.round((s / RISK_MAX) * 100);
      return {score: s, max: RISK_MAX, pct, band: pct >= 40 ? 'high' : pct >= 15 ? 'moderate' : 'low', items: hit.map((r) => r[0]), actions: hit.map((r) => ({text: r[2], refs: ['who_snake2016']}))};
    }};
  Object.assign(assess.FORMS, FORMS);

  /* ---------- place type: where snakes and wild animals are seen ---------- */
  const SIGHTED = ['Snake', 'Scorpions', 'Wild pig / boar', 'Monkeys / langurs', 'Bear', 'Elephant', 'Leopard / other wild cat', 'Bee or wasp nest', 'Other wild animal'];
  const WILDLIFE = {label: 'Snake / wild animal spot', icon: '🐍', colour: '#4B6B2F', refs: ['who_snake2016', 'moefcc_hwc2021'], houseDistance: 0,
    why: 'Mapping where snakes, wild pigs and other animals are seen shows where to clear, light, fence or call the forest department before someone is hurt.',
    fields: [
      {key: 'animal', label: 'Which animal', type: 'select', options: SIGHTED, why: 'Each animal needs a different response.', refs: ['moefcc_hwc2021']},
      {key: 'seen', label: 'Times seen in the last month', type: 'number', why: 'Repeated sightings show a hotspot rather than a passing animal.', refs: ['moefcc_hwc2021']},
      {key: 'hurt', label: 'People hurt here in the last year', type: 'number', why: 'Places where someone was already hurt come first.', refs: ['napse2024', 'moefcc_hwc2021']}
    ],
    checks: ['Near a school or Anganwadi', 'On a path used at night', 'Woodpile, rubble or tall grass', 'Garbage or grain attracting rats or pigs', 'Crops damaged'],
    risky: (p) => { const f = p.fields || {}; return p.status !== 'closed' && (+f.hurt > 0 || +f.seen >= 3 || ticked(p.checks).length > 0); }};
  Q.PLACE_TYPES.wildlife = WILDLIFE;

  /* ---------- supplies ---------- */
  const MORE = [
    {id: 'asv', name: 'Anti-snake venom (polyvalent), vial', unit: 'vial', cat: 'Medicine', use: 'Snake bite with signs of envenoming; given only in a health facility'},
    {id: 'prazosin', name: 'Prazosin tablet', unit: 'tablet', cat: 'Medicine', use: 'Scorpion sting; given by a doctor only'},
    {id: 'adrenaline', name: 'Adrenaline injection 1 mg/ml', unit: 'ampoule', cat: 'Medicine', use: 'Severe allergic reaction; also kept ready when anti-snake venom is given'},
    {id: 'splint', name: 'Limb splint with bandage', unit: 'set', cat: 'Consumable', use: 'Snake bite and fractures: keep the limb still'}
  ];
  for (const m of MORE) if (!stock.ITEMS.some((x) => x.id === m.id)) stock.ITEMS.push(m);

  /* ---------- which forms a person needs ---------- */
  function flags(personId, events, responses) {
    const ev = (events || []).filter((e) => !e.deleted && e.personId === personId), rs = (responses || []).filter((r) => !r.deleted && r.targetId === personId);
    const has = (s) => ev.some((e) => e.syndrome === s), did = (f) => rs.some((r) => r.formId === f);
    return {bitten: has('dogbite') || did('animal_bite') || rs.some((r) => r.formId === 'wild_injury' && rabiesRisk(r.values)),
      snakebit: has('snakebite') || did('snakebite'), stung: has('scorpion') || did('scorpion_sting'), wildhurt: has('wildanimal') || did('wild_injury')};
  }

  /* ---------- grid summary and suggestions ---------- */
  const KIND = {snakebite: 'snake bite', scorpion: 'scorpion sting', wildanimal: 'wild animal injury', insect: 'bee or wasp sting'};
  const within = (date, on, days) => { const n = date ? core.daysBetween(date, on) : null; return n != null && n >= 0 && n <= days; };
  const latestBy = (rs, formId) => {
    const m = new Map();
    for (const r of rs || []) if (!r.deleted && r.formId === formId && (!m.has(r.targetId) || (m.get(r.targetId).at || m.get(r.targetId).date) < (r.at || r.date))) m.set(r.targetId, r);
    return [...m.values()];
  };
  function gridBites(b, on) {
    on = on || core.today();
    const ev = (b.events || []).filter((e) => KIND[e.syndrome] && within(e.onset || e.date, on, 365));
    const n = (s) => ev.filter((e) => e.syndrome === s).length;
    const snake = latestBy(b.responses, 'snakebite'), risk = latestBy(b.responses, 'bite_risk');
    const hours = snake.map((r) => r.values && r.values.hours).filter((h) => h != null && h !== '').map(Number).sort((x, y) => x - y);
    const mid = hours.length >> 1;
    return {snake: n('snakebite'), scorpion: n('scorpion'), wild: n('wildanimal'), insect: n('insect'), deaths: ev.filter((e) => e.outcome === 'Died').length,
      medianHours: hours.length ? (hours.length % 2 ? hours[mid] : (hours[mid - 1] + hours[mid]) / 2) : null,
      housesChecked: risk.length, housesHigh: risk.filter((r) => r.result && r.result.band === 'high').length,
      spots: (b.places || []).filter((p) => p.type === 'wildlife' && p.status !== 'closed').length};
  }

  /** Order for the alert list: emergencies, then urgent, high, routine; earlier due date first. */
  const RANK = {urgent: 1, high: 2, routine: 3};
  const byUrgency = (a, c) => (a.now ? 0 : RANK[a.level] || 4) - (c.now ? 0 : RANK[c.level] || 4) || String(a.due || '').localeCompare(String(c.due || ''));

  function suggest(b, on) {
    on = on || core.today();
    const out = [], ppl = b.people || [], hh = b.houses || [], rs = b.responses || [];
    const add = (s) => out.push(Object.assign({level: 'routine', targets: [], refs: [], actions: []}, s, {due: core.addDays(on, s.dueDays || 0)}));
    const houseOf = (e) => { const p = ppl.find((x) => x.id === e.personId); return hh.find((h) => h.id === (e.houseId || (p && p.houseId))); };
    const nearest = (service, e) => {
      const h = houseOf(e), from = h && core.hasPoint(h) ? h : b.grid && b.grid.centre;
      const f = from && core.nearestFacility(from, b.facilities, service);
      return f ? `${f.name} (${core.distanceText(f.d)}${f.phone ? ', ' + f.phone : ''})` : null;
    };
    const has = (formId, e) => rs.some((r) => !r.deleted && r.formId === formId && r.targetId === e.personId && r.date >= (e.onset || e.date));
    for (const e of (b.events || []).filter((x) => KIND[x.syndrome] && !x.deleted && x.outcome !== 'Died')) {
      const p = ppl.find((x) => x.id === e.personId), name = p ? p.name : 'A person', on0 = e.onset || e.date, done = e.outcome === 'Recovered';
      const age = p && p.dob ? core.ageDays(p.dob, on) / 365.25 : null, targets = [{type: 'event', id: e.id}];
      if (e.syndrome === 'snakebite') {
        const asv = nearest('Anti-snake venom', e);
        if (within(on0, on, 3) && !done && !has('snakebite', e)) add({key: 'snake_' + e.id, level: 'urgent', now: true, title: 'Snake bite: hospital now', why: `${name} was bitten on ${on0}. Go even with no signs: they can come hours later.`,
          actions: [asv ? 'Nearest facility listed with anti-snake venom: ' + asv + '. Call first to confirm stock' : 'No facility with anti-snake venom is listed: call 108, and add the service under Health facilities'].concat(say('snake')), targets, refs: SNAKE});
        else if (within(on0, on, 45) && !has('snakebite', e)) add({key: 'snakefu_' + e.id, level: 'high', title: 'Snake bite: follow-up visit', why: `${name}, bitten on ${on0}, has no follow-up recorded.`,
          actions: ['Ask about bleeding, drooping eyelids, little urine, fever or joint pain, and the wound: any of these, back to hospital today', 'Fill the snake bite follow-up on the person page', 'Do the snake risk check for this house and the neighbours'], targets, refs: SNAKE, dueDays: 1});
      }
      if (e.syndrome === 'scorpion' && within(on0, on, 2) && !done && !has('scorpion_sting', e)) {
        const child = age == null || age < 15;
        const f = nearest('Emergency 24x7', e);
        add({key: 'scorp_' + e.id, level: child ? 'urgent' : 'high', now: child, title: child ? 'Scorpion sting in a child or unknown age: hospital now' : 'Scorpion sting: health facility today', why: `${name} was stung on ${on0}. Danger signs can start within hours.`,
          actions: (f ? ['Nearest 24-hour emergency care: ' + f] : []).concat(say('scorpion'), 'Fill the scorpion sting follow-up on the person page'), targets, refs: SCORPION});
      }
      if (e.syndrome === 'wildanimal' && within(on0, on, 14) && !done && !has('wild_injury', e)) {
        const v = nearest('Anti-rabies vaccine', e);
        add({key: 'wild_' + e.id, level: 'urgent', title: 'Wild or large animal injury: wound care and rabies vaccine', why: `${name} was hurt on ${on0}.`,
          actions: say('wild').concat('Rabies vaccine at ' + (v || 'a facility that has it (none is listed yet)'), 'Fill the animal injury form; tell the forest department'), targets, refs: WILD.concat('who_rabies2018')});
      }
      if (e.syndrome === 'insect' && within(on0, on, 1) && !done) add({key: 'insect_' + e.id, level: 'high', title: 'Bee or wasp sting: watch for an allergic reaction', why: `${name} was stung on ${on0}.`, actions: say('insect'), targets, refs: ['wao2020']});
    }
    // results that still need action, and planned follow-up visits
    for (const formId of ['snakebite', 'scorpion_sting', 'wild_injury']) for (const r of latestBy(rs, formId)) {
      const x = r.result || {}, target = [{type: 'person', id: r.targetId}], f = FORMS[formId];
      if ((r.values || {}).outcome === 'Died') continue;
      if (x.band === 'high' && within(r.date, on, 30)) add({key: 'bt_' + r.id, level: 'urgent', now: x.label === 'Hospital now', title: `${f.title}: ${x.label}`, why: (x.items || []).join('; '),
        actions: (x.label === 'Hospital now' && formId === 'snakebite' && nearest('Anti-snake venom', {personId: r.targetId}) ? ['Nearest facility listed with anti-snake venom: ' + nearest('Anti-snake venom', {personId: r.targetId})] : []).concat((x.actions || []).map((a) => a.text)), targets: target, refs: f.refs});
      else if (x.nextDue && x.nextDue <= core.addDays(on, 2) && within(x.nextDue, core.addDays(on, 2), 32)) add({key: 'btnext_' + r.id, level: 'high', title: 'Snake bite: follow-up visit due ' + x.nextDue, why: x.label || '',
        actions: ['Ask about fever, joint pain, little urine, the wound and use of the limb', 'Repeat the snake bite follow-up form'], targets: target, refs: SNAKE});
    }
    const g = gridBites(b, on);
    if (g.snake + g.scorpion >= 2) add({key: 'bite_hotspot', level: 'high', title: `Snake and scorpion hotspot: ${g.snake} bite(s), ${g.scorpion} sting(s) in a year`, why: `${g.housesChecked} house(s) checked for risk, ${g.housesHigh} at high risk.`,
      actions: ['Do the snake and scorpion risk check in every house, starting near the cases', 'Community talk before the monsoon: cot and tucked bed net, torch, footwear, no tying or cutting, 108', 'Ask the PHC to confirm anti-snake venom stock and trained staff'], refs: ['napse2024', 'who_snake2016'], dueDays: 14});
    const spots = (b.places || []).filter((p) => p.type === 'wildlife' && WILDLIFE.risky(p));
    if (spots.length) add({key: 'wild_spots', level: spots.some((p) => +(p.fields || {}).hurt > 0) ? 'high' : 'routine', title: `Snakes or wild animals at ${spots.length} spot(s)`, why: 'Seen often, near children or paths, or someone was already hurt.',
      actions: ['Clear tall grass, rubble and garbage; ask for a street light on night paths', 'Call the forest department or a trained rescuer; never catch the animal', 'Warn nearby houses and the school'], targets: spots.map((p) => ({type: 'place', id: p.id})), refs: ['moefcc_hwc2021', 'who_snake2016'], dueDays: 7});
    return out;
  }

  return {FIRST_AID, FORMS, HOUSE_RISKS, SNAKE_SIGNS, SCORPION_SIGNS, WILD_ANIMALS, INJURY, WILDLIFE, rabiesRisk, flags, gridBites, byUrgency, suggest};
});
