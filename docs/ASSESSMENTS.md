# Assessments, scores, screening, mosquito mapping and government data

This document covers the forms, scores, screening, environment measurements, mosquito mapping and government-data import. The logic lives in tested modules:

- `www/js/assess.js`: forms, scores, screening, measurements and the grid roll-up.
- `www/js/vector.js`: mosquitoes and the risk map.
- `www/js/govdata.js`: data sources and the CSV importer.

The tests are in `test/assess.test.js` and `test/vector.test.js`.

Every question, score and threshold cites a reference. The full reference list is in `www/js/questions.js` (`REFS`). Values marked **check** were not confirmed from the primary document during development. Confirm them with the programme officer before go-live.

## 1. Form library and how forms are suggested

| Form | For | Repeat | Score | Main references |
|---|---|---|---|---|
| House environment checklist | house | 6 months | Weighted "tick what is wrong" list. Overcrowding (more than 3 per room) and water more than 30 min away are added automatically. 0-100%. | WHO Housing & Health 2018, JMP, NCVBDC |
| Household behaviour and practices | house | 6 months | 14 practices covering hand-washing, water treatment and storage, toilet use, dry day, nets, waste, smoking indoors, tobacco, iodised salt, ORS and care-seeking | Curtis & Cairncross 2003, JMP, NCVBDC |
| Household diet (HDDS) and cooking | house | 6 months | HDDS (12 groups); oil, salt and sugar in g per person per day from monthly use; oil types, re-use of frying oil, frying, pickles; cooking practices that lose vitamins | FANTA HDDS 2006, ICMR-NIN 2024, WHO salt and sugar, FSSAI |
| 24-hour diet recall | person, 6 months and older | 3 months | Multiple-pass free list, then food groups. **MDD-W** (10 groups, 5 or more, at least 15 g) for women 15-49. **MDD** (8 groups, 5 or more) for children 6-23 months. The same 10-group count is shown as a dietary diversity score for other adults. Unhealthy foods are also recorded. | FAO 2016/2021, WHO/UNICEF 2021, Moshfegh 2008 |
| Infant and young child feeding | child 0-23 months | 2 months | Early initiation, exclusive breastfeeding, timely complementary food, bottle | WHO/UNICEF 2021 |
| CBAC Part A | person 30+ | 1 year | Age, tobacco, alcohol, waist, activity and family history, out of 10. **More than 4 means screening** at the AAM. | NP-NCD CBAC |
| Personal history and addictions | person 10+ | 1 year | Tobacco with pack-years and the **Heaviness of Smoking Index**; **AUDIT-C** (positive at 4 or more for men, 3 or more for women); other substances (ASSIST list); **PHQ-2** (3 or more means PHQ-9 by the MO); sleep; past illness; medicines; allergy | Bush 1998, Bradley 2007, Heatherton 1989, Kroenke 2003, WHO ASSIST |
| Environment measurement | grid point | per season | Noise against the CPCB zone limit (day or night), PM2.5 against the Indian AQI category, heat index against the NWS bands | Noise Rules 2000, NAAQS 2009, WHO AQG 2021, Rothfusz 1990 |
| School / Anganwadi screening (RBSK) | school, Anganwadi | 1 year (school), 6 months (AWC) | Coverage, the 4 Ds, referrals | RBSK 2013 |
| Snake and scorpion risk check | house | 1 year | 11 risks with points (floor sleeping counts most). 40% or more is high. **A planning aid, not a validated score** | WHO SEARO 2016, NAPSE 2024 |
| Snake bite follow-up | person with a snake bite | day 7 (if venom given), day 30 | Danger signs, or not yet at a facility within 3 days, mean "Hospital now". Observation: 24 h, or 48 h after anti-snake venom | MoHFW 2017, NAPSE 2024 |
| Scorpion sting follow-up | person with a sting | once | Any danger sign, or a child not yet at a facility, means "Hospital now" | Kumar 2015, Bawaskar 2011 |
| Wild or large animal injury | person hurt | once | Mammal bite or scratch opens the rabies follow-up | MoEFCC 2021, NRCP 2019 |
| **Custom forms** | any | set by the supervisor | Options marked `*` count as risk | - |

