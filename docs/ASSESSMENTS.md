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
