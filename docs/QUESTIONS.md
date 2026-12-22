# CareGrid questions: why each one is asked

Generated from `www/js/questions.js` by `npm run docs`. Do not edit by hand: change the question file and run the script again.
The same reasons appear in the app under the ⓘ button next to each question.

**How the forms stay short.** Only *vital* questions are on the main form; the rest sit under "More details".
Questions appear only when they apply (for example, pregnancy only for women aged 15-49).
Numbers, GPS and answers shared by neighbouring houses are prefilled and marked "check".
Tick lists ask only for what is wrong, with one tap for "None" (the rule used in the CRHA follow-up form).

## 1. Grid set-up

Filled once per grid by the supervisor or field staff.

| Question | Shown | Prefill | Why it is asked (public-health relevance) | Refs |
|---|---|---|---|---|
| Grid code | Vital |  | A short fixed code lets every household, case and visit be counted by grid, the same way a demographic surveillance site (HDSS) divides its area into small fixed units. | [1][2] |
| Village | Vital |  | Links the grid to the village used by the ASHA, ANM and the sub-centre register. | [4] |
| Village code (2 letters) | Vital |  | First part of every HDSS person number, so a person keeps the same ID across visits and programmes. | [1] |
| Ward | Vital |  | Second part of the HDSS number; matches the ASHA's ward list. | [1] |
| Households planned in this grid | Vital |  | 50-100 households is about one ASHA-sized population block (about 1 ASHA per 1,000 people), small enough to visit every house in a cycle and large enough to see clusters. | [3][4] |
| Field staff responsible | Vital |  | Each grid has one named field staff member, so nothing falls between people and the visit list can be made per person. | [3] |
| Grid volunteer: name | Vital |  | A volunteer living in the grid reports fevers, deaths, dog bites and breeding sites between staff visits (community-based surveillance). | [7][5] |
| Grid volunteer: phone | Vital |  | For quick reporting and reminders. | [5] |
| Tribal / high sickle-cell prevalence area | Vital |  | Turns on sickle-cell screening (age 0-40) under the National Sickle Cell Anaemia Elimination Mission. | [109] |
| Grid centre (GPS) | Vital |  | Used to draw the map, find the nearest facilities and order the day's walk. | [6] |

## 2. Grid environment profile

Once a year and after the monsoon, walking the grid with the volunteer.

| Question | Shown | Prefill | Why it is asked (public-health relevance) | Refs |
|---|---|---|---|---|
| People living in the grid (approx.) | Vital |  | The denominator for every rate (cases per 1,000, coverage %). | [1] |
| Stray dogs (count) | Vital |  | Dogs cause about 97% of human rabies in India. A dog count gives the denominator for dog vaccination and sterilisation (ABC) and flags grids for bite follow-up. | [8][16] |
| Pet dogs (count) | Vital |  | Pet dogs need rabies vaccination too; 70% dog vaccination coverage interrupts transmission. | [16] |
| Dog vaccination drive in the last year | Vital |  | Tells whether mass dog vaccination has reached the grid. | [8] |
| Ponds / tanks / lakes | Vital |  | Water bodies breed Anopheles and Culex mosquitoes (malaria, filaria, JE) and can spread water-borne disease and leptospirosis. | [17][18][21] |
| Open wells | Vital |  | Open wells breed Anopheles stephensi (urban malaria) and Aedes, and are easily contaminated. | [17][23] |
| Canal / river / irrigation channel within 500 m | Vital |  | Irrigation and slow streams raise malaria and JE risk and flood risk. | [18][22] |
| Paddy fields next to houses | Vital |  | Paddy fields breed Culex tritaeniorhynchus, the main JE vector. | [22] |
| Waterlogging / flooding in monsoon | Vital |  | Flooding brings diarrhoea, leptospirosis and mosquito surges; such grids need pre-monsoon action. | [21][7] |
| Open drains (approx. length in metres) | Vital |  | Open, blocked drains breed Culex and contaminate pipes; length is used to plan cleaning. | [25][17] |
| Households with piped water (%) | Vital |  | Piped water on premises is the top rung of the WHO/UNICEF drinking-water ladder (Jal Jeevan Mission target). | [24][23] |
| Open defecation still seen | Vital |  | Open defecation drives diarrhoea, worms and stunting. | [25][24] |
| Door-to-door garbage collection | Vital |  | Uncollected waste holds rain water (Aedes breeding) and feeds rats and stray dogs. | [25][19] |
| Construction sites | Vital |  | Curing tanks and debris are common Aedes breeding sites. | [19][17] |
| Tyre / scrap / junk shops | Vital |  | Discarded tyres and scrap are classic Aedes breeding containers. | [19][20] |
| Pigs kept (count) | Vital |  | Pigs are amplifying hosts of Japanese encephalitis virus. | [22] |
| Cattle / buffaloes (count) | Vital |  | Cattle sheds attract mosquitoes, and animals share diseases with people (One Health). | [26] |
| Backyard poultry | Vital |  | Relevant for avian influenza alerts and zoonotic surveillance. | [26] |
| Rats / rodents a problem | Vital |  | Rats spread leptospirosis and scrub typhus mites, and plague in some areas. | [21][26] |
| Industry / brick kiln / quarry nearby | Vital |  | Dust and smoke harm lungs; workers need occupational health screening. | [27] |
| All-weather road to the PHC | Vital |  | Decides how fast a referral or ambulance can reach the grid. | [4] |
| Ambulance (108) arrival time, minutes | Vital |  | Long ambulance times raise maternal and newborn deaths; such grids need birth-preparedness plans. | [4][41] |
| Mobile data in the grid | Vital |  | Tells when the app can upload; grids with no data upload at the centre. | [29] |