**How a form is suggested.** A form shows on a house, person or place page when it applies, according to age, sex, pregnancy and place type. It is suggested again when its interval is up. A **high-risk result brings the recheck forward to 3 months at most.**

**Prefilled repeats.** A repeat visit opens with the last answers marked "check", so the worker changes only what is different. The live score updates while the form is filled in. The result page lists what to do and the references, and "Plan these actions" adds them to the visit plan.

**Custom forms** (Forms → New form) take one question per line, for example:

```
Rats seen inside | yesno | Yes*, No | Leptospirosis risk
Grain stored in | select | Closed tin, Open sack* | Rats eat open grain
```

## 2. Consolidated scores

**House risk score (0-100).** Up to six parts:

| Part | Points |
|---|---|
| Environment checklist | 35 |
| Behaviour checklist | 30 |
| Larvae in the last 30 days | 10 |
| Overcrowding | 10 |
| Water far or unsafe | 5 |
| Solid fuel / no toilet | 10 |

Parts not yet assessed are left out, and the score is scaled over the parts that are known. The house page says "partly assessed" when that applies.

| Score | Band |
|---|---|
| 45 or more | High |
| 25-44 | Moderate |
| Below 25 | Low |

**Grid risk profile.** Seven indicators are compared with action levels:

| Indicator | Action level |
|---|---|
| Houses at high risk | 20% or more |
| Breteau Index | 20 or more |
| Noise readings over the limit | 50% or more |
| PM2.5 readings over 60 | 30% or more |
| Heat index in the Danger band | 20% or more |
| Full immunisation | below 90% |
| Houses visited in 90 days | below 80% |

Three or more indicators beyond their level make a high-priority grid.

**Score-based interventions** appear under Alerts in the same format as the surveillance alerts (why, actions, references, Plan it / Not now). They come from:

- high-risk houses;
- a grid where 20% or more of houses are high risk (community campaign);
- high-risk CBAC, diet or IYCF results;
- measurements over limits;
- schools due for RBSK screening.

## 3. Low-cost community screening (what is needed and affordable)

The screenings were chosen with the Wilson-Jungner principles: the condition is common or serious, a volunteer, ASHA or ANM can do a cheap test, and treatment is free in the public system. Costs are rough consumables per person in ₹ (**check local prices**). Equipment is extra.

| Screening | Who | How often | Tool | ₹ / person | Where |
|---|---|---|---|---|---|
| Blood pressure | 30+ | yearly | digital BP monitor (₹1,500-2,500 each) | ~0 | camp or house |
| Blood sugar (random capillary) | 30+ | yearly | glucometer | ~15 | camp |
| Oral cancer (mouth look) | 30+, tobacco users first | 5 years | torch, gloves | ~5 | camp |
| Clinical breast exam | women 30+ | 5 years | trained hands | 0 | female ANM / CHO |
| Cervix (VIA) | women 30-65 | 5 years | acetic acid | ~20 | at AAM / PHC (team mobilises) |
| Haemoglobin (Anemia Mukt Bharat) | pregnant women, women 15-49, adolescents, children 6-59 months | 6 months | digital haemoglobinometer | ~25 | camp |
| Growth and MUAC | under 5 | monthly | scale, board, tape | 0 | house / AWC |
| TB symptoms | 15+; contacts, diabetics, malnourished, elderly first | 6 months | questions, then sputum / X-ray / NAAT | 0 | house |
| Vision | school children, adults 50+ | yearly | Snellen chart | 0 | school / camp |
| Leprosy | everyone | yearly | skin look and sensation | 0 | house (LCDC) |
| Depression (PHQ-2) | 18+, postnatal mothers | yearly | questions | 0 | house |
| Elderly function | 60+ | yearly | questions, whisper test | 0 | house |
| Sickle cell | **only in tribal / high-prevalence areas** (set on the grid), age 0-40 | once | solubility / point-of-care test | ~50 | camp |
| Drinking-water test | every public source | monthly | H2S vial / JJM field test kit | ~30 | source |

