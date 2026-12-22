/* Every question CareGrid asks, in one place, with WHY it is asked and WHERE that comes from.
   - The app shows the "why" under a question (tap ⓘ), so field staff learn the public-health reason.
   - docs/QUESTIONS.md is generated from this file (npm run docs), so the reference list never drifts.
   - test/questions.test.js checks that every question has a reason and that every reference exists.
   Reference ids point into REFS at the bottom. Check guideline editions when updating. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.CG = root.CG || {}; root.CG.questions = api; }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const YN = ['Yes', 'No', "Don't know"];

  /* ---------- 1. Grid set-up ---------- */
  const GRID = [
    {key: 'code', label: 'Grid code', type: 'text', required: true, hint: 'Village code + number, e.g. NU-G03',
      why: 'A short fixed code lets every household, case and visit be counted by grid, the same way a demographic surveillance site (HDSS) divides its area into small fixed units.', refs: ['indepth2002', 'sankoh2012']},
    {key: 'village', label: 'Village', type: 'text', required: true, why: 'Links the grid to the village used by the ASHA, ANM and the sub-centre register.', refs: ['iphs2022']},
    {key: 'villageCode', label: 'Village code (2 letters)', type: 'text', required: true, hint: 'e.g. NU for Nuthakki',
      why: 'First part of every HDSS person number, so a person keeps the same ID across visits and programmes.', refs: ['indepth2002']},
    {key: 'ward', label: 'Ward', type: 'number', why: 'Second part of the HDSS number; matches the ASHA\'s ward list.', refs: ['indepth2002']},
    {key: 'targetHouseholds', label: 'Households planned in this grid', type: 'number', hint: '50 to 100',
      why: '50-100 households is about one ASHA-sized population block (about 1 ASHA per 1,000 people), small enough to visit every house in a cycle and large enough to see clusters.', refs: ['asha2014', 'iphs2022']},
    {key: 'staffId', label: 'Field staff responsible', type: 'staff', required: true,
      why: 'Each grid has one named field staff member, so nothing falls between people and the visit list can be made per person.', refs: ['asha2014']},
    {key: 'volunteerName', label: 'Grid volunteer: name', type: 'text',
      why: 'A volunteer living in the grid reports fevers, deaths, dog bites and breeding sites between staff visits (community-based surveillance).', refs: ['idsp', 'who_cbs2014']},
    {key: 'volunteerPhone', label: 'Grid volunteer: phone', type: 'tel', why: 'For quick reporting and reminders.', refs: ['who_cbs2014']},
    {key: 'sickleArea', label: 'Tribal / high sickle-cell prevalence area', type: 'select', options: ['Yes', 'No'], why: 'Turns on sickle-cell screening (age 0-40) under the National Sickle Cell Anaemia Elimination Mission.', refs: ['nscaem2023']},
    {key: 'centre', label: 'Grid centre (GPS)', type: 'gps', why: 'Used to draw the map, find the nearest facilities and order the day\'s walk.', refs: ['who_gis']}
  ];

  /* ---------- 2. Grid environment profile (once a year, and after monsoon) ---------- */
  const ENV = [
    {key: 'population', label: 'People living in the grid (approx.)', type: 'number', why: 'The denominator for every rate (cases per 1,000, coverage %).', refs: ['indepth2002']},
    {key: 'strayDogs', label: 'Stray dogs (count)', type: 'number',
      why: 'Dogs cause about 97% of human rabies in India. A dog count gives the denominator for dog vaccination and sterilisation (ABC) and flags grids for bite follow-up.', refs: ['nrcp2019', 'who_rabies2018']},
    {key: 'ownedDogs', label: 'Pet dogs (count)', type: 'number', why: 'Pet dogs need rabies vaccination too; 70% dog vaccination coverage interrupts transmission.', refs: ['who_rabies2018']},
    {key: 'dogsVaccinated', label: 'Dog vaccination drive in the last year', type: 'select', options: YN, why: 'Tells whether mass dog vaccination has reached the grid.', refs: ['nrcp2019']},
    {key: 'ponds', label: 'Ponds / tanks / lakes', type: 'number',
      why: 'Water bodies breed Anopheles and Culex mosquitoes (malaria, filaria, JE) and can spread water-borne disease and leptospirosis.', refs: ['ncvbdc', 'who_gvcr2017', 'who_lepto2003']},
    {key: 'openWells', label: 'Open wells', type: 'number', why: 'Open wells breed Anopheles stephensi (urban malaria) and Aedes, and are easily contaminated.', refs: ['ncvbdc', 'who_dwq2022']},
    {key: 'canal', label: 'Canal / river / irrigation channel within 500 m', type: 'select', options: YN, why: 'Irrigation and slow streams raise malaria and JE risk and flood risk.', refs: ['who_gvcr2017', 'who_je2015']},
    {key: 'paddy', label: 'Paddy fields next to houses', type: 'select', options: YN, why: 'Paddy fields breed Culex tritaeniorhynchus, the main JE vector.', refs: ['who_je2015']},
    {key: 'waterlogging', label: 'Waterlogging / flooding in monsoon', type: 'select', options: YN, why: 'Flooding brings diarrhoea, leptospirosis and mosquito surges; such grids need pre-monsoon action.', refs: ['who_lepto2003', 'idsp']},
    {key: 'openDrainsMetres', label: 'Open drains (approx. length in metres)', type: 'number', why: 'Open, blocked drains breed Culex and contaminate pipes; length is used to plan cleaning.', refs: ['sbm2020', 'ncvbdc']},
    {key: 'pipedWater', label: 'Households with piped water (%)', type: 'number', why: 'Piped water on premises is the top rung of the WHO/UNICEF drinking-water ladder (Jal Jeevan Mission target).', refs: ['jmp', 'who_dwq2022']},
    {key: 'openDefecation', label: 'Open defecation still seen', type: 'select', options: YN, why: 'Open defecation drives diarrhoea, worms and stunting.', refs: ['sbm2020', 'jmp']},
    {key: 'wasteCollection', label: 'Door-to-door garbage collection', type: 'select', options: ['Daily', 'Weekly', 'Irregular', 'None'],
      why: 'Uncollected waste holds rain water (Aedes breeding) and feeds rats and stray dogs.', refs: ['sbm2020', 'who_dengue2009']},
    {key: 'constructionSites', label: 'Construction sites', type: 'number', why: 'Curing tanks and debris are common Aedes breeding sites.', refs: ['who_dengue2009', 'ncvbdc']},
    {key: 'tyreScrapShops', label: 'Tyre / scrap / junk shops', type: 'number', why: 'Discarded tyres and scrap are classic Aedes breeding containers.', refs: ['who_dengue2009', 'focks2004']},
    {key: 'pigs', label: 'Pigs kept (count)', type: 'number', why: 'Pigs are amplifying hosts of Japanese encephalitis virus.', refs: ['who_je2015']},
    {key: 'cattle', label: 'Cattle / buffaloes (count)', type: 'number', why: 'Cattle sheds attract mosquitoes, and animals share diseases with people (One Health).', refs: ['onehealth2022']},
    {key: 'poultry', label: 'Backyard poultry', type: 'select', options: YN, why: 'Relevant for avian influenza alerts and zoonotic surveillance.', refs: ['onehealth2022']},
    {key: 'rodents', label: 'Rats / rodents a problem', type: 'select', options: YN, why: 'Rats spread leptospirosis and scrub typhus mites, and plague in some areas.', refs: ['who_lepto2003', 'onehealth2022']},
    {key: 'industry', label: 'Industry / brick kiln / quarry nearby', type: 'select', options: YN, why: 'Dust and smoke harm lungs; workers need occupational health screening.', refs: ['who_aq2021']},
    {key: 'allWeatherRoad', label: 'All-weather road to the PHC', type: 'select', options: YN, why: 'Decides how fast a referral or ambulance can reach the grid.', refs: ['iphs2022']},
    {key: 'ambulanceMinutes', label: 'Ambulance (108) arrival time, minutes', type: 'number', why: 'Long ambulance times raise maternal and newborn deaths; such grids need birth-preparedness plans.', refs: ['iphs2022', 'anc_mohfw2010']},
    {key: 'mobileNetwork', label: 'Mobile data in the grid', type: 'select', options: ['Good', 'Patchy', 'None'], why: 'Tells when the app can upload; grids with no data upload at the centre.', refs: ['who_dhi2019']}
  ];

  /* How to keep each visit short (asked for: minimal enumeration time, vital questions only):
     - vital: true      shown on the main form; everything else sits under "More details"
     - when(ctx)        skip logic on age (years) and sex, e.g. pregnancy only for women 15-49
     - prefill          'next' = next number, 'gps' = location taken when the form opens,
                        'grid' = copied from the last house in this grid (marked "check"),
                        'family' = copied from the family, 'relation' = sex from relation,
                        'remember' = same as the last form on this phone (CRHA pattern)
     - tick lists       tick only what is wrong; one tap "None" for normal (CRHA pattern) */

  /* ---------- 3. House: the building and its environment ---------- */
  const HOUSE = [
    {key: 'houseNo', label: 'House number', type: 'number', required: true, vital: true, prefill: 'next', why: 'Third part of the HDSS number; fixes the house on the grid register.', refs: ['indepth2002']},
    {key: 'gps', label: 'House location (GPS)', type: 'gps', vital: true, prefill: 'gps', why: 'Lets the app map cases, find clusters within 100 m and plan the walking order.', refs: ['who_gis', 'who_dengue2009']},
    {key: 'houseType', label: 'House type', type: 'select', vital: true, prefill: 'grid', options: ['Pucca', 'Semi-pucca', 'Kutcha', 'Hut / temporary'], why: 'Kutcha houses are a marker of poverty and of higher vector-borne and respiratory disease.', refs: ['nfhs5', 'who_hhgl2018']},
    {key: 'areaSqft', label: 'Living area (sq ft, approx.)', type: 'number', vital: true, hint: 'A 10 x 12 ft room = 120 sq ft', why: 'Floor area per person shows crowding, which spreads TB, ARI and skin infections.', refs: ['who_hhgl2018', 'unhabitat2004']},
    {key: 'rooms', label: 'Rooms used for sleeping', type: 'number', vital: true, why: 'More than 3 people per room is overcrowding (UN-Habitat); crowding is a strong risk for TB and meningitis.', refs: ['unhabitat2004', 'who_hhgl2018', 'ntep']},
    {key: 'water', label: 'Main drinking-water source', type: 'select', vital: true, prefill: 'grid', options: ['Piped into house', 'Public tap', 'Hand pump / borewell', 'Protected well', 'Open well', 'Tanker', 'Pond / river', 'Bottled / RO'],
      why: 'Unimproved water sources are linked to diarrhoea, typhoid, hepatitis A/E and cholera.', refs: ['jmp', 'who_dwq2022']},
    {key: 'waterTime', label: 'Time to fetch drinking water, round trip with queue (minutes)', type: 'number', vital: true, when: (v) => v.water && !['Piped into house', 'Bottled / RO'].includes(v.water), whenText: 'when water is not piped into the house',
      why: 'JMP: an improved source more than 30 minutes away (round trip with queuing) is only a "limited" service. Long carrying falls on women and girls and means less water for hygiene.', refs: ['jmp']},
    {key: 'waterDistance', label: 'Distance to the drinking-water source (metres)', type: 'number', when: (v) => v.water && !['Piped into house', 'Bottled / RO'].includes(v.water), whenText: 'when water is not piped into the house',
      why: 'Distance makes a map layer of water access; the app also works it out from the GPS of the mapped water source.', refs: ['jmp', 'who_gis']},
    {key: 'toilet', label: 'Toilet', type: 'select', vital: true, prefill: 'grid', options: ['Own toilet, used', 'Own toilet, not used', 'Shared / public', 'Open defecation'], why: 'Sanitation reduces diarrhoea, worms and stunting (SBM-G ODF Plus).', refs: ['sbm2020', 'jmp']},
    {key: 'wastewater', label: 'Waste water from the house goes to', type: 'select', vital: true, prefill: 'grid', options: ['Closed drain', 'Open drain', 'Soak pit', 'Collects near house'], why: 'Waste water collecting near the house breeds Culex mosquitoes and flies.', refs: ['sbm2020', 'ncvbdc']},
    {key: 'fuel', label: 'Cooking fuel', type: 'select', vital: true, prefill: 'grid', options: ['LPG / electric', 'Wood / dung / crop waste', 'Kerosene', 'Coal'], why: 'Solid-fuel smoke causes pneumonia in children and COPD in women.', refs: ['who_hap2014', 'nfhs5']},
    {key: 'containersWet', label: 'Water containers checked (wet)', type: 'number', vital: true, hint: 'Drums, tanks, coolers, pots, tyres in and around the house',
      why: 'Wet containers checked. With the positive count this gives the Aedes House, Container and Breteau indices.', refs: ['focks2004', 'who_dengue2009', 'ncvbdc']},
    {key: 'containersPositive', label: 'Containers with larvae', type: 'number', vital: true, when: (c) => c.containersWet > 0, whenText: 'only if wet containers were checked',
      why: 'Any larvae means the house is positive (House Index). Containers with larvae per 100 houses is the Breteau Index.', refs: ['focks2004', 'ncvbdc']},
    {key: 'kitchen', label: 'Kitchen', type: 'select', prefill: 'grid', options: ['Separate room', 'Inside the living room', 'Outdoors'], why: 'Cooking inside the living room with solid fuel multiplies smoke exposure.', refs: ['who_hap2014']},
    {key: 'ventilation', label: 'Windows on two sides (cross-ventilation)', type: 'select', options: ['Yes', 'No'], why: 'Ventilation lowers indoor smoke and airborne TB transmission.', refs: ['who_hhgl2018', 'who_hap2014']},
    {key: 'roof', label: 'Roof', type: 'select', prefill: 'grid', options: ['Concrete (RCC)', 'Tiles', 'Asbestos / metal sheet', 'Thatch / grass', 'Plastic / tarpaulin'], why: 'Metal and asbestos roofs make houses very hot (heat illness); thatch shelters vectors.', refs: ['who_hhgl2018']},
    {key: 'floor', label: 'Floor', type: 'select', prefill: 'grid', options: ['Cement / tiles', 'Mud / dung'], why: 'Mud floors are linked to worms and to sand-fly (kala-azar) breeding.', refs: ['who_hhgl2018', 'nfhs5']},
    {key: 'damp', label: 'Damp walls / mould', type: 'select', options: YN, why: 'Dampness and mould worsen asthma and respiratory infections.', refs: ['who_damp2009']},
    {key: 'electricity', label: 'Electricity', type: 'select', prefill: 'grid', options: ['Yes', 'No'], why: 'Needed for fans in heat waves, refrigeration and charging phones.', refs: ['who_hhgl2018']},
    {key: 'treat', label: 'Water treated at home', type: 'select', options: ['Boiled', 'Filter / RO', 'Chlorine', 'Cloth', 'Not treated'], why: 'Home treatment reduces diarrhoea when the source is unsafe.', refs: ['who_dwq2022']},
    {key: 'storageCovered', label: 'Stored water covered', type: 'select', options: ['Yes', 'No', 'No stored water'], why: 'Uncovered stored water is the main Aedes breeding site in Indian homes.', refs: ['who_dengue2009', 'ncvbdc']},
    {key: 'handwash', label: 'Hand-washing place with soap and water', type: 'select', options: YN, why: 'Basic hygiene service (JMP); hand-washing with soap cuts diarrhoea and ARI.', refs: ['jmp']},
    {key: 'garbage', label: 'Household garbage', type: 'select', prefill: 'grid', options: ['Collected door to door', 'Community bin', 'Thrown in open / drain', 'Burnt'], why: 'Garbage in the open holds rain water and feeds rats and dogs; burning pollutes the air.', refs: ['sbm2020', 'who_aq2021']},
    {key: 'nets', label: 'Bed net / repellent used last night', type: 'select', options: YN, why: 'Personal protection against malaria, dengue and JE.', refs: ['ncvbdc', 'who_gvcr2017']},
    {key: 'smokeIndoors', label: 'Anyone smokes inside the house', type: 'select', options: YN, why: 'Second-hand smoke harms children and pregnant women.', refs: ['gats2017']},
    {key: 'animals', label: 'Animals kept at the house', type: 'multi', options: ['None', 'Cattle', 'Pigs', 'Poultry', 'Goats / sheep', 'Dogs', 'Cats'], why: 'Animals near people raise zoonotic risk (JE from pigs, rabies, brucellosis).', refs: ['onehealth2022', 'who_je2015']},
    {key: 'dogs', label: 'Pet dogs', type: 'number', when: (c) => (c.animals || []).includes('Dogs'), whenText: 'only if dogs are kept', why: 'Counts owned dogs for rabies vaccination planning.', refs: ['nrcp2019']},
    {key: 'dogsVaccinated', label: 'Pet dogs vaccinated against rabies (this year)', type: 'select', options: YN, when: (c) => (c.animals || []).includes('Dogs'), whenText: 'only if dogs are kept', why: 'Owned-dog vaccination coverage (70% interrupts transmission).', refs: ['who_rabies2018']}
  ];

  /* ---------- 4. Family: one kitchen / one ration card. A house can have more than one ---------- */
  const FAMILY = [
    {key: 'head', label: 'Head of family', type: 'text', required: true, vital: true, why: 'Helps find the family again and match records across programmes.', refs: ['indepth2002']},
    {key: 'phone', label: 'Phone', type: 'tel', vital: true, why: 'For reminders and follow-up calls; copied to each member.', refs: ['who_dhi2019']},
    {key: 'consent', label: 'Family agrees to keep their health record', type: 'select', required: true, vital: true, options: ['Yes', 'No'],
      why: 'Informed consent before collecting personal health data (DPDP Act 2023; ICMR ethics guidelines). If No, only the house environment is kept.', refs: ['dpdp2023', 'icmr2017']},
    {key: 'rationCard', label: 'Ration card (NFSA)', type: 'select', vital: true, options: ['Antyodaya (AAY)', 'Priority household (PHH)', 'Other / state card', 'None'], why: 'Access to subsidised food under the National Food Security Act; also a poverty marker.', refs: ['nfsa2013']},
    {key: 'pmjay', label: 'Ayushman Bharat (PM-JAY) card', type: 'select', vital: true, options: YN, why: 'Health-insurance cover; helps choose a referral hospital that is free for the family.', refs: ['pmjay']},
    {key: 'occupation', label: 'Main income of the family', type: 'select', options: ['Farming (own land)', 'Farm labour', 'Daily wage (non-farm)', 'Salaried', 'Business / shop', 'Fishing', 'Pension / none'], why: 'Occupation shows exposures (pesticides, leptospirosis, heat) and economic risk.', refs: ['who_lepto2003', 'nfhs5']},
    {key: 'migrant', label: 'Someone migrates for work part of the year', type: 'select', options: YN, why: 'Migrant members miss vaccines and TB/NCD follow-up and may bring infections back.', refs: ['ntep', 'uip2017']}
  ];

  /* ---------- 5. Person ---------- */
  const RELATIONS = {'Head': '', 'Wife': 'F', 'Husband': 'M', 'Son': 'M', 'Daughter': 'F', 'Father': 'M', 'Mother': 'F', 'Daughter-in-law': 'F', 'Son-in-law': 'M',
    'Grandson': 'M', 'Granddaughter': 'F', 'Brother': 'M', 'Sister': 'F', 'Other': ''};
  const fertile = (c) => c.sex === 'F' && c.age >= 15 && c.age < 50;
  const PERSON = [
    {key: 'name', label: 'Name', type: 'text', required: true, vital: true, why: 'Asked once here; later forms never ask again (CRHA rule).', refs: ['indepth2002']},
    {key: 'relation', label: 'Relation to head', type: 'select', vital: true, options: Object.keys(RELATIONS), why: 'Builds the family tree and fills sex automatically.', refs: ['indepth2002']},
    {key: 'sex', label: 'Sex', type: 'sex', required: true, vital: true, prefill: 'relation', why: 'Last part of the HDSS number; needed for growth z-scores and for which questions apply.', refs: ['indepth2002', 'who_mgrs2006']},
    {key: 'dob', label: 'Date of birth (or age in years)', type: 'dob', vital: true, why: 'Age decides vaccines due, growth z-scores, measuring position, pregnancy and NCD questions.', refs: ['uip2017', 'who_mgrs2006', 'npncd2016']},
    {key: 'personNo', label: 'Person number in house', type: 'number', required: true, vital: true, prefill: 'next', why: 'Fourth part of the HDSS number.', refs: ['indepth2002']},
    {key: 'pregnant', label: 'Pregnant now', type: 'select', options: ['Yes', 'No'], vital: true, when: fertile, whenText: 'women 15-49 years', why: 'Every pregnancy must be registered early for ANC.', refs: ['anc_mohfw2010', 'who_anc2016']},
    {key: 'lmp', label: 'Last menstrual period (LMP)', type: 'date', vital: true, when: (c) => fertile(c) && c.pregnant === 'Yes', whenText: 'if pregnant',
      why: 'Sets the expected date of delivery and the ANC schedule (first visit within 12 weeks, at least 4 visits).', refs: ['anc_mohfw2010', 'who_anc2016']},
    {key: 'delivered', label: 'Gave birth in the last 6 weeks: date', type: 'date', vital: true, when: (c) => fertile(c) && c.pregnant !== 'Yes', whenText: 'women 15-49 not pregnant now',
      why: 'Starts home-based newborn and postnatal visits (days 1, 3, 7, 14, 21, 28, 42).', refs: ['hbnc2014']},
    {key: 'conditions', label: 'Long-term illness (tick, or None)', type: 'conditions', vital: true, when: (c) => c.age >= 18, whenText: '18 years and older',
      why: 'People with hypertension, diabetes, TB and similar need monthly follow-up and drug refills. CBAC screening starts at 30.', refs: ['npncd2016', 'ntep']},
    {key: 'vaccines', label: 'Vaccines (card seen?)', type: 'vaccines', vital: true, when: (c) => c.age < 7, whenText: 'children under 7', why: 'Finds due, overdue and zero-dose children for the next session.', refs: ['uip2017', 'ia2030']},
    {key: 'growth', label: 'Weight, height, MUAC', type: 'growth', vital: true, when: (c) => c.age < 5, whenText: 'children under 5',
      why: 'WHO z-scores show wasting, underweight and stunting; MUAC under 11.5 cm is severe acute malnutrition.', refs: ['who_mgrs2006', 'who_sam2013', 'rbsk2013']},
    {key: 'phone', label: 'Own phone', type: 'tel', prefill: 'family', why: 'For reminders and follow-up.', refs: ['who_dhi2019']},
    {key: 'rchId', label: 'RCH ID / MCP card number', type: 'text', when: (c) => c.age < 5 || c.age >= 15, why: 'Links this record to the RCH portal and the MCP card, so the ANM and the app track the same pregnancy and child. Only with consent.', refs: ['rch_portal']},
    {key: 'abha', label: 'ABHA number (if the person has one)', type: 'text', why: 'Ayushman Bharat health ID: lets facility records be linked later, with consent. Never store Aadhaar numbers.', refs: ['abdm']},
    {key: 'pen', label: 'School PEN / UDISE+ student ID', type: 'text', when: (c) => c.age >= 3 && c.age < 20, why: 'Matches the child with school health (RBSK) records without relying on spelling of names.', refs: ['udise']},
    {key: 'eshram', label: 'e-Shram UAN', type: 'text', when: (c) => c.age >= 16, why: 'Unorganised workers registered on e-Shram can get scheme benefits; links worker health records.', refs: ['eshram2021']},
    {key: 'esiNo', label: 'ESI insurance number', type: 'text', when: (c) => c.age >= 16, why: 'ESI gives free treatment and compensation for work-related disease; the number links ESI care.', refs: ['esi1948']},
    {key: 'tobacco', label: 'Uses tobacco (smoke or chew)', type: 'select', options: YN, when: (c) => c.age >= 15, whenText: '15 years and older', why: 'Tobacco is the leading preventable cause of cancer and heart disease; part of CBAC.', refs: ['gats2017', 'npncd2016']},
    {key: 'disability', label: 'Disability', type: 'select', options: ['None', 'Seeing', 'Hearing', 'Walking', 'Intellectual', 'Mental', 'Multiple'], why: 'Disabled people need home visits and certificates for benefits.', refs: ['rbsk2013']}
  ];

  /* ---------- 6. Surveillance case ---------- */
  const CASE = [
    {key: 'syndrome', label: 'What is the illness (symptom group)', type: 'syndrome', required: true,
      why: 'Syndromic (S-form) reporting picks up outbreaks before lab results; case definitions follow IDSP.', refs: ['idsp']},
    {key: 'onset', label: 'Date illness started', type: 'date', required: true, why: 'Onset dates make the epidemic curve and decide if cases are a cluster (same 7 days).', refs: ['idsp']},
    {key: 'lab', label: 'Lab result (if known)', type: 'confirmed', why: 'Confirmed dengue, malaria or cholera triggers specific action (L-form).', refs: ['idsp', 'who_dengue2009']},
    {key: 'referredTo', label: 'Referred to', type: 'facility', why: 'So the referral can be followed up and closed.', refs: ['iphs2022']},
    {key: 'outcome', label: 'Outcome', type: 'select', options: ['Under treatment', 'Recovered', 'Admitted', 'Died', 'Not known'], why: 'Deaths and admissions raise the alert level.', refs: ['idsp']}
  ];

  /* ---------- 7. Places in the grid. "checks" = tick only what is wrong ---------- */
  const PLACE_TYPES = {
    breeding: {label: 'Mosquito breeding site', icon: '🦟', colour: '#B42318', refs: ['who_dengue2009', 'focks2004', 'ncvbdc'],
      why: 'Finding and removing breeding sites (source reduction) is the main way to prevent dengue, chikungunya, malaria and JE.',
      fields: [
        {key: 'site', label: 'What kind of site', type: 'select', options: ['Water container / drum', 'Tyres', 'Overhead tank', 'Cooler / fridge tray', 'Construction site', 'Coconut shells / scrap', 'Stagnant pool / pit', 'Drain', 'Paddy / field water', 'Well'],
          why: 'Different sites hold different mosquitoes: clean containers Aedes, pools and wells Anopheles, dirty water Culex.', refs: ['who_dengue2009', 'ncvbdc']},
        {key: 'larvae', label: 'Larvae found', type: 'select', options: ['No larvae', 'Aedes (dengue, chikungunya)', 'Anopheles (malaria)', 'Culex (filaria, JE)', 'Larvae, type not known'],
          why: 'The larva type tells which disease is at risk and which action to take.', refs: ['ncvbdc', 'focks2004']},
        {key: 'wet', label: 'Wet containers / water spots checked here', type: 'number', why: 'Denominator for the container index of this site.', refs: ['focks2004', 'who_dengue2009']},
        {key: 'positive', label: 'With larvae or pupae', type: 'number', why: 'More positive containers = more adult mosquitoes in a week; raises the site weight on the risk map.', refs: ['focks2004']},
        {key: 'stage', label: 'Stage seen', type: 'select', options: ['Larvae only', 'Pupae seen (adults within 1-2 days)', 'None'], why: 'Pupae mean adults will emerge within a day or two: act today.', refs: ['who_dengue2009']},
        {key: 'permanence', label: 'Is the water there all year?', type: 'select', options: ['Temporary (after rain / use)', 'Permanent'], why: 'Permanent water needs fish or regular larvicide; temporary water can be removed.', refs: ['who_gvcr2017', 'ncvbdc']},
        {key: 'action', label: 'Action taken today', type: 'multi', options: ['Emptied / source removed', 'Filled / drained', 'Covered', 'Larvicide (temephos)', 'Bti (biolarvicide)', 'Oil on water', 'Gambusia / guppy fish', 'Drain cleaned', 'Owner educated', 'Reported to panchayat', 'Fogging around (only with cases)'],
          why: 'Records the integrated vector management action so the site is rechecked in 7 days.', refs: ['who_gvcr2017', 'ncvbdc']}
      ],
      checks: [], risky: (p) => p.status !== 'closed' && !!(p.fields && p.fields.larvae && p.fields.larvae !== 'No larvae')},
    drain: {label: 'Drain', icon: '〰️', colour: '#6B4E16', refs: ['sbm2020', 'ncvbdc', 'who_dwq2022'],
      why: 'Blocked and stagnant drains breed Culex mosquitoes and can contaminate drinking-water pipes.',
      fields: [
        {key: 'kind', label: 'Drain type', type: 'select', options: ['Open, lined (pucca)', 'Open, unlined (kutcha)', 'Covered / underground'], why: 'Unlined open drains hold water longer.', refs: ['sbm2020']},
        {key: 'flow', label: 'Water flow', type: 'select', options: ['Flowing', 'Slow', 'Blocked', 'Overflowing', 'Dry'], why: 'Blocked or overflowing drains need a cleaning request.', refs: ['sbm2020']}
      ],
      checks: ['Stagnant water', 'Garbage dumped in drain', 'Overflowing onto road / houses', 'Larvae seen', 'Drinking-water pipe crosses drain'],
      risky: (p) => hasChecks(p) || ['Blocked', 'Overflowing'].includes(p.fields && p.fields.flow)},
    water: {label: 'Drinking water source', icon: '🚰', colour: '#1F5F9E', refs: ['who_dwq2022', 'jmp', 'idsp'],
      why: 'Unsafe shared water sources cause outbreaks of diarrhoea, cholera, typhoid and hepatitis.',
      fields: [
        {key: 'kind', label: 'Source', type: 'select', options: ['Tap (piped)', 'Hand pump', 'Borewell', 'Open well', 'Overhead tank', 'RO plant', 'Pond / tank'], why: 'Source type sets the risk level.', refs: ['jmp']},
        {key: 'chlorine', label: 'Residual chlorine (OT test)', type: 'select', options: ['Not tested', 'Present (0.2 mg/L or more)', 'Nil / low'],
          why: 'At least 0.2 mg/L free chlorine at the point of delivery shows the water is disinfected.', refs: ['who_dwq2022']},
        {key: 'households', label: 'Households using it', type: 'number', why: 'How many people are at risk if it is contaminated.', refs: ['who_dwq2022']}
      ],
      checks: ['Not chlorinated', 'Leaking pipe near drain', 'Water pooling around (no platform)', 'Open / uncovered', 'Last lab test failed'],
      risky: (p) => hasChecks(p) || (p.fields && p.fields.chlorine === 'Nil / low')},
    eatery: {label: 'Hotel / eatery / food stall', icon: '🍲', colour: '#9A5B06', refs: ['fssai2011', 'who_5keys2006'],
      why: 'Eateries can spread typhoid, hepatitis A/E, cholera and food poisoning to many people at once.',
      fields: [
        {key: 'kind', label: 'Type', type: 'select', options: ['Hotel / restaurant', 'Tea / snack stall', 'Street food cart', 'Hostel / canteen mess', 'Sweet shop / bakery'], why: 'Street food and messes need different checks.', refs: ['fssai2011']},
        {key: 'handlers', label: 'Food handlers', type: 'number', why: 'Food handlers need a yearly medical fitness check (FSSAI Schedule 4).', refs: ['fssai2011']},
        {key: 'fssai', label: 'FSSAI licence / registration', type: 'select', options: ['Seen', 'Not available', 'Not asked'], why: 'All food businesses must be registered or licensed with FSSAI.', refs: ['fssai2011']}
      ],
      checks: ['Food handlers without health check', 'Uncovered food / flies', 'Unsafe water used', 'No hand-washing place', 'Waste not disposed safely', 'Stale or spoiled food seen'],
      risky: (p) => hasChecks(p) || (p.fields && p.fields.fssai === 'Not available')},
    market: {label: 'Market', icon: '🛒', colour: '#5B3F99', refs: ['fssai2011', 'sbm2020', 'onehealth2022'],
      why: 'Markets gather people, food, animals and waste: a hotspot for food-borne, zoonotic and vector-borne disease.',
      fields: [
        {key: 'kind', label: 'Type', type: 'select', options: ['Daily market', 'Weekly haat / shandy', 'Vegetable / fruit', 'Meat / fish', 'Mixed'], why: 'Meat and fish markets carry zoonotic and food-safety risks.', refs: ['onehealth2022']},
        {key: 'days', label: 'Market days', type: 'text', why: 'Health camps and IEC can be planned on market days.', refs: ['who_cbs2014']}
      ],
      checks: ['Garbage piling up', 'Stagnant water / poor drainage', 'Meat or fish sold uncovered', 'No toilet nearby', 'No safe drinking water'], risky: hasChecks},
    food: {label: 'Food source', icon: '🌾', colour: '#22744A', refs: ['nfsa2013', 'poshan', 'nfhs5'],
      why: 'Shows whether families can get enough nutritious food: ration shop, Anganwadi meals and markets.',
      fields: [
        {key: 'kind', label: 'Type', type: 'select', options: ['PDS ration shop', 'Anganwadi (THR / hot meal)', 'Mid-day meal kitchen', 'Grocery / kirana', 'Dairy / milk collection', 'Vegetable vendor', 'Kitchen garden / farm'], why: 'Maps the public food-security network.', refs: ['nfsa2013', 'poshan']},
        {key: 'availability', label: 'Availability', type: 'select', options: ['Regular', 'Irregular', 'Not working now'], why: 'Irregular supply leads to food insecurity and undernutrition.', refs: ['nfsa2013']},
        {key: 'fortified', label: 'Fortified rice / double-fortified salt', type: 'select', options: ['Available', 'Not available', 'Not applicable'], why: 'Fortified rice and salt reduce anaemia and iodine deficiency.', refs: ['poshan']}
      ],
      checks: ['Stock-out in the last month', 'Stored on floor / pests seen', 'Expired items seen', 'Far for most households (> 1 km)'],
      risky: (p) => hasChecks(p) || (p.fields && p.fields.availability === 'Not working now')},
    waste: {label: 'Garbage dump', icon: '🗑️', colour: '#41525F', refs: ['sbm2020', 'who_dengue2009'],
      why: 'Garbage holds rain water for Aedes, feeds rats and stray dogs, and burning it pollutes the air.',
      fields: [{key: 'kind', label: 'Type', type: 'select', options: ['Open dump', 'Community bin', 'Burning spot'], why: 'Open dumps and burning are the worst.', refs: ['sbm2020', 'who_aq2021']}],
      checks: ['Not cleared for more than a week', 'Burning', 'Near a water source', 'Rats / stray animals'], risky: hasChecks},
    animal: {label: 'Animal shed', icon: '🐄', colour: '#7A4E2D', refs: ['onehealth2022', 'who_je2015'],
      why: 'Animals near houses share diseases with people (JE from pigs, brucellosis, leptospirosis).',
      fields: [{key: 'kind', label: 'Animals', type: 'multi', options: ['Cattle', 'Pigs', 'Poultry', 'Goats / sheep', 'Dogs (strays)'], why: 'Pigs amplify JE virus; poultry matter for bird flu alerts.', refs: ['who_je2015', 'onehealth2022']}],
      checks: ['Less than 50 m from houses', 'Dung pit / stagnant water', 'Sick or dead animals reported'],
      risky: (p) => hasChecks(p) || !!(p.fields && (p.fields.kind || []).includes('Pigs'))},
    school: {label: 'School', icon: '🏫', colour: '#0E7C86', refs: ['rbsk2013', 'jmp'],
      why: 'Schools are where RBSK screening and WASH-in-schools reach children 6-18 years.',
      fields: [{key: 'students', label: 'Students', type: 'number', why: 'Denominator for school screening.', refs: ['rbsk2013']}, {key: 'rbsk', label: 'RBSK team visit this year', type: 'select', options: ['Yes', 'No'], why: 'RBSK teams should screen school children once a year.', refs: ['rbsk2013']}],
      checks: ['No safe drinking water', 'Toilets not usable', 'No hand-washing with soap', 'Mid-day meal kitchen unhygienic'], risky: hasChecks},
    anganwadi: {label: 'Anganwadi centre', icon: '👶', colour: '#A2245F', refs: ['poshan', 'rbsk2013'],
      why: 'The Anganwadi is the hub for growth monitoring, take-home ration, pre-school and VHSND sessions.',
      fields: [{key: 'code', label: 'AWC code', type: 'text', why: 'Matches Poshan Tracker records.', refs: ['poshan']}, {key: 'children', label: 'Children enrolled (0-6 y)', type: 'number', why: 'Denominator for growth monitoring.', refs: ['poshan']}],
      checks: ['Weighing scale / height board missing', 'THR not given last month', 'No safe drinking water', 'Building unsafe'], risky: hasChecks},
    workplace: {label: 'Workplace', icon: '🏭', colour: '#55605C', refs: ['who_aq2021'],
      why: 'Workplaces carry occupational risks (dust, chemicals, heat) and are a place to screen adults.',
      fields: [{key: 'kind', label: 'Type', type: 'text', why: 'Industry type tells the likely exposure.', refs: ['who_aq2021']}, {key: 'workers', label: 'Workers', type: 'number', why: 'How many people are exposed.', refs: ['who_aq2021']}],
      checks: ['Dust / chemical exposure', 'No protective equipment', 'No drinking water / toilet', 'Child labour seen'], risky: hasChecks},
    gathering: {label: 'Gathering place', icon: '🛕', colour: '#8A6D1F', refs: ['who_dengue2009', 'who_cbs2014'],
      why: 'Places where people gather spread infections fast and are good places for health messages.',
      fields: [{key: 'kind', label: 'Type', type: 'select', options: ['Temple / mosque / church', 'Community hall', 'Bus stop', 'Playground'], why: 'Helps plan IEC and camps.', refs: ['who_cbs2014']}],
      checks: ['Stagnant water / containers', 'Garbage', 'No toilet'], risky: hasChecks},
    camp: {label: 'Health camp / outreach session', icon: '🏕', colour: '#7A5C99', refs: ['npncd2016', 'rbsk2013', 'who_cbs2014'],
      why: 'Camps screen many people in one day; linking each attendee to their own record means results reach the home visit and nothing is repeated.',
      fields: [
        {key: 'kind', label: 'Kind of camp', type: 'select', options: ['NCD screening camp', 'Eye / dental camp', 'School health camp', 'Workplace camp', 'VHSND / immunisation session', 'Other'], why: 'The kind of camp sets which screenings and referrals to expect.', refs: ['npncd2016', 'rbsk2013']},
        {key: 'date', label: 'Camp date', type: 'date', why: 'Results are dated to the camp.', refs: ['who_cbs2014']},
        {key: 'organiser', label: 'Organised by', type: 'text', why: 'Who to ask for missing results or referral slips.', refs: ['who_cbs2014']}],
      checks: ['No privacy for examination', 'No referral slips given', 'No safe drinking water'], risky: hasChecks},
    other: {label: 'Other', icon: '📍', colour: '#6B7C89', refs: ['who_gis'], why: 'Anything else of public-health interest.',
      fields: [{key: 'kind', label: 'What is it', type: 'text', why: 'Describe it so others understand.', refs: ['who_gis']}], checks: [], risky: hasChecks}
  };
  function hasChecks(p) { return !!(p && Array.isArray(p.checks) && p.checks.some((c) => c !== 'none')); }

  const FACILITY = [
    {key: 'level', label: 'Level', type: 'level', required: true, why: 'Indian Public Health Standards set which services each level must give; referral goes up the levels.', refs: ['iphs2022']},
    {key: 'services', label: 'Services available', type: 'services', why: 'The app suggests the nearest facility that actually has the service needed (e.g. anti-rabies vaccine, NAAT).', refs: ['iphs2022']},
    {key: 'gps', label: 'Location (GPS)', type: 'gps', why: 'For distance from each grid and the referral map.', refs: ['who_gis']}
  ];

  /* ---------- References ---------- */
  const REFS = {
    indepth2002: 'INDEPTH Network. Population and Health in Developing Countries. Vol 1: Population, Health and Survival at INDEPTH Sites. Ottawa: IDRC; 2002.',
    sankoh2012: 'Sankoh O, Byass P. The INDEPTH Network: filling vital gaps in global epidemiology. Int J Epidemiol. 2012;41(3):579-588.',
    asha2014: 'Ministry of Health and Family Welfare (MoHFW), Government of India. ASHA guidelines and induction modules, National Health Mission. https://nhm.gov.in',
    iphs2022: 'MoHFW. Indian Public Health Standards (IPHS) 2022 (Sub-centre/AAM, PHC, CHC, Sub-district and District hospitals). https://nhm.gov.in',
    who_cbs2014: 'World Health Organization. Early detection, assessment and response to acute public health events: implementation of early warning and response with a focus on event-based surveillance. Geneva: WHO; 2014.',
    who_gis: 'World Health Organization. Public health mapping and GIS for health programmes (WHO GIS Centre for Health). https://www.who.int/data/gis',
    idsp: 'National Centre for Disease Control (NCDC), MoHFW. Integrated Disease Surveillance Programme (IDSP): case definitions and S/P/L reporting formats; Integrated Health Information Platform (IHIP). https://idsp.mohfw.gov.in',
    nrcp2019: 'NCDC, MoHFW. National Guidelines for Rabies Prophylaxis, 2019 (National Rabies Control Programme).',
    snakebite_stg2017: 'Ministry of Health and Family Welfare, Government of India. Standard Treatment Guidelines: Management of Snake Bite. New Delhi: MoHFW; 2017.',
    napse2024: 'National Centre for Disease Control, MoHFW. National Action Plan for Prevention and Control of Snakebite Envenoming (NAPSE). New Delhi: NCDC; 2024.',
    who_snake2016: 'WHO Regional Office for South-East Asia. Guidelines for the management of snakebites. 2nd ed. New Delhi: WHO SEARO; 2016.',
    scorpion_kumar2015: 'Kumar CM, Prasad SVN. Echocardiologic evaluation and follow-up of cardiovascular complications in children with scorpion sting in coastal South India. Indian J Crit Care Med. 2015;19(1):42-46.',
    scorpion_bawaskar2011: 'Bawaskar HS, Bawaskar PH. Efficacy and safety of scorpion antivenom plus prazosin compared with prazosin alone for venomous scorpion (Mesobuthus tamulus) sting: randomised open label clinical trial. BMJ. 2011;342:c7136.',
    wao2020: 'Cardona V, Ansotegui IJ, Ebisawa M, et al. World Allergy Organization anaphylaxis guidance 2020. World Allergy Organ J. 2020;13(10):100472.',
    moefcc_hwc2021: 'Ministry of Environment, Forest and Climate Change, Government of India. National Human-Wildlife Conflict Mitigation Strategy and Action Plan of India (2021-26). New Delhi: MoEFCC; 2021.',
    who_rabies2018: 'World Health Organization. WHO Expert Consultation on Rabies: third report. WHO Technical Report Series 1012. Geneva: WHO; 2018.',
    ncvbdc: 'National Center for Vector Borne Diseases Control (NCVBDC, formerly NVBDCP), MoHFW. Guidelines on dengue, chikungunya, malaria, lymphatic filariasis and JE prevention and entomological surveillance. https://ncvbdc.mohfw.gov.in',
    who_gvcr2017: 'World Health Organization. Global Vector Control Response 2017-2030. Geneva: WHO; 2017.',
    who_dengue2009: 'World Health Organization & TDR. Dengue: guidelines for diagnosis, treatment, prevention and control. Geneva: WHO; 2009.',
    focks2004: 'Focks DA. A review of entomological sampling methods and indicators for dengue vectors. Geneva: WHO/TDR; 2004 (TDR/IDE/Den/03.1).',
    who_lepto2003: 'World Health Organization. Human leptospirosis: guidance for diagnosis, surveillance and control. Geneva: WHO; 2003.',
    who_je2015: 'World Health Organization. Japanese encephalitis vaccines: WHO position paper, February 2015. Wkly Epidemiol Rec. 2015;90(9):69-87.',
    who_dwq2022: 'World Health Organization. Guidelines for drinking-water quality: fourth edition incorporating the first and second addenda. Geneva: WHO; 2022.',
    jmp: 'WHO/UNICEF Joint Monitoring Programme for Water Supply, Sanitation and Hygiene (JMP). Service ladders for drinking water, sanitation and hygiene. https://washdata.org',
    sbm2020: 'Department of Drinking Water and Sanitation, Ministry of Jal Shakti. Swachh Bharat Mission (Grameen) Phase II operational guidelines (ODF Plus). 2020.',
    onehealth2022: 'FAO, UNEP, WHO, WOAH. One Health Joint Plan of Action (2022-2026). Rome: FAO; 2022.',
    who_aq2021: 'World Health Organization. WHO global air quality guidelines: particulate matter, ozone, nitrogen dioxide, sulfur dioxide and carbon monoxide. Geneva: WHO; 2021.',
    who_hap2014: 'World Health Organization. WHO guidelines for indoor air quality: household fuel combustion. Geneva: WHO; 2014.',
    who_dhi2019: 'World Health Organization. WHO guideline: recommendations on digital interventions for health system strengthening. Geneva: WHO; 2019.',
    nfhs5: 'International Institute for Population Sciences (IIPS) and ICF. National Family Health Survey (NFHS-5), 2019-21: India. Mumbai: IIPS; 2021.',
    nfsa2013: 'Government of India. National Food Security Act, 2013.',
    pmjay: 'National Health Authority. Ayushman Bharat Pradhan Mantri Jan Arogya Yojana (AB PM-JAY). https://nha.gov.in',
    poshan: 'Ministry of Women and Child Development. Mission Saksham Anganwadi and Poshan 2.0: programme guidelines; Poshan Tracker. https://wcd.gov.in',
    fssai2011: 'Food Safety and Standards Authority of India. Food Safety and Standards (Licensing and Registration of Food Businesses) Regulations, 2011, Schedule 4: general hygienic and sanitary practices.',
    who_5keys2006: 'World Health Organization. Five keys to safer food manual. Geneva: WHO; 2006.',
    uip2017: 'MoHFW. Immunization Handbook for Medical Officers. New Delhi: MoHFW; 2017 (and current National Immunization Schedule).',
    ia2030: 'World Health Organization. Immunization Agenda 2030: a global strategy to leave no one behind. Geneva: WHO; 2020.',
    who_mgrs2006: 'WHO Multicentre Growth Reference Study Group. WHO Child Growth Standards: length/height-for-age, weight-for-age, weight-for-length, weight-for-height and body mass index-for-age: methods and development. Geneva: WHO; 2006.',
    who_sam2013: 'World Health Organization. Guideline: updates on the management of severe acute malnutrition in infants and children. Geneva: WHO; 2013.',
    rbsk2013: 'MoHFW. Rashtriya Bal Swasthya Karyakram (RBSK): operational guidelines. New Delhi: MoHFW; 2013.',
    anc_mohfw2010: 'MoHFW. Guidelines for Antenatal Care and Skilled Attendance at Birth by ANMs/LHVs/SNs. New Delhi: MoHFW; 2010.',
    who_anc2016: 'World Health Organization. WHO recommendations on antenatal care for a positive pregnancy experience. Geneva: WHO; 2016.',
    hbnc2014: 'MoHFW. Home Based Newborn Care: operational guidelines (revised). New Delhi: MoHFW; 2014.',
    npncd2016: 'MoHFW. Operational guidelines: prevention, screening and control of common non-communicable diseases (hypertension, diabetes and common cancers). New Delhi: MoHFW; 2016 (NP-NCD).',
    who_hhgl2018: 'World Health Organization. WHO Housing and health guidelines. Geneva: WHO; 2018.',
    unhabitat2004: 'UN-Habitat. Urban Indicators Guidelines: monitoring the Habitat Agenda and the Millennium Development Goals. Nairobi: UN-Habitat; 2004 (sufficient living area: no more than 3 people per room).',
    who_damp2009: 'World Health Organization. WHO guidelines for indoor air quality: dampness and mould. Copenhagen: WHO Regional Office for Europe; 2009.',
    gats2017: 'Tata Institute of Social Sciences and MoHFW. Global Adult Tobacco Survey (GATS 2), India 2016-17. New Delhi: MoHFW; 2018.',
    dpdp2023: 'Government of India. The Digital Personal Data Protection Act, 2023 (No. 22 of 2023).',
    icmr2017: 'Indian Council of Medical Research. National Ethical Guidelines for Biomedical and Health Research Involving Human Participants. New Delhi: ICMR; 2017.',
    cpcb_noise2000: 'Ministry of Environment and Forests, Government of India. The Noise Pollution (Regulation and Control) Rules, 2000, Schedule: ambient air quality standards in respect of noise.',
    who_noise2018: 'World Health Organization Regional Office for Europe. Environmental Noise Guidelines for the European Region. Copenhagen: WHO; 2018.',
    naaqs2009: 'Central Pollution Control Board. National Ambient Air Quality Standards. Notification G.S.R. 826(E), 18 November 2009.',
    noaa_hi: 'Rothfusz LP. The heat index equation. NWS Southern Region Technical Attachment SR 90-23. Fort Worth: National Weather Service; 1990. Risk bands: https://www.weather.gov/ama/heatindex',
    ndma2019: 'National Disaster Management Authority. National Guidelines for Preparation of Action Plan: Prevention and Management of Heat Wave. New Delhi: NDMA; 2019. https://ndma.gov.in/sites/default/files/PDF/Guidelines/heatwaveguidelines.pdf',
    curtis2003: 'Curtis V, Cairncross S. Effect of washing hands with soap on diarrhoea risk in the community: a systematic review. Lancet Infect Dis. 2003;3(5):275-281.',
    mddw2016: 'FAO and FHI 360. Minimum Dietary Diversity for Women: a guide for measurement. Rome: FAO; 2016.',
    iycf2021: 'WHO and UNICEF. Indicators for assessing infant and young child feeding practices: definitions and measurement methods. Geneva: WHO; 2021.',
    ampm2008: 'Moshfegh AJ, Rhodes DG, Baer DJ, et al. The US Department of Agriculture Automated Multiple-Pass Method reduces bias in the collection of energy intakes. Am J Clin Nutr. 2008;88(2):324-332.',
    nin2024: 'ICMR-National Institute of Nutrition. Dietary Guidelines for Indians. Hyderabad: ICMR-NIN; 2024.',
    cbac: 'MoHFW, NP-NCD. Community Based Assessment Checklist (CBAC) for early detection of NCDs, Part A risk score (used by ASHAs for people aged 30 and over).',
    hdds2006: 'Swindale A, Bilinsky P. Household Dietary Diversity Score (HDDS) for measurement of household food access: indicator guide (v.2). Washington DC: FANTA; 2006.',
    who_salt2012: 'World Health Organization. Guideline: sodium intake for adults and children. Geneva: WHO; 2012.',
    who_sugar2015: 'World Health Organization. Guideline: sugars intake for adults and children. Geneva: WHO; 2015.',
    fssai_oil: 'Food Safety and Standards Authority of India. Food Safety and Standards (Prohibition and Restrictions on Sales) Regulations 2011, reg. 2.3.15: used cooking oil with Total Polar Compounds over 25% shall not be used; trans fat in oils and fats limited to 2% from January 2022. https://fssai.gov.in',
    verdonschot2014: 'Verdonschot PFM, Besse-Lototskaya AA. Flight distance of mosquitoes (Culicidae): a metadata analysis to support the management of barrier zones around rewetted and newly constructed wetlands. Limnologica. 2014;45:69-79.',
    osh2020: 'The Occupational Safety, Health and Working Conditions Code, 2020 (Act No. 37 of 2020). Gazette of India, 29 September 2020; in force from 21 November 2025. https://prsindia.org',
    osh_rules2026: 'Ministry of Labour and Employment. Occupational Safety, Health and Working Conditions (Central) Rules, 2026. G.S.R. 345(E), 8 May 2026 (apply where the Centre is the appropriate government: mines, docks and others; factories and most workplaces follow state rules).',
    css2020: 'The Code on Social Security, 2020 (Act No. 36 of 2020): employees\' compensation for injury and occupational disease.',
    esi1948: 'The Employees\' State Insurance Act, 1948 (now within the Code on Social Security, 2020): medical care and benefits for insured workers through ESI dispensaries and hospitals.',
    ilo_osh2001: 'International Labour Office. Guidelines on occupational safety and health management systems (ILO-OSH 2001). Geneva: ILO; 2001.',
    ilo_cxr2022: 'International Labour Office. Guidelines for the use of the ILO International Classification of Radiographs of Pneumoconioses. Revised edition 2022. Geneva: ILO; 2022.',
    ilo_heat2019: 'International Labour Office. Working on a warmer planet: the impact of heat stress on labour productivity and decent work. Geneva: ILO; 2019.',
    blanc2019: 'Blanc PD, Annesi-Maesano I, Balmes JR, et al. The occupational burden of nonmalignant respiratory diseases: an official American Thoracic Society and European Respiratory Society statement. Am J Respir Crit Care Med. 2019;199(11):1312-1334.',
    who_hearing2021: 'World Health Organization. World report on hearing. Geneva: WHO; 2021.',
    who_lead2021: 'World Health Organization. WHO guideline for the clinical management of exposure to lead. Geneva: WHO; 2021.',
    who_pesticide2014: 'FAO and WHO. The International Code of Conduct on Pesticide Management. Rome: FAO; 2014.',
    insecticides1971: 'The Insecticides Rules, 1971, rule 37: medical examination (including cholinesterase) of workers manufacturing or handling insecticides.',
    cl1986: 'The Child and Adolescent Labour (Prohibition and Regulation) Act, 1986 (amended 2016). Childline 1098.',
    who_vccs2018: 'World Health Organization. Vaccination Coverage Cluster Surveys: Reference Manual. Geneva: WHO; 2018.',
    sage2015: 'MacDonald NE; SAGE Working Group on Vaccine Hesitancy. Vaccine hesitancy: definition, scope and determinants. Vaccine. 2015;33(34):4161-4164.',
    mohfw_coldchain2016: 'MoHFW. Handbook for Vaccine and Cold Chain Handlers. 2nd ed. New Delhi: MoHFW; 2016.',
    mohfw_aefi2015: 'MoHFW. Adverse Events Following Immunization (AEFI): Surveillance and Response Operational Guidelines. New Delhi: MoHFW; 2015.',
    who_anthrax2008: 'World Health Organization, FAO, OIE. Anthrax in humans and animals. 4th ed. Geneva: WHO; 2008.',
    dahd_ai2021: 'Department of Animal Husbandry and Dairying, Government of India. Action Plan for Prevention, Control and Containment of Avian Influenza (revised 2021): 1 km infected zone, 10 km surveillance zone.',
    nadcp2019: 'Department of Animal Husbandry and Dairying, Government of India. National Animal Disease Control Programme (NADCP) for Foot and Mouth Disease and Brucellosis, 2019.',
    napre2021: 'MoHFW and Ministry of Fisheries, Animal Husbandry and Dairying, Government of India. National Action Plan for Dog Mediated Rabies Elimination from India by 2030 (NAPRE), 2021.',
    abc2023: 'Ministry of Fisheries, Animal Husbandry and Dairying, Government of India. Animal Birth Control Rules, 2023 (Prevention of Cruelty to Animals Act, 1960).',
    fssai_meat: 'Food Safety and Standards Authority of India. FSS (Licensing and Registration of Food Businesses) Regulations 2011, Schedule 4, Part IV: hygienic and sanitary practices for slaughter houses and meat processing.',
    fssai_prs2011: 'Food Safety and Standards Authority of India. FSS (Prohibition and Restrictions on Sales) Regulations 2011, reg. 2.3.5: sale of fruit artificially ripened with calcium carbide (acetylene gas) is prohibited.',
    npci_upi: 'National Payments Corporation of India. UPI Linking Specifications (upi://pay deep link and QR format). https://www.npci.org.in',
    ifct2017: 'Longvah T, Ananthan R, Bhaskarachary K, Venkaiah K. Indian Food Composition Tables 2017. Hyderabad: ICMR-National Institute of Nutrition; 2017.',
    icmr_rda2020: 'ICMR-National Institute of Nutrition. Nutrient Requirements for Indians: Recommended Dietary Allowances and Estimated Average Requirements. Hyderabad: ICMR-NIN; 2020.',
    fao_flw2019: 'FAO. The State of Food and Agriculture 2019: Moving forward on food loss and waste reduction. Rome: FAO; 2019.',
    boushey2017: 'Boushey CJ, Spoden M, Zhu FM, Delp EJ, Kerr DA. New mobile methods for dietary assessment: review of image-assisted and image-based dietary assessment methods. Proc Nutr Soc. 2017;76(3):283-294.',
    abdm: 'National Health Authority. Ayushman Bharat Digital Mission (ABDM): ABHA number and health records linking. https://abdm.gov.in',
    rch_portal: 'MoHFW. Reproductive and Child Health (RCH) portal and the Mother and Child Protection (MCP) card. https://rch.nhm.gov.in',
    udise: 'Ministry of Education. UDISE+ (Unified District Information System for Education Plus) and the Permanent Education Number (PEN). https://udiseplus.gov.in',
    eshram2021: 'Ministry of Labour and Employment. e-Shram: national database of unorganised workers (2021). https://eshram.gov.in',
    fdsi2015: 'National Health Mission, MoHFW. Operational Guidelines for the Free Drugs Service Initiative. New Delhi: MoHFW; 2015 (with the Drugs and Vaccines Distribution Management System, DVDMS).',
    logistics2011: 'USAID | DELIVER PROJECT. The Logistics Handbook: A Practical Guide for the Supply Chain Management of Health Commodities. 2nd ed. Arlington, VA: USAID; 2011.',
    ndd: 'MoHFW. National Deworming Day: operational guidelines (biannual albendazole for children and adolescents 1-19 years).',
    wilson1968: 'Wilson JMG, Jungner G. Principles and practice of screening for disease. Public Health Papers No. 34. Geneva: WHO; 1968.',
    npncd_og2023: 'MoHFW. Operational Guidelines: National Programme for Prevention and Control of Non-Communicable Diseases (2023-2030). New Delhi: MoHFW; 2023. (Population-based screening of people 30+ for hypertension, diabetes and oral, breast and cervical cancer.)',
    amb2018: 'MoHFW. Anemia Mukt Bharat: Intensified National Iron Plus Initiative, Operational Guidelines. New Delhi: MoHFW; 2018.',
    npcbvi: 'MoHFW. National Programme for Control of Blindness and Visual Impairment (NPCBVI): school eye screening, free spectacles and cataract surgery.',
    nlep: 'Central Leprosy Division, MoHFW. National Leprosy Eradication Programme: Leprosy Case Detection Campaign (LCDC) guidelines.',
    nphce2011: 'MoHFW. National Programme for Health Care of the Elderly (NPHCE): operational guidelines. New Delhi: MoHFW; 2011.',
    nscaem2023: 'MoHFW / Ministry of Tribal Affairs. National Sickle Cell Anaemia Elimination Mission (launched 2023): screening of people aged 0-40 years in affected tribal areas.',
    jjm_wq2021: 'Ministry of Jal Shakti. Drinking Water Quality Monitoring and Surveillance Framework (Jal Jeevan Mission), 2021: field test kits and H2S vials used by trained women in each village.',
    bradley2007: 'Bradley KA, DeBenedetti AF, Volk RJ, Williams EC, Frank D, Kivlahan DR. AUDIT-C as a brief screen for alcohol misuse in primary care. Alcohol Clin Exp Res. 2007;31(7):1208-1217. (Cut-offs: 4 or more in men, 3 or more in women.)',
    auditc1998: 'Bush K, Kivlahan DR, McDonell MB, Fihn SD, Bradley KA. The AUDIT alcohol consumption questions (AUDIT-C). Arch Intern Med. 1998;158(16):1789-1795.',
    audit2001: 'Babor TF, Higgins-Biddle JC, Saunders JB, Monteiro MG. AUDIT: the Alcohol Use Disorders Identification Test, guidelines for use in primary care. 2nd ed. Geneva: WHO; 2001.',
    assist2010: 'WHO ASSIST Working Group. The Alcohol, Smoking and Substance Involvement Screening Test (ASSIST): manual for use in primary care. Geneva: WHO; 2010.',
    phq2_2003: 'Kroenke K, Spitzer RL, Williams JB. The Patient Health Questionnaire-2: validity of a two-item depression screener. Med Care. 2003;41(11):1284-1292.',
    hsi1989: 'Heatherton TF, Kozlowski LT, Frecker RC, Rickert W, Robinson J. Measuring the heaviness of smoking. Br J Addict. 1989;84(7):791-799.',
    ntcp: 'MoHFW. National Tobacco Control Programme: tobacco cessation centres and the national quit-line (1800-112-356).',
    telemanas: 'MoHFW. Tele-MANAS: national tele-mental health programme, toll-free 14416.',
    ntep: 'Central TB Division, MoHFW. National Strategic Plan for Tuberculosis Elimination 2017-2025 and NTEP technical and operational guidelines (presumptive TB: cough 2 weeks or more).'
  };

  const ALL = {GRID, ENV, HOUSE, FAMILY, PERSON, CASE, FACILITY};
  return {YN, RELATIONS, GRID, ENV, HOUSE, FAMILY, PERSON, CASE, FACILITY, PLACE_TYPES, REFS, ALL, hasChecks};
});