## 3. House (building and housing environment)

At the first visit; at revisits one tap "No change" or edit what changed.

| Question | Shown | Prefill | Why it is asked (public-health relevance) | Refs |
|---|---|---|---|---|
| House number | Vital | next number | Third part of the HDSS number; fixes the house on the grid register. | [1] |
| House location (GPS) | Vital | GPS taken when the form opens | Lets the app map cases, find clusters within 100 m and plan the walking order. | [6][19] |
| House type | Vital | copied from the last house in the grid (marked "check") | Kutcha houses are a marker of poverty and of higher vector-borne and respiratory disease. | [30][45] |
| Living area (sq ft, approx.) | Vital |  | Floor area per person shows crowding, which spreads TB, ARI and skin infections. | [45][46] |
| Rooms used for sleeping | Vital |  | More than 3 people per room is overcrowding (UN-Habitat); crowding is a strong risk for TB and meningitis. | [46][45][119] |
| Main drinking-water source | Vital | copied from the last house in the grid (marked "check") | Unimproved water sources are linked to diarrhoea, typhoid, hepatitis A/E and cholera. | [24][23] |
| Time to fetch drinking water, round trip with queue (minutes) | Vital, when water is not piped into the house |  | JMP: an improved source more than 30 minutes away (round trip with queuing) is only a "limited" service. Long carrying falls on women and girls and means less water for hygiene. | [24] |
| Distance to the drinking-water source (metres) | More details, when water is not piped into the house |  | Distance makes a map layer of water access; the app also works it out from the GPS of the mapped water source. | [24][6] |
| Toilet | Vital | copied from the last house in the grid (marked "check") | Sanitation reduces diarrhoea, worms and stunting (SBM-G ODF Plus). | [25][24] |
| Waste water from the house goes to | Vital | copied from the last house in the grid (marked "check") | Waste water collecting near the house breeds Culex mosquitoes and flies. | [25][17] |
| Cooking fuel | Vital | copied from the last house in the grid (marked "check") | Solid-fuel smoke causes pneumonia in children and COPD in women. | [28][30] |
| Water containers checked (wet) | Vital |  | Wet containers checked. With the positive count this gives the Aedes House, Container and Breteau indices. | [20][19][17] |
| Containers with larvae | Vital, only if wet containers were checked |  | Any larvae means the house is positive (House Index). Containers with larvae per 100 houses is the Breteau Index. | [20][17] |
| Kitchen | More details | copied from the last house in the grid (marked "check") | Cooking inside the living room with solid fuel multiplies smoke exposure. | [28] |
| Windows on two sides (cross-ventilation) | More details |  | Ventilation lowers indoor smoke and airborne TB transmission. | [45][28] |
| Roof | More details | copied from the last house in the grid (marked "check") | Metal and asbestos roofs make houses very hot (heat illness); thatch shelters vectors. | [45] |
| Floor | More details | copied from the last house in the grid (marked "check") | Mud floors are linked to worms and to sand-fly (kala-azar) breeding. | [45][30] |
| Damp walls / mould | More details |  | Dampness and mould worsen asthma and respiratory infections. | [47] |
| Electricity | More details | copied from the last house in the grid (marked "check") | Needed for fans in heat waves, refrigeration and charging phones. | [45] |
| Water treated at home | More details |  | Home treatment reduces diarrhoea when the source is unsafe. | [23] |
| Stored water covered | More details |  | Uncovered stored water is the main Aedes breeding site in Indian homes. | [19][17] |
| Hand-washing place with soap and water | More details |  | Basic hygiene service (JMP); hand-washing with soap cuts diarrhoea and ARI. | [24] |
| Household garbage | More details | copied from the last house in the grid (marked "check") | Garbage in the open holds rain water and feeds rats and dogs; burning pollutes the air. | [25][27] |
| Bed net / repellent used last night | More details |  | Personal protection against malaria, dengue and JE. | [17][18] |
| Anyone smokes inside the house | More details |  | Second-hand smoke harms children and pregnant women. | [48] |
| Animals kept at the house | More details |  | Animals near people raise zoonotic risk (JE from pigs, rabies, brucellosis). | [26][22] |
| Pet dogs | More details, only if dogs are kept |  | Counts owned dogs for rabies vaccination planning. | [8] |
| Pet dogs vaccinated against rabies (this year) | More details, only if dogs are kept |  | Owned-dog vaccination coverage (70% interrupts transmission). | [16] |

## 4. Family

One family = one kitchen / ration card. A house can have several.