Per grid, the Scores tab shows for each test:

- how many people are eligible and how many are covered;
- how many results were abnormal;
- house visits, or a **camp at the Anganwadi when 15 or more are due** (except home-based tests);
- the total consumable cost.

"Plan" creates a task listing the people who are due. Recording an abnormal result with a referral adds a follow-up visit 7 days later.

## 4. Environment measurements (noise, PM2.5, heat)

**Points.** Use fixed points per grid, the same every round: the grid centre plus the hotspots (main road, market, school / AWC / facility gate as a silence zone, kiln or dump). That is usually 4-8 points, at least 100 m apart, with GPS taken every time.

**Noise**
- Equipment: a Class 2 sound-level meter, or a calibrated phone app for screening.
- Placement: 1.2-1.5 m high, at least 1 m from walls.
- Reading: 5-minute LAeq.
- When: monthly, 10:00-12:00, plus one night round (22:00-23:00) each season.
- Limits (CPCB Noise Rules 2000, dB(A), day/night): industrial 75/70; commercial 65/55; residential 55/45; silence zone 50/40.

**PM2.5**
- Reading: 15-minute average at 1.5 m.
- When: 07:00-09:00 and 18:00-20:00. Weekly from October to February (burning and winter inversion); monthly otherwise.
- Interpretation: a spot reading shows **exposure, not compliance**. The Indian 24-hour standard is 60 µg/m³ and the WHO 2021 guideline is 15.
- Indian AQI bands (µg/m³): Good ≤30, Satisfactory ≤60, Moderate ≤90, Poor ≤120, Very poor ≤250, Severe above 250.

**Heat**
- Readings: shaded air temperature and humidity at 1.5 m, 14:00-16:00.
- When: daily in March-June at 2 points, plus indoor readings in metal or asbestos-roof houses; monthly otherwise.
- The heat index uses the NWS (Rothfusz) equation. NWS bands: Caution 26.7 °C, Extreme caution 32.2 °C, Danger 39.4 °C, Extreme danger 51.7 °C.
- The IMD heat-wave definition (Tmax ≥40 °C with a departure of 4.5 °C or more, or ≥45 °C) is for district alerts. Follow the district heat action plan (NDMA 2019).

Readings become **map layers**: Noise, PM2.5 and Heat index, coloured green, yellow, amber or red, with the value on the dot.

## 5. Breeding sites, interventions and the mosquito risk map

**Recording a site.** Places → Mosquito breeding site takes:

- site type;
- larvae found, by type (Aedes, Anopheles, Culex, not known);
- containers checked and positive;
- stage (pupae mean adults within 1-2 days);
- whether the water is temporary or permanent;
- the action taken: emptied, filled, covered, temephos, Bti, oil, fish, drain cleaned, owner educated, reported, fogging (only around cases).

**Updating and recording interventions**
- "Inspect now" adds a new inspection. Every inspection is kept as history with its larvae result and actions.
- "Record an action" logs work done without a full inspection, such as the panchayat cleaning a drain or fish being released.
- Positive sites are listed for **recheck after 7 days** (one larval cycle). Permanent negative sites are rechecked monthly, others every 14 days.
- `vector.interventionOutcomes` counts, per action, how often a treated positive site was negative at the next check. This shows which actions work locally.

**Which mosquito, which disease, how far it flies.** The site page shows the mosquito, the diseases it spreads, where it breeds, when it bites, its flight range, the houses within range and the control measures. If larvae were not identified, the mosquito is guessed from the site type.

