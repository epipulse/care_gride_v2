/* Workplaces and occupational health.
   - Workplace OSH checklist (Code on Occupational Safety, Health and Working Conditions, 2020): welfare and safety provisions
     by worker-count thresholds, exposures, controls, and the nearest facility for workers' medical care.
   - Worker exposure form: job, years, VGDF (vapours, gases, dusts, fumes) and other exposures, protection, symptoms.
     Used for routine, pre-placement (pre-recruitment) and periodic examinations.
   - Exposure-based tests: what to check before placement and how often after, and which facility can do it.
   Registers its forms into assess.FORMS and its screenings into assess.SCREENINGS, so the rest of the app picks them up.
   Legal thresholds marked LAW in comments must be checked against the Code / state rules in force before relying on them. */
(function (root, factory) {
  const isNode = typeof module !== 'undefined' && module.exports;
  const api = isNode ? factory(require('./core.js'), require('./assess.js')) : factory(root.CG.core, root.CG.assess);
  if (isNode) module.exports = api; else { root.CG = root.CG || {}; root.CG.work = api; }
})(typeof window !== 'undefined' ? window : globalThis, function (core, assess) {
  'use strict';
  const YN = ['Yes', 'No'];
  const fq = (key, label, type, options, why, refs, extra) => Object.assign({key, label, type, options, why, refs, vital: true}, extra || {});

  /* ---------- exposures ---------- */
  // VGDF = vapours, gases, dusts, fumes (the grouping used in occupational COPD studies), plus physical and other hazards.
  const EXPOSURES = [
    {id: 'silica', label: 'Silica dust (stone crushing, quarry, sandblasting, glass, ceramics, construction cutting)', group: 'D', lung: 'fibrotic', tests: ['cxr', 'spiro'], refs: ['ilo_cxr2022', 'osh2020']},
    {id: 'coal', label: 'Coal dust (mines, coal yards, thermal plants)', group: 'D', lung: 'fibrotic', tests: ['cxr', 'spiro'], refs: ['ilo_cxr2022', 'osh_rules2026']},
    {id: 'asbestos', label: 'Asbestos (sheets, brake linings, demolition)', group: 'D', lung: 'fibrotic', tests: ['cxr', 'spiro'], refs: ['ilo_cxr2022']},
    {id: 'cotton', label: 'Cotton / jute / textile dust (ginning, spinning)', group: 'D', lung: 'airway', tests: ['spiro'], refs: ['blanc2019']},
    {id: 'organic', label: 'Grain, flour, wood, rice-husk or other organic dust', group: 'D', lung: 'airway', tests: ['spiro'], refs: ['blanc2019']},
    {id: 'brick', label: 'Brick kiln dust and smoke', group: 'D', lung: 'fibrotic', tests: ['cxr', 'spiro'], refs: ['ilo_cxr2022', 'blanc2019']},
    {id: 'welding', label: 'Welding / metal fumes', group: 'F', lung: 'airway', tests: ['spiro'], refs: ['blanc2019']},
    {id: 'lead', label: 'Lead (battery recycling, smelting, paint, solder)', group: 'F', tests: ['bloodlead'], refs: ['who_lead2021']},
    {id: 'solvents', label: 'Solvent / paint / fuel vapours (benzene, toluene, thinner)', group: 'V', tests: ['cbc', 'lft'], refs: ['blanc2019']},
    {id: 'pesticide', label: 'Pesticide spraying or mixing', group: 'V', tests: ['cholinesterase'], refs: ['insecticides1971', 'who_pesticide2014']},
    {id: 'gases', label: 'Irritant gases (ammonia, chlorine, sulphur dioxide) or smoke', group: 'G', lung: 'airway', tests: ['spiro'], refs: ['blanc2019']},
    {id: 'diesel', label: 'Diesel exhaust / traffic fumes (drivers, mechanics, traffic police)', group: 'F', lung: 'airway', tests: ['spiro'], refs: ['blanc2019']},
    {id: 'biomass', label: 'Cooking or burning smoke at work (hotels, kilns, crop burning)', group: 'F', lung: 'airway', tests: ['spiro'], refs: ['who_hap2014', 'blanc2019']},
    {id: 'noise', label: 'Loud noise (must shout to talk at 1 metre)', group: 'P', tests: ['audio'], refs: ['who_hearing2021', 'cpcb_noise2000']},
    {id: 'heat', label: 'Heat (outdoor work in summer, furnaces, kilns, kitchens)', group: 'P', tests: ['bp', 'renal'], refs: ['ndma2019', 'ilo_heat2019']},
    {id: 'ergo', label: 'Heavy lifting, bending or repeated movements', group: 'P', tests: ['msk'], refs: ['ilo_osh2001']},
    {id: 'bio', label: 'Biological (patients, sewage, animals, carcasses, needles)', group: 'B', tests: ['hepb'], refs: ['who_lepto2003', 'ilo_osh2001']},
    {id: 'skin', label: 'Cement, chemicals or wet work on skin', group: 'C', tests: ['skin'], refs: ['ilo_osh2001']}
  ];
  const IH_CONTROLS = ['Eliminated / process changed', 'Substituted with a safer material', 'Local exhaust ventilation', 'Wet methods / water spray', 'Enclosure / isolation', 'Machine guards', 'Job rotation / shorter exposure', 'Training given', 'Signs and labels', 'Masks / respirators', 'Ear plugs / muffs', 'Gloves / goggles / boots'];
  const IH_PROBLEMS = ['Unguarded moving parts', 'Loose or open electrical wiring', 'Blocked exits / no fire extinguisher', 'Chemicals without labels or safety data sheets', 'Chemicals stored with food or near heat', 'Slippery or cluttered floor', 'Work at height without protection', 'No place to wash with soap', 'Workers eat at the work spot', 'Heavy loads carried by hand', 'Poor housekeeping (dust settled everywhere)', 'No emergency plan / first aid'];
  const VGDF = EXPOSURES.filter((e) => 'VGDF'.includes(e.group)).map((e) => e.id);
  /** Tests and their usual repeat interval for exposed workers (planning values; certifying surgeon / programme decides). */
  const TESTS = {
    spiro: {label: 'Spirometry (lung function: FEV1, FVC, FEV1/FVC)', every: 365, service: 'Spirometry (PFT)', why: 'Finds airflow limitation (COPD, occupational asthma) before disability; baseline before placement.'},
    cxr: {label: 'Chest X-ray read by the ILO classification', every: 365 * 3, service: 'X-ray', why: 'Finds silicosis, coal workers\' pneumoconiosis and asbestosis; TB is common with silicosis.'},
    audio: {label: 'Audiometry (hearing test)', every: 365, service: 'Audiometry', why: 'Noise-induced hearing loss is permanent but preventable; a notch at 4 kHz is the early sign.'},
    bloodlead: {label: 'Blood lead level', every: 182, service: 'Lab', why: 'Lead harms nerves, kidneys, blood and the unborn child.'},
    cholinesterase: {label: 'Cholinesterase (blood) for organophosphate / carbamate exposure', every: 182, service: 'Lab', why: 'A fall from the worker\'s own baseline shows over-exposure.'},
    cbc: {label: 'Complete blood count', every: 365, service: 'Lab', why: 'Benzene damages the bone marrow.'},
    lft: {label: 'Liver function tests', every: 365, service: 'Lab', why: 'Solvents can injure the liver.'},
    renal: {label: 'Kidney function (creatinine), BP and hydration check', every: 365, service: 'Lab', why: 'Repeated heat stress and dehydration damage the kidneys.'},
    bp: {label: 'Blood pressure', every: 365, service: '', why: 'Heat and noise raise cardiovascular strain.'},
    msk: {label: 'Back, neck and joint examination', every: 365, service: '', why: 'Early musculoskeletal problems can be fixed by changing the work.'},
    hepb: {label: 'Hepatitis B vaccination status (and tetanus)', every: 0, service: 'Immunisation', why: 'Needle-stick and sewage exposure.'},
    skin: {label: 'Skin examination', every: 365, service: '', why: 'Contact dermatitis from cement (chromium) and chemicals.'}
  };
  /** Baseline examination for everyone at pre-placement, whatever the job. */
  // Based on Form VIII (annual exam) of the OSH (Central) Rules 2026; mines use Form IX (adds audiometry, spirometry, ECG at entry).
  const BASELINE = ['History and general examination', 'BMI and waist', 'Vision and colour vision', 'Blood pressure', 'Complete blood count', 'Blood sugar', 'SpO2', 'Kidney and liver tests', 'Chest X-ray (PA)', 'ECG', 'TB symptom screen', 'Tetanus status'];
  /** OSH Code Third Schedule: notifiable diseases (s.12). A doctor who sees one must report to the Chief Inspector-cum-Facilitator. */
  const NOTIFIABLE = ['Silicosis', 'Asbestosis', 'Byssinosis', 'Coal miners\' pneumoconiosis', 'Noise-induced hearing loss', 'Lead poisoning', 'Manganese poisoning', 'Mercury poisoning', 'Benzene poisoning', 'Carbon monoxide poisoning', 'Toxic jaundice', 'Toxic anaemia', 'Contact dermatitis', 'Occupational cancer', 'Chrome ulceration', 'Anthrax'];

  /* ---------- workplace checklist ---------- */
  const SECTORS = ['Factory / workshop', 'Construction site', 'Stone quarry / crusher', 'Brick kiln', 'Mine', 'Agriculture / plantation', 'Rice / flour / oil mill', 'Hotel / eatery', 'Shop / market', 'Transport / garage / fuel station', 'Health care / lab', 'Sanitation / waste', 'Textile / handloom / ginning', 'Other'];
  // From the OSH Code 2020 text (sections in brackets) and the OSH (Central) Rules 2026. Factories, shops and most workplaces
  // follow STATE OSH rules, which may add to these: check your state's rules.
  const PROVISIONS = [
    {id: 'water', text: 'Safe drinking water (s.23)', min: 1, w: 2},
    {id: 'toilets', text: 'Separate latrines / washrooms for men, women and transgender workers (s.23)', min: 1, w: 2},
    {id: 'firstaid', text: 'First-aid boxes (s.24)', min: 1, w: 2},
    {id: 'ventilation', text: 'Ventilation, lighting and dust / fume control at the workplace (s.23)', min: 1, w: 2},
    {id: 'appointment', text: 'Appointment letters given to workers (s.6(1)(f))', min: 1, w: 1},
    {id: 'healthcheck', text: 'Free annual health examination by the employer (s.6(1)(c); prescribed classes)', min: 1, w: 3},
    {id: 'ppe', text: 'Protective equipment provided free (s.6(1)(g): no charge for safety measures)', min: 1, w: 3},
    {id: 'lev', text: 'Dust / fume control (ventilation, exhaust, wet methods, enclosures)', min: 1, w: 3, onlyIf: 'vgdf'},
    {id: 'shade', text: 'Shade, rest breaks and water / ORS in hot weather', min: 1, w: 2, onlyIf: 'heat'},
    {id: 'esi', text: 'Workers covered by ESI (or another health scheme)', min: 10, w: 2},
    {id: 'creche', text: 'Creche (more than 50 workers, s.24(3))', min: 51, w: 1},
    {id: 'restroom', text: 'Rest / lunch room (more than 50 workers, s.24(2))', min: 51, w: 1},
    {id: 'canteen', text: 'Canteen (100 or more workers incl. contract, s.24(1))', min: 100, w: 1},
    {id: 'welfareOfficer', text: 'Welfare officer (250 or more, s.24(2))', min: 250, w: 1},
    {id: 'safetyOfficer', text: 'Safety officer (500 or more; 250 or more if hazardous process, s.22(2))', min: 500, w: 2, hazardMin: 250},
    {id: 'safetyCommittee', text: 'Safety committee (500 or more, Central Rules r.14)', min: 500, w: 2},
    {id: 'ambulance', text: 'Ambulance room (more than 500 workers, s.24(2))', min: 501, w: 2}
  ];
  /** Provisions that apply to a workplace of this size / hazard. */
  function applicable(workers, hazardous, exposures) {
    const ex = exposures || [];
    return PROVISIONS.filter((p) => {
      if (p.onlyIf === 'vgdf' && !ex.some((e) => VGDF.includes(e))) return false;
      if (p.onlyIf === 'heat' && !ex.includes('heat')) return false;
      return (workers || 0) >= (hazardous && p.hazardMin ? p.hazardMin : p.min);
    });
  }
  const exLabel = (id) => (EXPOSURES.find((e) => e.id === id) || {label: id}).label;
  const exId = (label) => (EXPOSURES.find((e) => e.label === label) || {}).id;

  const FORMS = {
    workplace_osh: {title: 'Workplace safety and health (OSH Code)', icon: '🏭', target: 'place', placeTypes: ['workplace'], interval: 365, refs: ['osh2020', 'ilo_osh2001'],
      why: 'Checks the welfare and safety provisions the OSH Code expects for this size of workplace, the exposures (vapours, gases, dusts, fumes, noise, heat) and their controls, and links workers to the nearest facility.',
      questions: () => [
        fq('sector', 'Type of work', 'select', SECTORS, 'The sector tells which exposures and which law apply.', ['osh2020'], {required: true}),
        fq('workers', 'Workers (total)', 'number', null, 'Many OSH Code duties start at a number of workers.', ['osh2020'], {required: true}),
        fq('women', 'Of them, women', 'number', null, 'Women workers need separate toilets, creche and maternity protection.', ['osh2020']),
        fq('contract', 'Contract / migrant workers', 'number', null, 'Contract and inter-state migrant workers are often left out of health checks and ESI.', ['osh2020']),
        fq('children', 'Children under 14 seen working', 'select', YN, 'Child labour is prohibited; report to the labour department / Childline 1098.', ['cl1986']),
        fq('hazardous', 'Hazardous process (chemicals, dust, furnaces, explosives, mining)', 'select', YN, 'Hazardous processes bring extra duties: medical exams, safety committee, safety officer.', ['osh2020']),
        fq('exposures', 'Exposures seen (tick all)', 'multi', ['none'].concat(EXPOSURES.map((e) => e.label)), 'VGDF (vapours, gases, dusts, fumes) cause COPD, asthma and pneumoconiosis; noise, heat and lifting cause other disease.', ['blanc2019', 'ilo_osh2001'], {required: true}),
        fq('have', 'Provisions present (tick what you saw)', 'multi', ['none'].concat(PROVISIONS.map((p) => p.text)), 'Only the provisions that apply to this size of workplace are counted in the score.', ['osh2020']),
        fq('ppeUsed', 'Are workers actually wearing the protective equipment?', 'select', ['Most', 'Some', 'None', 'Not provided'], 'Equipment in a cupboard protects no one.', ['ilo_osh2001']),
        fq('injuries', 'Injuries needing treatment in the last year (number)', 'number', null, 'Injury records show where to act first.', ['osh2020']),
        fq('contact', 'Contact person and phone (owner / supervisor)', 'text', null, 'For follow-up and arranging a screening camp.', ['osh2020'])],
      score: (v) => {
        const ex = (v.exposures || []).filter((x) => x !== 'none').map(exId).filter(Boolean);
        const app = applicable(+v.workers || 0, v.hazardous === 'Yes', ex);
        const have = v.have || [];
        const missing = app.filter((p) => !have.includes(p.text));
        const maxW = app.reduce((s, p) => s + p.w, 0) || 1;
        const gap = Math.round((missing.reduce((s, p) => s + p.w, 0) / maxW) * 100);
        const vgdf = ex.filter((e) => VGDF.includes(e));
        const flags = missing.map((p) => 'Missing: ' + p.text);
        if (v.children === 'Yes') flags.unshift('Children working');
        if (vgdf.length && ['None', 'Not provided'].includes(v.ppeUsed)) flags.push('VGDF exposure without protection');
        const acts = [];
        if (v.children === 'Yes') acts.push({text: 'Report child labour to the labour department / Childline 1098', refs: ['cl1986']});
        if (missing.length) acts.push({text: 'Share the gap list with the owner; follow up in 3 months; if unresolved, inform the Inspector-cum-Facilitator (labour department)', refs: ['osh2020']});
        if (vgdf.length) acts.push({text: 'Dust / fume control: wet cutting, exhaust ventilation, enclosure; N95 / P2 respirators with fit and training', refs: ['ilo_cxr2022', 'ilo_osh2001']});
        if (ex.length) acts.push({text: 'Workers\' screening: ' + [...new Set([].concat(...ex.map((e) => EXPOSURES.find((x) => x.id === e).tests)))].map((t) => TESTS[t].label).join('; '), refs: ['osh2020', 'ilo_cxr2022']});
        if (ex.includes('heat')) acts.push({text: 'Heat plan: shade, water and ORS, rest cycles, shift work to cooler hours', refs: ['ndma2019', 'ilo_heat2019']});
        const exposureLevel = vgdf.some((e) => EXPOSURES.find((x) => x.id === e).lung === 'fibrotic') ? 'high' : vgdf.length || ex.includes('noise') || ex.includes('lead') ? 'moderate' : 'low';
        const band = v.children === 'Yes' || gap >= 50 || (exposureLevel === 'high' && v.ppeUsed !== 'Most') ? 'high' : gap >= 25 || exposureLevel !== 'low' ? 'moderate' : 'low';
        return {score: gap, max: 100, pct: gap, band, label: `OSH gaps ${gap}% · exposure ${exposureLevel}`, items: flags, actions: acts, exposures: ex, exposureLevel, applicable: app.map((p) => p.id), missing: missing.map((p) => p.id)};
      }},
    work_exposure: {title: 'Work and exposure history (VGDF)', icon: '👷', target: 'person', interval: 365, refs: ['blanc2019', 'osh2020'],
      why: 'Job, years of exposure to vapours, gases, dusts and fumes, noise and heat, protection, and symptoms. Decides which tests the worker needs, before placement and periodically.',
      eligible: (c) => c.age >= 14,
      questions: () => [
        fq('purpose', 'Why is this being filled', 'select', ['Routine (house visit)', 'Pre-placement (before starting a job)', 'Periodic (exposed worker)', 'After illness / injury'], 'Pre-placement exams give a baseline so later damage can be measured and the person placed safely.', ['osh2020']),
        fq('job', 'Main job (current or the one being joined)', 'text', null, 'The job title tells the likely exposure.', ['blanc2019'], {required: true, hint: 'e.g. stone crusher operator, mason, welder, sprayer'}),
        fq('sector', 'Type of work', 'select', SECTORS, 'Sector-specific risks and laws.', ['osh2020']),
        fq('workplaceName', 'Workplace (name, or pick a mapped one)', 'text', null, 'Links the worker to a workplace on the map for camps and follow-up.', ['osh2020']),
        fq('years', 'Years in this kind of work', 'number', null, 'Pneumoconiosis usually needs years of exposure; years × intensity = cumulative dose.', ['ilo_cxr2022']),
        fq('hours', 'Hours of exposure per day', 'number', null, 'Exposure time.', ['blanc2019']),
        fq('exposures', 'Exposures at work (tick all, or None)', 'multi', ['none'].concat(EXPOSURES.map((e) => e.label)), 'VGDF exposure raises COPD risk by about a third in population studies; noise, heat and lead have their own tests.', ['blanc2019'], {required: true}),
        fq('ppe', 'Protection used', 'multi', ['none', 'Dust mask (cloth / surgical)', 'Respirator (N95 / P2)', 'Ear plugs / muffs', 'Gloves', 'Goggles', 'Boots / helmet'], 'Cloth masks do not stop fine dust; respirators need fitting.', ['ilo_osh2001']),
        fq('cough', 'Cough on most days for 3 months or more in a year', 'select', YN, 'Chronic bronchitis symptom (also TB screen if 2 weeks or more).', ['blanc2019', 'ntep']),
        fq('breath', 'Breathless when hurrying on level ground or walking up a slight slope', 'select', YN, 'mMRC grade 1 or more: needs spirometry.', ['blanc2019']),
        fq('wheeze', 'Wheeze or chest tightness that is better on days off', 'select', YN, 'Suggests occupational asthma: refer early, before it becomes permanent.', ['blanc2019']),
        fq('hearing', 'Difficulty hearing conversation or ringing in the ears', 'select', YN, 'Noise-induced hearing loss.', ['who_hearing2021']),
        fq('skinProb', 'Skin rash or cracks on hands / arms', 'select', YN, 'Contact dermatitis.', ['ilo_osh2001']),
        fq('injury', 'Injury at work in the last year', 'select', YN, 'Injury prevention and compensation.', ['osh2020']),
        fq('lastExam', 'Last work medical check', 'select', ['Never', 'Within 1 year', '1-3 years ago', 'More than 3 years ago'], 'OSH Code s.6(1)(c): free annual health examination for prescribed classes (Central Rules: construction and dock workers aged 40+; mines: before employment and yearly).', ['osh2020']),
        fq('esi', 'Covered by ESI', 'select', ['Yes', 'No', "Don't know"], 'ESI gives free care and compensation for occupational disease.', ['esi1948'])],
      score: (v, c) => {
        const ex = (v.exposures || []).filter((x) => x !== 'none').map(exId).filter(Boolean);
        const vgdf = ex.filter((e) => VGDF.includes(e));
        const fibro = vgdf.filter((e) => EXPOSURES.find((x) => x.id === e).lung === 'fibrotic');
        const sym = ['cough', 'breath', 'wheeze'].filter((k) => v[k] === 'Yes');
        const protectedOk = (v.ppe || []).includes('Respirator (N95 / P2)');
        const tests = [...new Set([].concat(...ex.map((e) => EXPOSURES.find((x) => x.id === e).tests), sym.length ? ['spiro'] : [], v.hearing === 'Yes' ? ['audio'] : []))];
        const pre = /Pre-placement/.test(v.purpose || '');
        const flags = [];
        if (vgdf.length) flags.push('VGDF exposure: ' + vgdf.map((e) => exLabel(e).split(' (')[0]).join(', ') + (v.years ? ', ' + v.years + ' years' : ''));
        if (sym.length) flags.push('Respiratory symptoms: ' + sym.map((k) => ({cough: 'chronic cough', breath: 'breathlessness', wheeze: 'wheeze better off work'}[k])).join(', '));
        if (v.wheeze === 'Yes') flags.push('Possible occupational asthma');
        if (fibro.length && (+v.years || 0) >= 3) flags.push('Pneumoconiosis risk (fibrogenic dust, 3+ years)');
        if (vgdf.length && !protectedOk) flags.push('No respirator');
        if (v.hearing === 'Yes' && ex.includes('noise')) flags.push('Possible noise-induced hearing loss');
        if (['Never', 'More than 3 years ago'].includes(v.lastExam) && ex.length) flags.push('No recent work medical check');
        const acts = [];
        if (pre) acts.push({text: 'Pre-placement exam: ' + BASELINE.join('; ') + (tests.length ? '; plus baseline ' + tests.map((t) => TESTS[t].label).join('; ') : ''), refs: ['osh2020']});
        else if (tests.length) acts.push({text: 'Tests: ' + tests.map((t) => TESTS[t].label + (TESTS[t].every ? ' (every ' + (TESTS[t].every >= 365 ? Math.round(TESTS[t].every / 365) + ' y' : Math.round(TESTS[t].every / 30.4) + ' m') + ')' : '')).join('; '), refs: ['osh2020', 'ilo_cxr2022']});
        if (v.wheeze === 'Yes' || (fibro.length && sym.length)) acts.push({text: 'Refer to the MO / chest physician within 2 weeks. If an occupational disease is confirmed (OSH Code Third Schedule, e.g. silicosis, byssinosis, noise-induced hearing loss), the doctor must report it to the Chief Inspector-cum-Facilitator (s.12); compensation under the Code on Social Security / ESI', refs: ['osh2020', 'css2020', 'esi1948']});
        if (sym.some((k) => k === 'cough') || fibro.includes('silica')) acts.push({text: 'TB screening (silica exposure raises TB risk several times)', refs: ['ntep', 'ilo_cxr2022']});
        if (ex.includes('pesticide')) acts.push({text: 'Spray workers: cholinesterase before the season and after heavy spraying (Insecticides Rules r.37); gloves, mask, washing after spraying, no eating or smoking while spraying', refs: ['insecticides1971', 'who_pesticide2014']});
        if (vgdf.length && !protectedOk) acts.push({text: 'Respirator (N95 / P2) and less dust: wet methods, ventilation; quit smoking (smoking and dust multiply lung damage)', refs: ['ilo_osh2001', 'blanc2019']});
        if (v.esi !== 'Yes' && ex.length) acts.push({text: 'Check eligibility for ESI or other worker schemes (e-Shram registration for unorganised workers)', refs: ['esi1948']});
        const band = v.wheeze === 'Yes' || (fibro.length && (sym.length || (+v.years || 0) >= 10)) ? 'high' : vgdf.length || ex.length >= 2 || sym.length ? 'moderate' : 'low';
        return {score: flags.length, max: 7, pct: Math.min(100, flags.length * 15), band, label: (pre ? 'Pre-placement · ' : '') + (ex.length ? ex.length + ' exposure(s)' : 'No work exposure') + (tests.length ? ' · tests: ' + tests.map((t) => t).join(', ') : ''), items: flags, actions: acts, exposures: ex, tests, purpose: v.purpose || ''};
      }}
  };
  FORMS.ind_hygiene = {title: 'Industrial hygiene walk-through', icon: '🦺', target: 'place', placeTypes: ['workplace'], interval: 365, refs: ['ilo_osh2001', 'osh2020'],
    why: 'Recognise, evaluate and control hazards task by task, using the hierarchy of controls (eliminate, substitute, engineer, organise, protect). Walk the whole process with the supervisor.',
    questions: () => [
      fq('process', 'Main process / tasks seen', 'text', null, 'Hazards are recognised task by task.', ['ilo_osh2001'], {required: true, hint: 'e.g. crushing, screening, loading; welding; mixing pesticide'}),
      fq('dustVisible', 'Visible dust or fume cloud in the air', 'select', ['None', 'Some', 'Heavy'], 'Visible dust means the respirable fraction is very high.', ['blanc2019']),
      fq('noiseDb', 'Noise reading at the worker\'s ear, dB(A)', 'number', null, '85 dB(A) over 8 hours is the usual action level for hearing protection.', ['who_hearing2021']),
      fq('pm', 'PM2.5 / dust reading, µg/m³ (if a meter is available)', 'number', null, 'Shows the size of the dust problem; not a legal exposure limit.', ['who_aq2021']),
      fq('temp', 'Temperature, °C, at the work spot', 'number', null, 'With humidity, gives heat stress.', ['ilo_heat2019', 'noaa_hi']),
      fq('rh', 'Humidity, %', 'number', null, 'Heat index.', ['noaa_hi']),
      fq('lux', 'Light, lux (phone meter app is fine for screening)', 'number', null, 'Poor light causes injuries and eye strain.', ['osh2020']),
      fq('controls', 'Controls in place (tick all)', 'multi', ['none'].concat(IH_CONTROLS), 'Higher controls (elimination, substitution, engineering) protect better than masks.', ['ilo_osh2001']),
      fq('problems', 'Problems seen (tick only what is wrong)', 'multi', ['none'].concat(IH_PROBLEMS), 'Each is a common cause of injury or illness.', ['ilo_osh2001', 'osh2020'], {required: true}),
      fq('note', 'Priority fix agreed with the owner', 'text', null, 'One or two agreed fixes are more likely to happen than a long list.', ['ilo_osh2001'])],
    score: (v) => {
      const probs = (v.problems || []).filter((x) => x !== 'none');
      const ctrl = (v.controls || []).filter((x) => x !== 'none');
      const level = ctrl.some((c) => /Eliminat|Substitut/.test(c)) ? 3 : ctrl.some((c) => /exhaust|Wet|Enclos|guard/i.test(c)) ? 2 : ctrl.some((c) => /rotation|Training|Signs/i.test(c)) ? 1 : ctrl.length ? 0.5 : 0;
      const flags = probs.slice();
      if (v.dustVisible === 'Heavy') flags.unshift('Heavy visible dust / fume');
      if (+v.noiseDb >= 85) flags.unshift('Noise ' + v.noiseDb + ' dB(A): hearing protection and audiometry needed');
      const hi = v.temp !== '' && v.temp != null && v.rh !== '' && v.rh != null ? assess.heatIndexC(+v.temp, +v.rh) : null;
      if (hi != null && hi >= 32.2) flags.unshift('Heat index ' + hi + ' °C (' + assess.heatBand(hi) + ')');
      if (+v.lux && +v.lux < 150) flags.push('Poor light (' + v.lux + ' lux)');
      const acts = [];
      if (level < 2 && (v.dustVisible !== 'None' || +v.noiseDb >= 85)) acts.push({text: 'Move up the hierarchy: wet methods / water spray, local exhaust, enclosure, quieter machines, isolation booths; then masks / ear plugs as the last line', refs: ['ilo_osh2001']});
      if (probs.some((p) => /guard|wiring|exit|extinguisher/i.test(p))) acts.push({text: 'Fix machine guards, wiring, exits and fire extinguishers before the next visit', refs: ['osh2020']});
      if (probs.some((p) => /label|safety data|store/i.test(p))) acts.push({text: 'Label every chemical, keep safety data sheets, store away from food and heat', refs: ['who_pesticide2014', 'osh2020']});
      if (probs.some((p) => /wash|eat/i.test(p))) acts.push({text: 'Washing place with soap and a separate eating area; no eating at the work spot', refs: ['ilo_osh2001']});
      if (hi != null && hi >= 32.2) acts.push({text: 'Heat: shade, cool water and ORS, rest breaks, heavy work in cooler hours', refs: ['ilo_heat2019', 'ndma2019']});
      const pct = Math.min(100, Math.round((flags.length / 8) * 100));
      return {score: flags.length, max: IH_PROBLEMS.length + 3, pct, band: pct >= 50 || v.dustVisible === 'Heavy' ? 'high' : flags.length ? 'moderate' : 'low', label: flags.length + ' problems · control level ' + ['none', 'PPE only', 'administrative', 'engineering', 'elimination / substitution'][Math.ceil(level)], items: flags, actions: acts};
    }};
  FORMS.work_fitness = {title: 'Work fitness examination (medical officer)', icon: '🩺', target: 'person', interval: 365, refs: ['osh2020', 'osh_rules2026'],
    why: 'The medical officer\'s exam before placement, periodically, on return after illness, or at exit. Records the tests, the fitness decision and any notifiable disease. The employer is told the fitness decision only, never the diagnosis.',
    eligible: (c) => c.age >= 14,
    questions: () => [
      fq('examType', 'Type of exam', 'select', ['Pre-placement', 'Periodic', 'Return to work', 'Exit'], 'Pre-placement gives the baseline; exit documents the state at leaving (for later compensation claims).', ['osh2020'], {required: true}),
      fq('examiner', 'Examining doctor (name, registration no.)', 'text', null, 'Exams under the Code are done by a qualified medical practitioner / medical officer.', ['osh2020'], {required: true}),
      fq('spiroResult', 'Spirometry', 'select', ['Not done', 'Normal', 'Obstructive (FEV1/FVC below normal)', 'Restrictive pattern', 'Mixed'], 'Compare with the worker\'s own baseline: a fall in FEV1 over the years matters even if still "normal".', ['blanc2019']),
      fq('audioResult', 'Audiometry', 'select', ['Not done', 'Normal', 'Notch at 4 kHz (early noise damage)', 'Hearing loss'], 'A 4 kHz notch is the early sign of noise-induced hearing loss.', ['who_hearing2021']),
      fq('cxrResult', 'Chest X-ray (ILO classification)', 'select', ['Not done', 'Normal (category 0)', 'Small opacities 1/0 or more', 'Large opacities', 'Other / TB suspected'], 'ILO category 1/0 or more in a dust-exposed worker suggests pneumoconiosis.', ['ilo_cxr2022']),
      fq('bloodLead', 'Blood lead, µg/dL (if tested)', 'number', null, 'For lead-exposed workers; follow the lab / guideline action levels.', ['who_lead2021']),
      fq('fitness', 'Fitness decision', 'select', ['Fit', 'Fit with restrictions', 'Temporarily unfit', 'Unfit for this job'], 'Fitness is for this job and exposure; restrictions (e.g. no work in dust / noise) protect the worker without losing the job.', ['osh2020'], {required: true}),
      fq('restrictions', 'Restrictions (shared with the employer)', 'text', null, 'Only what the employer needs to know, e.g. "no exposure to silica dust".', ['osh2020'], {when: (v) => /restrict|Temporarily/.test(v.fitness || '')}),
      fq('notifiable', 'Notifiable occupational disease (OSH Code Third Schedule)', 'select', ['None'].concat(NOTIFIABLE, ['Other notifiable disease']), 'The doctor must report a notifiable disease to the Chief Inspector-cum-Facilitator (s.12).', ['osh2020'], {required: true}),
      fq('reported', 'Reported to the Chief Inspector-cum-Facilitator', 'select', ['Yes', 'No'], 'Section 12(2): without delay; a penalty applies for not reporting.', ['osh2020'], {when: (v) => v.notifiable && v.notifiable !== 'None'}),
      fq('nextDue', 'Next exam due', 'date', null, 'Usually yearly; sooner if a dust disease is suspected.', ['osh_rules2026'])],
    score: (v) => {
      const flags = [], acts = [];
      if (v.notifiable && v.notifiable !== 'None') { flags.push('Notifiable: ' + v.notifiable + (v.reported === 'Yes' ? ' (reported)' : ' (not yet reported)')); if (v.reported !== 'Yes') acts.push({text: 'Report to the Chief Inspector-cum-Facilitator without delay (OSH Code s.12); inform the worker of compensation rights (ESI / Code on Social Security)', refs: ['osh2020', 'css2020']}); }
      for (const [k, ok] of [['spiroResult', /Not done|Normal/], ['audioResult', /Not done|Normal/], ['cxrResult', /Not done|Normal/]]) if (v[k] && !ok.test(v[k])) flags.push(v[k]);
      if (v.fitness !== 'Fit') acts.push({text: 'Tell the employer the fitness decision' + (v.restrictions ? ' and restrictions (' + v.restrictions + ')' : '') + ' only; keep findings confidential', refs: ['osh2020']});
      if (/Small opacities|Large|TB/.test(v.cxrResult || '')) acts.push({text: 'TB test (sputum NAAT) and chest physician review', refs: ['ntep', 'ilo_cxr2022']});
      const band = /Unfit|Temporarily/.test(v.fitness || '') || (v.notifiable && v.notifiable !== 'None') ? 'high' : flags.length || /restrict/.test(v.fitness || '') ? 'moderate' : 'low';
      return {score: flags.length, max: 4, pct: band === 'high' ? 100 : band === 'moderate' ? 50 : 0, band, label: (v.examType || '') + ' · ' + (v.fitness || ''), items: flags, actions: acts};
    }};
  Object.assign(assess.FORMS, FORMS);

  /* ---------- screening entries driven by work exposure ---------- */
  const exposedTo = (c, ids) => (c.exposures || []).some((e) => ids.includes(e));
  assess.SCREENINGS.push(
    {id: 'spiro', label: 'Spirometry (VGDF-exposed or breathless workers)', who: 'Workers exposed to vapours, gases, dusts or fumes; anyone with chronic cough or breathlessness', eligible: (c) => c.age >= 18 && (exposedTo(c, VGDF) || c.respSymptoms), interval: 365, tool: 'Portable spirometer at a camp or PHC / CHC', cost: 50, by: 'Trained technician / MO', priority: 2, why: 'Finds work-related COPD and asthma early, when changing the job or protection still helps.', refs: ['blanc2019', 'osh2020']},
    {id: 'cxr', label: 'Chest X-ray (ILO reading) for fibrogenic dust', who: 'Silica, coal, asbestos or brick-kiln workers with 3+ years of exposure', eligible: (c) => c.age >= 18 && exposedTo(c, ['silica', 'coal', 'asbestos', 'brick']) && (c.exposureYears || 0) >= 3, interval: 365 * 3, tool: 'Chest X-ray, read against ILO standard films', cost: 250, by: 'Radiographer; B-reader / trained MO', priority: 2, why: 'Silicosis and pneumoconiosis are incurable but preventable and notifiable; TB risk is high.', refs: ['ilo_cxr2022', 'ilo_cxr2022']},
    {id: 'audio', label: 'Audiometry for noise-exposed workers', who: 'Workers in loud noise', eligible: (c) => c.age >= 14 && exposedTo(c, ['noise']), interval: 365, tool: 'Screening audiometer (or app-based screening first)', cost: 30, by: 'Trained technician', priority: 3, why: 'Noise-induced hearing loss is permanent and preventable.', refs: ['who_hearing2021']}
  );

  /** Add work-exposure facts to a person's screening context (latest work_exposure response). */
  function exposureCtx(responses, personId) {
    const r = (responses || []).filter((x) => x.formId === 'work_exposure' && x.targetId === personId).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    if (!r) return {};
    return {exposures: r.result.exposures || [], exposureYears: +r.values.years || 0, respSymptoms: ['cough', 'breath', 'wheeze'].some((k) => r.values[k] === 'Yes')};
  }
  assess.CTX_HOOKS.push((p, responses) => exposureCtx(responses, p.id));
  /** Nearest facility for each needed test (falls back to the nearest facility of any kind). */
  function testFacilities(tests, point, facilities) {
    return tests.map((t) => {
      const svc = TESTS[t] && TESTS[t].service;
      const f = (svc && core.nearestFacility(point, facilities, svc)) || null;
      return {test: t, label: TESTS[t] ? TESTS[t].label : t, service: svc, facility: f, distance: f ? f.d : null};
    });
  }
  /** Grid summary for workplaces and workers. */
  function gridWork(b, on) {
    on = on || core.today();
    const resp = b.responses || [];
    const latestBy = (formId) => Object.values(resp.filter((r) => r.formId === formId).reduce((m, r) => { if (!m[r.targetId] || m[r.targetId].date < r.date) m[r.targetId] = r; return m; }, {}));
    const wps = (b.places || []).filter((p) => p.type === 'workplace');
    const wpR = latestBy('workplace_osh');
    const wkR = latestBy('work_exposure');
    const exposed = wkR.filter((r) => (r.result.exposures || []).some((e) => VGDF.includes(e)));
    const sym = wkR.filter((r) => (r.result.items || []).some((x) => /Respiratory symptoms/.test(x)));
    const byExposure = {};
    for (const r of wkR) for (const e of r.result.exposures || []) byExposure[e] = (byExposure[e] || 0) + 1;
    return {workplaces: wps.length, assessed: wpR.length, highGap: wpR.filter((r) => r.result.band === 'high').length, workersInWorkplaces: wpR.reduce((s, r) => s + (+r.values.workers || 0), 0),
      peopleAsked: wkR.length, vgdfExposed: exposed.length, withSymptoms: sym.length, preplacement: wkR.filter((r) => /Pre-placement/.test(r.values.purpose || '')).length,
      byExposure: Object.entries(byExposure).sort((a, c) => c[1] - a[1]).map(([id, n]) => ({id, label: exLabel(id), n})), noRecentExam: wkR.filter((r) => (r.result.items || []).some((x) => /No recent work medical/.test(x))).length};
  }
  /** Suggestions (same shape as surveillance.suggest). */
  function suggest(b, on) {
    on = on || core.today();
    const out = [];
    const resp = b.responses || [];
    const add = (s) => out.push(Object.assign({level: 'routine', targets: [], refs: [], actions: [], dueDays: 30}, s, {due: core.addDays(on, s.dueDays || 30)}));
    for (const p of (b.places || []).filter((x) => x.type === 'workplace')) {
      const r = assess.latest(resp, 'workplace_osh', p.id);
      if (!r) { add({key: 'wp_new_' + p.id, title: `Workplace not assessed: ${p.name || ''}`, why: 'Mapped workplace without an OSH checklist.', actions: ['Visit with the owner: fill the workplace safety and health checklist'], refs: ['osh2020'], targets: [{type: 'place', id: p.id}]}); continue; }
      if (r.result.band === 'high') add({key: 'wp_' + r.id, level: 'high', title: `${p.name || 'Workplace'}: ${r.result.label}`, why: r.result.items.slice(0, 5).join('; '), actions: r.result.actions.map((a) => a.text), refs: ['osh2020', 'ilo_osh2001'], targets: [{type: 'place', id: p.id}], dueDays: 14});
    }
    const g = gridWork(b, on);
    if (g.vgdfExposed >= 10 || g.withSymptoms >= 5) add({key: 'work_camp_' + on.slice(0, 7), level: 'high', title: `Occupational lung screening camp: ${g.vgdfExposed} VGDF-exposed, ${g.withSymptoms} with symptoms`, why: 'Enough exposed or symptomatic workers for a camp with a portable spirometer and X-ray referral.', actions: ['Fix a date with the PHC / CHC MO (and the employer if one workplace)', 'Spirometry for all exposed; chest X-ray (ILO) for fibrogenic dust 3+ years; TB symptom screen', 'Record results as screenings; refer abnormal'], refs: ['blanc2019', 'ilo_cxr2022', 'osh2020']});
    return out;
  }

  return {NOTIFIABLE, IH_CONTROLS, IH_PROBLEMS, EXPOSURES, VGDF, TESTS, BASELINE, SECTORS, PROVISIONS, applicable, exposureCtx, testFacilities, gridWork, suggest, FORMS};
});