| Question | Shown | Prefill | Why it is asked (public-health relevance) | Refs |
|---|---|---|---|---|
| Head of family | Vital |  | Helps find the family again and match records across programmes. | [1] |
| Phone | Vital |  | For reminders and follow-up calls; copied to each member. | [29] |
| Family agrees to keep their health record | Vital |  | Informed consent before collecting personal health data (DPDP Act 2023; ICMR ethics guidelines). If No, only the house environment is kept. | [49][50] |
| Ration card (NFSA) | Vital |  | Access to subsidised food under the National Food Security Act; also a poverty marker. | [31] |
| Ayushman Bharat (PM-JAY) card | Vital |  | Health-insurance cover; helps choose a referral hospital that is free for the family. | [32] |
| Main income of the family | More details |  | Occupation shows exposures (pesticides, leptospirosis, heat) and economic risk. | [21][30] |
| Someone migrates for work part of the year | More details |  | Migrant members miss vaccines and TB/NCD follow-up and may bring infections back. | [119][36] |

## 5. Person

Asked once. Questions appear only for the ages and sexes they apply to.

| Question | Shown | Prefill | Why it is asked (public-health relevance) | Refs |
|---|---|---|---|---|
| Name | Vital |  | Asked once here; later forms never ask again (CRHA rule). | [1] |
| Relation to head | Vital |  | Builds the family tree and fills sex automatically. | [1] |
| Sex | Vital | from relation | Last part of the HDSS number; needed for growth z-scores and for which questions apply. | [1][38] |
| Date of birth (or age in years) | Vital |  | Age decides vaccines due, growth z-scores, measuring position, pregnancy and NCD questions. | [36][38][44] |
| Person number in house | Vital | next number | Fourth part of the HDSS number. | [1] |
| Pregnant now | Vital, women 15-49 years |  | Every pregnancy must be registered early for ANC. | [41][42] |
| Last menstrual period (LMP) | Vital, if pregnant |  | Sets the expected date of delivery and the ANC schedule (first visit within 12 weeks, at least 4 visits). | [41][42] |
| Gave birth in the last 6 weeks: date | Vital, women 15-49 not pregnant now |  | Starts home-based newborn and postnatal visits (days 1, 3, 7, 14, 21, 28, 42). | [43] |
| Long-term illness (tick, or None) | Vital, 18 years and older |  | People with hypertension, diabetes, TB and similar need monthly follow-up and drug refills. CBAC screening starts at 30. | [44][119] |
| Vaccines (card seen?) | Vital, children under 7 |  | Finds due, overdue and zero-dose children for the next session. | [36][37] |
| Weight, height, MUAC | Vital, children under 5 |  | WHO z-scores show wasting, underweight and stunting; MUAC under 11.5 cm is severe acute malnutrition. | [38][39][40] |
| Own phone | More details | copied from the family | For reminders and follow-up. | [29] |
| RCH ID / MCP card number | More details |  | Links this record to the RCH portal and the MCP card, so the ANM and the app track the same pregnancy and child. Only with consent. | [97] |
| ABHA number (if the person has one) | More details |  | Ayushman Bharat health ID: lets facility records be linked later, with consent. Never store Aadhaar numbers. | [96] |
| School PEN / UDISE+ student ID | More details |  | Matches the child with school health (RBSK) records without relying on spelling of names. | [98] |
| e-Shram UAN | More details |  | Unorganised workers registered on e-Shram can get scheme benefits; links worker health records. | [99] |
| ESI insurance number | More details |  | ESI gives free treatment and compensation for work-related disease; the number links ESI care. | [70] |
| Uses tobacco (smoke or chew) | More details, 15 years and older |  | Tobacco is the leading preventable cause of cancer and heart disease; part of CBAC. | [48][44] |
| Disability | More details |  | Disabled people need home visits and certificates for benefits. | [40] |

## 6. Illness report (surveillance)

Whenever a case is found or reported by the volunteer.

| Question | Shown | Prefill | Why it is asked (public-health relevance) | Refs |
|---|---|---|---|---|
| What is the illness (symptom group) | Vital |  | Syndromic (S-form) reporting picks up outbreaks before lab results; case definitions follow IDSP. | [7] |
| Date illness started | Vital |  | Onset dates make the epidemic curve and decide if cases are a cluster (same 7 days). | [7] |
| Lab result (if known) | Vital |  | Confirmed dengue, malaria or cholera triggers specific action (L-form). | [7][19] |
| Referred to | Vital |  | So the referral can be followed up and closed. | [4] |
| Outcome | Vital |  | Deaths and admissions raise the alert level. | [7] |

## 7. Health facility

Shared across grids.

| Question | Shown | Prefill | Why it is asked (public-health relevance) | Refs |
|---|---|---|---|---|
| Level | Vital |  | Indian Public Health Standards set which services each level must give; referral goes up the levels. | [4] |
| Services available | Vital |  | The app suggests the nearest facility that actually has the service needed (e.g. anti-rabies vaccine, NAAT). | [4] |
| Location (GPS) | Vital |  | For distance from each grid and the referral map. | [6] |

## 8. Places mapped in each grid

Each place has a few questions and a tick list of problems (tick only what is wrong).

### 🦟 Mosquito breeding site

Finding and removing breeding sites (source reduction) is the main way to prevent dengue, chikungunya, malaria and JE. [19][20][17]