| Mosquito | Spreads | Breeds in | Typical / rare max flight (planning radius) |
|---|---|---|---|
| Aedes aegypti / albopictus | dengue, chikungunya, Zika | clean water in containers | 150 m / 400 m |
| Anopheles stephensi / culicifacies | malaria | wells, tanks, pools, paddy edges | 1 km / 3 km |
| Culex quinquefasciatus | filariasis, West Nile | dirty drains, cesspits | 1 km / 3 km |
| Culex tritaeniorhynchus / vishnui | Japanese encephalitis | paddy, ponds | 2 km / 5 km |

Flight ranges are **planning radii** from the literature (WHO dengue guidance; Verdonschot & Besse-Lototskaya 2014 meta-analysis). Most females stay close to where they emerged. Replace the values with local mark-release data if you have it (`SPECIES` in `vector.js`).

**Risk heat map**

1. Each active site (larvae in the last 30 days, not closed) gets a weight: more positive containers and pupae raise it.
2. A recent action lowers it until the recheck: to 20% if the source was removed, to 50% for larvicide, fish or covering.
3. Each mosquito-borne case in the last 21 days adds weight around its house, with that mosquito's range.
4. Each 50 m cell adds up weight × distance fall-off (full within the typical radius, falling to zero at the maximum).

The map has a **Mosquito risk heat map** layer and a **Mosquito flight ranges** layer: a solid ring at the typical range and a dashed ring at the maximum. Alerts list the houses within each positive site's range for container checks.

## 6. Grid environment from house visits

The Environment tab now also shows **"From house visits (updates itself)"**. It covers piped water, water more than 30 min away, mean fetching time, open defecation, wastewater, solid fuel, garbage, kutcha houses, heat-trapping roofs, untreated water, no nets, dogs, pigs, cattle and larvae, plus counts from the house checklists.

Where the house data disagrees with the walk-through profile, the profile field shows "houses say …". "Update the profile with these" opens the profile form with those values marked "check".

## 7. Government and open data

Home → Government data lists each source with how to get it:

| Access | Meaning |
|---|---|
| Download | CSV / Excel can be downloaded |
| View online | search only; copy rows into the blank template |
| On request | the app drafts a request letter |

Sources:

- Health Facility Registry (ABDM)
- NIN facility lists
- UDISE+ schools
- Anganwadi lists (CDPO)
- Ration shops
- LGD codes
- Census 2011 village amenities
- JJM water quality
- CPCB air quality
- IMD (Data Supply Portal, paid / by request)
- IDSP outbreak reports
- HMIS
- Bhuvan / cadastral boundaries (without owner names)

**Importing a CSV:**

- **Columns:** the importer guesses columns (editable).
- **Facility level:** facility type text becomes a level (PHC, CHC, SC/AAM/YSR Village Health Clinic, Area hospital and so on).
- **Location filter:** rows can be kept within a radius of the grid.
- **Duplicates:** skipped by code, or by name and location.
- **Tags:** every record keeps its source and import date. Imported places are marked "needs visit" until checked on the ground.

Other files (village amenities, scheme lists) can be kept as **reference tables** and exported again. Access types were checked in December 2026; portals change, so check them again before relying on them.

## 8. Workplaces and occupational health (OSH Code, VGDF)

Code: `www/js/work.js`. VGDF means vapours, gases, dusts and fumes: the exposure grouping used in occupational lung studies (Blanc 2019, ATS/ERS).

**Legal basis.** The figures below come from reading two texts:

- the Occupational Safety, Health and Working Conditions Code, 2020 (Act 37 of 2020; in force since 21 Nov 2025);
- the OSH (Central) Rules, 2026 (G.S.R. 345(E), 8 May 2026).

The Central Rules apply where the Centre is the "appropriate government": mines, docks, construction and central establishments. **Factories, shops and most workplaces follow state OSH rules**, which can add duties, so check your state's rules.