| Question | Shown | Prefill | Why it is asked (public-health relevance) | Refs |
|---|---|---|---|---|
| What kind of site | Vital |  | Different sites hold different mosquitoes: clean containers Aedes, pools and wells Anopheles, dirty water Culex. | [19][17] |
| Larvae found | Vital |  | The larva type tells which disease is at risk and which action to take. | [17][20] |
| Wet containers / water spots checked here | Vital |  | Denominator for the container index of this site. | [20][19] |
| With larvae or pupae | Vital |  | More positive containers = more adult mosquitoes in a week; raises the site weight on the risk map. | [20] |
| Stage seen | Vital |  | Pupae mean adults will emerge within a day or two: act today. | [19] |
| Is the water there all year? | Vital |  | Permanent water needs fish or regular larvicide; temporary water can be removed. | [18][17] |
| Action taken today | Vital |  | Records the integrated vector management action so the site is rechecked in 7 days. | [18][17] |

### 〰️ Drain

Blocked and stagnant drains breed Culex mosquitoes and can contaminate drinking-water pipes. [25][17][23]

| Question | Shown | Prefill | Why it is asked (public-health relevance) | Refs |
|---|---|---|---|---|
| Drain type | Vital |  | Unlined open drains hold water longer. | [25] |
| Water flow | Vital |  | Blocked or overflowing drains need a cleaning request. | [25] |

Problems to tick: Stagnant water; Garbage dumped in drain; Overflowing onto road / houses; Larvae seen; Drinking-water pipe crosses drain.

### 🚰 Drinking water source

Unsafe shared water sources cause outbreaks of diarrhoea, cholera, typhoid and hepatitis. [23][24][7]

| Question | Shown | Prefill | Why it is asked (public-health relevance) | Refs |
|---|---|---|---|---|
| Source | Vital |  | Source type sets the risk level. | [24] |
| Residual chlorine (OT test) | Vital |  | At least 0.2 mg/L free chlorine at the point of delivery shows the water is disinfected. | [23] |
| Households using it | Vital |  | How many people are at risk if it is contaminated. | [23] |

Problems to tick: Not chlorinated; Leaking pipe near drain; Water pooling around (no platform); Open / uncovered; Last lab test failed.

### 🍲 Hotel / eatery / food stall

Eateries can spread typhoid, hepatitis A/E, cholera and food poisoning to many people at once. [34][35]

| Question | Shown | Prefill | Why it is asked (public-health relevance) | Refs |
|---|---|---|---|---|
| Type | Vital |  | Street food and messes need different checks. | [34] |
| Food handlers | Vital |  | Food handlers need a yearly medical fitness check (FSSAI Schedule 4). | [34] |
| FSSAI licence / registration | Vital |  | All food businesses must be registered or licensed with FSSAI. | [34] |

Problems to tick: Food handlers without health check; Uncovered food / flies; Unsafe water used; No hand-washing place; Waste not disposed safely; Stale or spoiled food seen.

### 🛒 Market

Markets gather people, food, animals and waste: a hotspot for food-borne, zoonotic and vector-borne disease. [34][25][26]

| Question | Shown | Prefill | Why it is asked (public-health relevance) | Refs |
|---|---|---|---|---|
| Type | Vital |  | Meat and fish markets carry zoonotic and food-safety risks. | [26] |
| Market days | Vital |  | Health camps and IEC can be planned on market days. | [5] |

Problems to tick: Garbage piling up; Stagnant water / poor drainage; Meat or fish sold uncovered; No toilet nearby; No safe drinking water.

### 🌾 Food source

Shows whether families can get enough nutritious food: ration shop, Anganwadi meals and markets. [31][33][30]

| Question | Shown | Prefill | Why it is asked (public-health relevance) | Refs |
|---|---|---|---|---|
| Type | Vital |  | Maps the public food-security network. | [31][33] |
| Availability | Vital |  | Irregular supply leads to food insecurity and undernutrition. | [31] |
| Fortified rice / double-fortified salt | Vital |  | Fortified rice and salt reduce anaemia and iodine deficiency. | [33] |

Problems to tick: Stock-out in the last month; Stored on floor / pests seen; Expired items seen; Far for most households (> 1 km).

### 🗑️ Garbage dump

Garbage holds rain water for Aedes, feeds rats and stray dogs, and burning it pollutes the air. [25][19]

| Question | Shown | Prefill | Why it is asked (public-health relevance) | Refs |
|---|---|---|---|---|
| Type | Vital |  | Open dumps and burning are the worst. | [25][27] |

Problems to tick: Not cleared for more than a week; Burning; Near a water source; Rats / stray animals.

### 🐄 Animal shed

Animals near houses share diseases with people (JE from pigs, brucellosis, leptospirosis). [26][22]

| Question | Shown | Prefill | Why it is asked (public-health relevance) | Refs |
|---|---|---|---|---|
| Animals | Vital |  | Pigs amplify JE virus; poultry matter for bird flu alerts. | [22][26] |

Problems to tick: Less than 50 m from houses; Dung pit / stagnant water; Sick or dead animals reported.

### 🏫 School

Schools are where RBSK screening and WASH-in-schools reach children 6-18 years. [40][24]

| Question | Shown | Prefill | Why it is asked (public-health relevance) | Refs |
|---|---|---|---|---|
| Students | Vital |  | Denominator for school screening. | [40] |
| RBSK team visit this year | Vital |  | RBSK teams should screen school children once a year. | [40] |

Problems to tick: No safe drinking water; Toilets not usable; No hand-washing with soap; Mid-day meal kitchen unhygienic.

### 👶 Anganwadi centre

The Anganwadi is the hub for growth monitoring, take-home ration, pre-school and VHSND sessions. [33][40]

| Question | Shown | Prefill | Why it is asked (public-health relevance) | Refs |
|---|---|---|---|---|
| AWC code | Vital |  | Matches Poshan Tracker records. | [33] |
| Children enrolled (0-6 y) | Vital |  | Denominator for growth monitoring. | [33] |

Problems to tick: Weighing scale / height board missing; THR not given last month; No safe drinking water; Building unsafe.

### 🏭 Workplace

Workplaces carry occupational risks (dust, chemicals, heat) and are a place to screen adults. [27]

| Question | Shown | Prefill | Why it is asked (public-health relevance) | Refs |
|---|---|---|---|---|
| Type | Vital |  | Industry type tells the likely exposure. | [27] |
| Workers | Vital |  | How many people are exposed. | [27] |

Problems to tick: Dust / chemical exposure; No protective equipment; No drinking water / toilet; Child labour seen.

### 🛕 Gathering place

Places where people gather spread infections fast and are good places for health messages. [19][5]

| Question | Shown | Prefill | Why it is asked (public-health relevance) | Refs |
|---|---|---|---|---|
| Type | Vital |  | Helps plan IEC and camps. | [5] |

Problems to tick: Stagnant water / containers; Garbage; No toilet.

### 🏕 Health camp / outreach session

Camps screen many people in one day; linking each attendee to their own record means results reach the home visit and nothing is repeated. [44][40][5]

| Question | Shown | Prefill | Why it is asked (public-health relevance) | Refs |
|---|---|---|---|---|
| Kind of camp | Vital |  | The kind of camp sets which screenings and referrals to expect. | [44][40] |
| Camp date | Vital |  | Results are dated to the camp. | [5] |
| Organised by | Vital |  | Who to ask for missing results or referral slips. | [5] |

Problems to tick: No privacy for examination; No referral slips given; No safe drinking water.

### 📍 Other

Anything else of public-health interest. [6]

| Question | Shown | Prefill | Why it is asked (public-health relevance) | Refs |
|---|---|---|---|---|
| What is it | Vital |  | Describe it so others understand. | [6] |

## References

Check for newer editions before use.