| Provision in the checklist | Applies from | Source |
|---|---|---|
| Drinking water, ventilation, lighting, dust and fume control, separate latrines (men, women, transgender) | any size | s.23 |
| First-aid boxes | any size | s.24(1) |
| Appointment letter | any size | s.6(1)(f) |
| Free annual health examination | prescribed classes (Central Rules: construction and dock workers aged 40+; mines: before employment and yearly) | s.6(1)(c), r.5, r.109 |
| No charge to workers for safety measures (PPE) | any size | s.6(1)(g) |
| Creche; rest or lunch room | more than 50 workers | s.24(3), s.24(2) |
| Canteen | 100+ (including contract labour) | s.24(1), r.53 |
| Welfare officer | 250+ | s.24(2) |
| Safety officer | 500+; 250+ for a hazardous process | s.22(2) |
| Safety committee | 500+ | Central Rules r.14 |
| Ambulance room | more than 500 | s.24(2) |

The Code's own scope thresholds are:

- establishment: 10+ workers;
- factory: 20+ with power or 40+ without;
- contract labour: 50+;
- inter-state migrant workers: 10+.

Smaller units are still checked, because the health risk does not depend on size.

**Notifiable diseases.** The Third Schedule has 29 entries. Examples:

- silicosis, asbestosis, byssinosis and coal miners' pneumoconiosis;
- noise-induced hearing loss;
- lead, manganese, mercury and benzene poisoning;
- contact dermatitis and occupational cancer.

Under s.12, a doctor who sees a case must report it to the Chief Inspector-cum-Facilitator, and the employer must notify it too. Pesticide poisoning is not listed by name. Compensation for occupational disease now sits under the Code on Social Security, 2020.

**Forms.**

| Form | Target | What it gives |
|---|---|---|
| Workplace safety and health (OSH Code) | Workplace | Gap % over the provisions that apply to its size and hazard; exposure level; child labour; actions (owner, labour department, dust control, workers' screening, heat plan) |
| Industrial hygiene walk-through | Workplace | Task-by-task hazards; noise dB(A) (85 = action level); PM2.5; heat index; lux; control level on the hierarchy (elimination → substitution → engineering → administrative → PPE); safety problems |
| Work and exposure history (VGDF) | Person 14+ | Purpose (routine / **pre-placement** / periodic / after illness); job; years; 18 exposures; protection; symptoms (chronic cough, mMRC breathlessness, wheeze better off work, hearing, skin); tests needed, with the nearest facility that does each |

**Pre-placement (pre-recruitment).** The baseline examination follows Form VIII of the Central Rules:

- history and examination, BMI and waist, vision and colour vision, BP;
- CBC, sugar, SpO2, kidney and liver tests;
- chest X-ray and ECG;
- a TB symptom screen and tetanus status.

Exposure-specific baselines are added on top:

| Exposure | Baseline test(s) |
|---|---|
| Silica, coal, asbestos, brick kiln | ILO chest X-ray and spirometry |
| Noise | Audiometry |
| Lead | Blood lead |
| Pesticides (Insecticides Rules r.37) | Cholinesterase |
| Benzene and solvents | CBC and LFT |
| Heat | Kidney function |

A baseline makes later damage measurable and lets the worker be placed safely.

**Periodic tests and screening.**

| Test | Repeat | Who | Screening list |
|---|---|---|---|
| Spirometry | yearly | anyone VGDF-exposed or with symptoms | yes |
| Chest X-ray with ILO reading | every 3 years | fibrogenic dust for 3+ years | yes |
| Audiometry | yearly | noise-exposed | yes |
| Blood lead, cholinesterase | 6-monthly | lead or pesticide exposure | no |

The person's latest exposure answers feed screening eligibility through `assess.CTX_HOOKS`.

The grid "Scores & screening" tab shows workplaces, workers, VGDF-exposed people, people with symptoms and pre-placement checks. When 10+ exposed workers or 5+ with symptoms are found, it suggests an occupational lung screening camp.

## 9. Anganwadi, immunisation practices and coverage survey

Code: `www/js/programs.js`.

**Anganwadi centre checklist.** Follows Saksham Anganwadi and Poshan 2.0, and is repeated every 90 days. It records:

- attendance;
- 6 infrastructure items, 8 equipment items and 6 services;
- 9 practice problems (hand-washing, covered food, fortified rice and salt, menu, quality, stored water, records, AWW or helper absent);
- SAM/MAM count.

It produces a gap % and actions: CDPO requests, a growth-monitoring day, a VHSND date, a hygiene demonstration, and water/toilet convergence.

**Immunisation session site practices.** Observes one session against 16 UIP standards. The safety-critical ones are:

- vaccine carrier with ice packs;
- no frozen vaccine;
- VVM usable;
- reconstituted vaccines discarded on time;
- AD syringes only;
- AEFI kit with adrenaline.

Other standards include the open-vial policy, hub cutter, waste segregation, due list, the four key messages, 30-minute observation, and MCP card and U-WIN entry. Any safety-critical miss makes the result high and triggers same-day feedback. Session completion below 80% prompts mobilisation.

**Reasons for missed vaccines.** For a child under 5 with an overdue or missed dose. The reasons are grouped by the WHO SAGE "3 Cs" (confidence, complacency, convenience), and each group leads to its own fix:

| Group | Fix |
|---|---|
| Confidence | Counselling the decision-maker |
| Complacency | Schedule and reminders |
| Convenience | Session regularity, stock and timing |

A refusal triggers a home visit by the ANM or MO.

**Vaccination coverage survey.** Calculated from every child's vaccine record, using WHO coverage-survey indicators:

- children 12–23 months: BCG, Penta-1, Penta-3, MR-1 and fully immunised;
- Penta-1 to Penta-3 drop-out (an alert above 10%);
- MR-2 at 24–35 months;
- zero-dose children;
- % of records taken from a card rather than recall;
- the commonest reasons for missed doses.

## 10. One person, many settings (home, workplace, school, Anganwadi)

Code: `www/js/links.js`. The same person can be met at home, at work, at school and at the Anganwadi. The rules:

1. **One person record.** Settings are *links* (person ↔ place, with a role and the ID used there), never copies. A worker's link stores the employee, e-Shram or ESI number; a student's stores class and roll number; an Anganwadi child's stores the Poshan Tracker or MCP number. Links are ended, not deleted, so history is kept.
2. **Search before adding.** "Add / find a person" on a workplace, school or Anganwadi page searches everyone by:
   - name, folding spelling variants: Lakshmi/Laxmi, Sreenivas/Srinivas, initials, titles and word order;
   - age within a tolerance;
   - sex (a different sex rules a match out);
   - phone;
   - father/mother/husband name.

   Every word of the name must match, so a shared surname alone is not a match.
3. **Not found → "house not known yet".** The person is created without a house and appears on the place's roster with a warning. When the house visit later enters them, "Possibly the same person" appears on both records. **Merge** then:
   - keeps the record with a house;
   - fills blanks;
   - combines vaccines (earliest date), growth and conditions;
   - moves every form, screening, visit, illness report, task and link;
   - drops a duplicate link to the same place.

   The other record is marked merged, not deleted.
4. **Done once, counted everywhere.** Opening a person from a place roster (`#/person/ID?at=PLACE`) records forms, screenings and visits as "done at" that place. They count everywhere: a BP check at the workplace stops the house visit from asking again, and the person's page lists checks by setting.
5. **Each place has a health facility.** The workplace, school and Anganwadi pages suggest a facility by service, then distance:

   | Place | Facility (in order of preference) |
   |---|---|
   | Workplace | Occupational health clinic or ESI, then NCD clinic |
   | School | DEIC for RBSK referrals, then PHC/sub-centre |
   | Anganwadi | Sub-centre/AAM running the VHSND |

   A facility is linked with one tap. Add "Spirometry (PFT)", "Audiometry", "Occupational health clinic" and "ESI dispensary / hospital" under facility services, so worker tests point to the right place.