1. INDEPTH Network. Population and Health in Developing Countries. Vol 1: Population, Health and Survival at INDEPTH Sites. Ottawa: IDRC; 2002.
2. Sankoh O, Byass P. The INDEPTH Network: filling vital gaps in global epidemiology. Int J Epidemiol. 2012;41(3):579-588.
3. Ministry of Health and Family Welfare (MoHFW), Government of India. ASHA guidelines and induction modules, National Health Mission. https://nhm.gov.in
4. MoHFW. Indian Public Health Standards (IPHS) 2022 (Sub-centre/AAM, PHC, CHC, Sub-district and District hospitals). https://nhm.gov.in
5. World Health Organization. Early detection, assessment and response to acute public health events: implementation of early warning and response with a focus on event-based surveillance. Geneva: WHO; 2014.
6. World Health Organization. Public health mapping and GIS for health programmes (WHO GIS Centre for Health). https://www.who.int/data/gis
7. National Centre for Disease Control (NCDC), MoHFW. Integrated Disease Surveillance Programme (IDSP): case definitions and S/P/L reporting formats; Integrated Health Information Platform (IHIP). https://idsp.mohfw.gov.in
8. NCDC, MoHFW. National Guidelines for Rabies Prophylaxis, 2019 (National Rabies Control Programme).
9. Ministry of Health and Family Welfare, Government of India. Standard Treatment Guidelines: Management of Snake Bite. New Delhi: MoHFW; 2017.
10. National Centre for Disease Control, MoHFW. National Action Plan for Prevention and Control of Snakebite Envenoming (NAPSE). New Delhi: NCDC; 2024.
11. WHO Regional Office for South-East Asia. Guidelines for the management of snakebites. 2nd ed. New Delhi: WHO SEARO; 2016.
12. Kumar CM, Prasad SVN. Echocardiologic evaluation and follow-up of cardiovascular complications in children with scorpion sting in coastal South India. Indian J Crit Care Med. 2015;19(1):42-46.
13. Bawaskar HS, Bawaskar PH. Efficacy and safety of scorpion antivenom plus prazosin compared with prazosin alone for venomous scorpion (Mesobuthus tamulus) sting: randomised open label clinical trial. BMJ. 2011;342:c7136.
14. Cardona V, Ansotegui IJ, Ebisawa M, et al. World Allergy Organization anaphylaxis guidance 2020. World Allergy Organ J. 2020;13(10):100472.
15. Ministry of Environment, Forest and Climate Change, Government of India. National Human-Wildlife Conflict Mitigation Strategy and Action Plan of India (2021-26). New Delhi: MoEFCC; 2021.
16. World Health Organization. WHO Expert Consultation on Rabies: third report. WHO Technical Report Series 1012. Geneva: WHO; 2018.
17. National Center for Vector Borne Diseases Control (NCVBDC, formerly NVBDCP), MoHFW. Guidelines on dengue, chikungunya, malaria, lymphatic filariasis and JE prevention and entomological surveillance. https://ncvbdc.mohfw.gov.in
18. World Health Organization. Global Vector Control Response 2017-2030. Geneva: WHO; 2017.
19. World Health Organization & TDR. Dengue: guidelines for diagnosis, treatment, prevention and control. Geneva: WHO; 2009.
20. Focks DA. A review of entomological sampling methods and indicators for dengue vectors. Geneva: WHO/TDR; 2004 (TDR/IDE/Den/03.1).
21. World Health Organization. Human leptospirosis: guidance for diagnosis, surveillance and control. Geneva: WHO; 2003.
22. World Health Organization. Japanese encephalitis vaccines: WHO position paper, February 2015. Wkly Epidemiol Rec. 2015;90(9):69-87.
23. World Health Organization. Guidelines for drinking-water quality: fourth edition incorporating the first and second addenda. Geneva: WHO; 2022.
24. WHO/UNICEF Joint Monitoring Programme for Water Supply, Sanitation and Hygiene (JMP). Service ladders for drinking water, sanitation and hygiene. https://washdata.org
25. Department of Drinking Water and Sanitation, Ministry of Jal Shakti. Swachh Bharat Mission (Grameen) Phase II operational guidelines (ODF Plus). 2020.
26. FAO, UNEP, WHO, WOAH. One Health Joint Plan of Action (2022-2026). Rome: FAO; 2022.
27. World Health Organization. WHO global air quality guidelines: particulate matter, ozone, nitrogen dioxide, sulfur dioxide and carbon monoxide. Geneva: WHO; 2021.
28. World Health Organization. WHO guidelines for indoor air quality: household fuel combustion. Geneva: WHO; 2014.
29. World Health Organization. WHO guideline: recommendations on digital interventions for health system strengthening. Geneva: WHO; 2019.
30. International Institute for Population Sciences (IIPS) and ICF. National Family Health Survey (NFHS-5), 2019-21: India. Mumbai: IIPS; 2021.
31. Government of India. National Food Security Act, 2013.
32. National Health Authority. Ayushman Bharat Pradhan Mantri Jan Arogya Yojana (AB PM-JAY). https://nha.gov.in
33. Ministry of Women and Child Development. Mission Saksham Anganwadi and Poshan 2.0: programme guidelines; Poshan Tracker. https://wcd.gov.in
34. Food Safety and Standards Authority of India. Food Safety and Standards (Licensing and Registration of Food Businesses) Regulations, 2011, Schedule 4: general hygienic and sanitary practices.
35. World Health Organization. Five keys to safer food manual. Geneva: WHO; 2006.
36. MoHFW. Immunization Handbook for Medical Officers. New Delhi: MoHFW; 2017 (and current National Immunization Schedule).
37. World Health Organization. Immunization Agenda 2030: a global strategy to leave no one behind. Geneva: WHO; 2020.
38. WHO Multicentre Growth Reference Study Group. WHO Child Growth Standards: length/height-for-age, weight-for-age, weight-for-length, weight-for-height and body mass index-for-age: methods and development. Geneva: WHO; 2006.
39. World Health Organization. Guideline: updates on the management of severe acute malnutrition in infants and children. Geneva: WHO; 2013.
40. MoHFW. Rashtriya Bal Swasthya Karyakram (RBSK): operational guidelines. New Delhi: MoHFW; 2013.
41. MoHFW. Guidelines for Antenatal Care and Skilled Attendance at Birth by ANMs/LHVs/SNs. New Delhi: MoHFW; 2010.
42. World Health Organization. WHO recommendations on antenatal care for a positive pregnancy experience. Geneva: WHO; 2016.
43. MoHFW. Home Based Newborn Care: operational guidelines (revised). New Delhi: MoHFW; 2014.
44. MoHFW. Operational guidelines: prevention, screening and control of common non-communicable diseases (hypertension, diabetes and common cancers). New Delhi: MoHFW; 2016 (NP-NCD).
45. World Health Organization. WHO Housing and health guidelines. Geneva: WHO; 2018.
46. UN-Habitat. Urban Indicators Guidelines: monitoring the Habitat Agenda and the Millennium Development Goals. Nairobi: UN-Habitat; 2004 (sufficient living area: no more than 3 people per room).
47. World Health Organization. WHO guidelines for indoor air quality: dampness and mould. Copenhagen: WHO Regional Office for Europe; 2009.
48. Tata Institute of Social Sciences and MoHFW. Global Adult Tobacco Survey (GATS 2), India 2016-17. New Delhi: MoHFW; 2018.
49. Government of India. The Digital Personal Data Protection Act, 2023 (No. 22 of 2023).
50. Indian Council of Medical Research. National Ethical Guidelines for Biomedical and Health Research Involving Human Participants. New Delhi: ICMR; 2017.
51. Ministry of Environment and Forests, Government of India. The Noise Pollution (Regulation and Control) Rules, 2000, Schedule: ambient air quality standards in respect of noise.
52. World Health Organization Regional Office for Europe. Environmental Noise Guidelines for the European Region. Copenhagen: WHO; 2018.
53. Central Pollution Control Board. National Ambient Air Quality Standards. Notification G.S.R. 826(E), 18 November 2009.
54. Rothfusz LP. The heat index equation. NWS Southern Region Technical Attachment SR 90-23. Fort Worth: National Weather Service; 1990. Risk bands: https://www.weather.gov/ama/heatindex
55. National Disaster Management Authority. National Guidelines for Preparation of Action Plan: Prevention and Management of Heat Wave. New Delhi: NDMA; 2019. https://ndma.gov.in/sites/default/files/PDF/Guidelines/heatwaveguidelines.pdf
56. Curtis V, Cairncross S. Effect of washing hands with soap on diarrhoea risk in the community: a systematic review. Lancet Infect Dis. 2003;3(5):275-281.
57. FAO and FHI 360. Minimum Dietary Diversity for Women: a guide for measurement. Rome: FAO; 2016.
58. WHO and UNICEF. Indicators for assessing infant and young child feeding practices: definitions and measurement methods. Geneva: WHO; 2021.
59. Moshfegh AJ, Rhodes DG, Baer DJ, et al. The US Department of Agriculture Automated Multiple-Pass Method reduces bias in the collection of energy intakes. Am J Clin Nutr. 2008;88(2):324-332.
60. ICMR-National Institute of Nutrition. Dietary Guidelines for Indians. Hyderabad: ICMR-NIN; 2024.
61. MoHFW, NP-NCD. Community Based Assessment Checklist (CBAC) for early detection of NCDs, Part A risk score (used by ASHAs for people aged 30 and over).
62. Swindale A, Bilinsky P. Household Dietary Diversity Score (HDDS) for measurement of household food access: indicator guide (v.2). Washington DC: FANTA; 2006.
63. World Health Organization. Guideline: sodium intake for adults and children. Geneva: WHO; 2012.
64. World Health Organization. Guideline: sugars intake for adults and children. Geneva: WHO; 2015.
65. Food Safety and Standards Authority of India. Food Safety and Standards (Prohibition and Restrictions on Sales) Regulations 2011, reg. 2.3.15: used cooking oil with Total Polar Compounds over 25% shall not be used; trans fat in oils and fats limited to 2% from January 2022. https://fssai.gov.in
66. Verdonschot PFM, Besse-Lototskaya AA. Flight distance of mosquitoes (Culicidae): a metadata analysis to support the management of barrier zones around rewetted and newly constructed wetlands. Limnologica. 2014;45:69-79.
67. The Occupational Safety, Health and Working Conditions Code, 2020 (Act No. 37 of 2020). Gazette of India, 29 September 2020; in force from 21 November 2025. https://prsindia.org
68. Ministry of Labour and Employment. Occupational Safety, Health and Working Conditions (Central) Rules, 2026. G.S.R. 345(E), 8 May 2026 (apply where the Centre is the appropriate government: mines, docks and others; factories and most workplaces follow state rules).
69. The Code on Social Security, 2020 (Act No. 36 of 2020): employees' compensation for injury and occupational disease.
70. The Employees' State Insurance Act, 1948 (now within the Code on Social Security, 2020): medical care and benefits for insured workers through ESI dispensaries and hospitals.
71. International Labour Office. Guidelines on occupational safety and health management systems (ILO-OSH 2001). Geneva: ILO; 2001.
72. International Labour Office. Guidelines for the use of the ILO International Classification of Radiographs of Pneumoconioses. Revised edition 2022. Geneva: ILO; 2022.
73. International Labour Office. Working on a warmer planet: the impact of heat stress on labour productivity and decent work. Geneva: ILO; 2019.
74. Blanc PD, Annesi-Maesano I, Balmes JR, et al. The occupational burden of nonmalignant respiratory diseases: an official American Thoracic Society and European Respiratory Society statement. Am J Respir Crit Care Med. 2019;199(11):1312-1334.
75. World Health Organization. World report on hearing. Geneva: WHO; 2021.
76. World Health Organization. WHO guideline for the clinical management of exposure to lead. Geneva: WHO; 2021.
77. FAO and WHO. The International Code of Conduct on Pesticide Management. Rome: FAO; 2014.
78. The Insecticides Rules, 1971, rule 37: medical examination (including cholinesterase) of workers manufacturing or handling insecticides.
79. The Child and Adolescent Labour (Prohibition and Regulation) Act, 1986 (amended 2016). Childline 1098.
80. World Health Organization. Vaccination Coverage Cluster Surveys: Reference Manual. Geneva: WHO; 2018.
81. MacDonald NE; SAGE Working Group on Vaccine Hesitancy. Vaccine hesitancy: definition, scope and determinants. Vaccine. 2015;33(34):4161-4164.
82. MoHFW. Handbook for Vaccine and Cold Chain Handlers. 2nd ed. New Delhi: MoHFW; 2016.
83. MoHFW. Adverse Events Following Immunization (AEFI): Surveillance and Response Operational Guidelines. New Delhi: MoHFW; 2015.
84. World Health Organization, FAO, OIE. Anthrax in humans and animals. 4th ed. Geneva: WHO; 2008.
85. Department of Animal Husbandry and Dairying, Government of India. Action Plan for Prevention, Control and Containment of Avian Influenza (revised 2021): 1 km infected zone, 10 km surveillance zone.
86. Department of Animal Husbandry and Dairying, Government of India. National Animal Disease Control Programme (NADCP) for Foot and Mouth Disease and Brucellosis, 2019.
87. MoHFW and Ministry of Fisheries, Animal Husbandry and Dairying, Government of India. National Action Plan for Dog Mediated Rabies Elimination from India by 2030 (NAPRE), 2021.
88. Ministry of Fisheries, Animal Husbandry and Dairying, Government of India. Animal Birth Control Rules, 2023 (Prevention of Cruelty to Animals Act, 1960).
89. Food Safety and Standards Authority of India. FSS (Licensing and Registration of Food Businesses) Regulations 2011, Schedule 4, Part IV: hygienic and sanitary practices for slaughter houses and meat processing.
90. Food Safety and Standards Authority of India. FSS (Prohibition and Restrictions on Sales) Regulations 2011, reg. 2.3.5: sale of fruit artificially ripened with calcium carbide (acetylene gas) is prohibited.
91. National Payments Corporation of India. UPI Linking Specifications (upi://pay deep link and QR format). https://www.npci.org.in
92. Longvah T, Ananthan R, Bhaskarachary K, Venkaiah K. Indian Food Composition Tables 2017. Hyderabad: ICMR-National Institute of Nutrition; 2017.
93. ICMR-National Institute of Nutrition. Nutrient Requirements for Indians: Recommended Dietary Allowances and Estimated Average Requirements. Hyderabad: ICMR-NIN; 2020.
94. FAO. The State of Food and Agriculture 2019: Moving forward on food loss and waste reduction. Rome: FAO; 2019.
95. Boushey CJ, Spoden M, Zhu FM, Delp EJ, Kerr DA. New mobile methods for dietary assessment: review of image-assisted and image-based dietary assessment methods. Proc Nutr Soc. 2017;76(3):283-294.
96. National Health Authority. Ayushman Bharat Digital Mission (ABDM): ABHA number and health records linking. https://abdm.gov.in
97. MoHFW. Reproductive and Child Health (RCH) portal and the Mother and Child Protection (MCP) card. https://rch.nhm.gov.in
98. Ministry of Education. UDISE+ (Unified District Information System for Education Plus) and the Permanent Education Number (PEN). https://udiseplus.gov.in
99. Ministry of Labour and Employment. e-Shram: national database of unorganised workers (2021). https://eshram.gov.in
100. National Health Mission, MoHFW. Operational Guidelines for the Free Drugs Service Initiative. New Delhi: MoHFW; 2015 (with the Drugs and Vaccines Distribution Management System, DVDMS).
101. USAID | DELIVER PROJECT. The Logistics Handbook: A Practical Guide for the Supply Chain Management of Health Commodities. 2nd ed. Arlington, VA: USAID; 2011.
102. MoHFW. National Deworming Day: operational guidelines (biannual albendazole for children and adolescents 1-19 years).
103. Wilson JMG, Jungner G. Principles and practice of screening for disease. Public Health Papers No. 34. Geneva: WHO; 1968.
104. MoHFW. Operational Guidelines: National Programme for Prevention and Control of Non-Communicable Diseases (2023-2030). New Delhi: MoHFW; 2023. (Population-based screening of people 30+ for hypertension, diabetes and oral, breast and cervical cancer.)
105. MoHFW. Anemia Mukt Bharat: Intensified National Iron Plus Initiative, Operational Guidelines. New Delhi: MoHFW; 2018.
106. MoHFW. National Programme for Control of Blindness and Visual Impairment (NPCBVI): school eye screening, free spectacles and cataract surgery.
107. Central Leprosy Division, MoHFW. National Leprosy Eradication Programme: Leprosy Case Detection Campaign (LCDC) guidelines.
108. MoHFW. National Programme for Health Care of the Elderly (NPHCE): operational guidelines. New Delhi: MoHFW; 2011.
109. MoHFW / Ministry of Tribal Affairs. National Sickle Cell Anaemia Elimination Mission (launched 2023): screening of people aged 0-40 years in affected tribal areas.
110. Ministry of Jal Shakti. Drinking Water Quality Monitoring and Surveillance Framework (Jal Jeevan Mission), 2021: field test kits and H2S vials used by trained women in each village.
111. Bradley KA, DeBenedetti AF, Volk RJ, Williams EC, Frank D, Kivlahan DR. AUDIT-C as a brief screen for alcohol misuse in primary care. Alcohol Clin Exp Res. 2007;31(7):1208-1217. (Cut-offs: 4 or more in men, 3 or more in women.)
112. Bush K, Kivlahan DR, McDonell MB, Fihn SD, Bradley KA. The AUDIT alcohol consumption questions (AUDIT-C). Arch Intern Med. 1998;158(16):1789-1795.
113. Babor TF, Higgins-Biddle JC, Saunders JB, Monteiro MG. AUDIT: the Alcohol Use Disorders Identification Test, guidelines for use in primary care. 2nd ed. Geneva: WHO; 2001.
114. WHO ASSIST Working Group. The Alcohol, Smoking and Substance Involvement Screening Test (ASSIST): manual for use in primary care. Geneva: WHO; 2010.
115. Kroenke K, Spitzer RL, Williams JB. The Patient Health Questionnaire-2: validity of a two-item depression screener. Med Care. 2003;41(11):1284-1292.
116. Heatherton TF, Kozlowski LT, Frecker RC, Rickert W, Robinson J. Measuring the heaviness of smoking. Br J Addict. 1989;84(7):791-799.
117. MoHFW. National Tobacco Control Programme: tobacco cessation centres and the national quit-line (1800-112-356).
118. MoHFW. Tele-MANAS: national tele-mental health programme, toll-free 14416.
119. Central TB Division, MoHFW. National Strategic Plan for Tuberculosis Elimination 2017-2025 and NTEP technical and operational guidelines (presumptive TB: cough 2 weeks or more).
