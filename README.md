# CareGrid v2: grid-based community health and environmental surveillance

[![Test](https://github.com/epipulse/care_gride_v2/actions/workflows/test.yml/badge.svg)](https://github.com/epipulse/care_gride_v2/actions/workflows/test.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**Website:** [epipulse.github.io/care_gride_v2](https://epipulse.github.io/care_gride_v2/): the One Health idea, an interactive system map, a guide for each role, devices and network, install, and drone capture (source in `site/`).

CareGrid divides a field area into **grids of 50-100 houses**. Each grid has a GPS centre, one field staff member and a volunteer.
For each grid the app maps:
- **Houses**, with their housing environment.
- **Families and people**, using CRHA-style HDSS IDs.
- **Public-health places**: breeding sites, drains, water sources, eateries, markets, food sources, garbage, animals, schools and Anganwadis.
- **Health facilities** at every level.

From that data it builds a **visit plan** (ANC, PNC, vaccines, growth, NCD/TB, referrals, rechecks) in walking order. It also suggests **surveillance-based interventions**, each with its reason and references.

It works fully **offline**. Data stays on the phone, an encrypted backup can be saved at any time, and a sync server is optional.
The app is clean, framework-free and built for an older Android phone.

> Built from the best parts of **Dawai Dost** (offline-first platform layer, encrypted backups, plain English, tests, CI) and the **CRHA follow-up forms** (HDSS ID builder, "tick only what is wrong", remembered answers, automatic WHO z-scores and referral triggers). It also applies the [literature review of similar tools](docs/LITERATURE_REVIEW.md) (DHIS2, CommCare, CHT, Reveal, SORMAS, IHIP, ANMOL and others).

## Try it (2 minutes)

```bash
npm install
npm start            # http://localhost:8790
```
Open **Settings → Turn on training mode → Load demo grid**. The demo uses made-up people only.

## What a field visit looks like

1. **Visit plan** (grid home): today's stops in walking order. Red items come first. "Order from where I am" uses the phone's GPS.
2. **House → Families → People.** At a revisit, one tap **✓ No change**, or edit only what changed. **🦟 Container check** records the Aedes larval survey in 10 seconds.
3. **Family changes at revisits:**
   - Move a person to another family or house (marriage, shifting).
   - Start a new family from a person (family split).
   - Record someone as left or died. The record is kept, never deleted.
   - Record someone who came back.
   - Move a whole family to another house.

   The **HDSS ID never changes**, and every move is kept in the person's history.
4. **Report illness** (IDSP syndromes). The Alerts tab works out clusters and the nearest facility that has the service needed (e.g. anti-rabies vaccine, NAAT).

## How the forms stay short (minimal enumeration time)

- Only **vital** questions are on the main form; the rest sit under "More details".
- **Skip logic** by age and sex: pregnancy only for women 15-49, growth only under 5, vaccines under 7, NCD questions 18+.
- **Prefills:**
  - Next house and person numbers.
  - GPS taken when the form opens (best of several fixes; weak accuracy is flagged).
  - Sex worked out from the relation; phone copied from the family; age typed in years becomes a date of birth.
  - Shared answers (water, toilet, fuel…) copied from the last house in the grid and marked **"check"**.
  - GPS and living area from **Google Open Buildings** footprints.
- **One-tap answers:** "None" in every problem list, and "Card seen: all vaccines up to date".
- **Checks while typing:** larvae ≤ containers checked, sex matches relation, no future dates, z-scores beyond ±5 flagged. Duplicate people and houses within 3 m are warned about.
- Every question has an **ⓘ** that explains its public-health relevance and gives references. See [docs/QUESTIONS.md](docs/QUESTIONS.md), which is generated from `www/js/questions.js`.

## Assessments, screening, mosquito mapping, government data

See **docs/ASSESSMENTS.md**. In short:
- **Form library:** house environment and behaviour checklists, household diet (HDDS, oil, salt and sugar per person, cooking practice), 24-hour diet recall (MDD-W / IYCF dietary diversity), IYCF, CBAC, personal history and addictions (AUDIT-C, HSI, PHQ-2), environment measurements, and RBSK school screening. Supervisors can add their own forms.
- **Scores:** a 0-100 house risk score and a grid risk profile. Score-based interventions appear in Alerts.
- **Screening:** a low-cost community screening plan per grid, with eligibility, coverage, camp-or-house and cost.
- **Environment:** a noise / PM2.5 / heat protocol with map layers. The grid environment updates itself from house visits.
- **Mosquitoes:** breeding sites carry their mosquito type and a log of interventions. The map has flight-range rings, a mosquito risk heat map, and lists houses in range.
- **Government data:** a list of sources, CSV import with column matching, and request letters.
- **Camera / drone and AI ideas:** see docs/AI.md section 5.

## Workplaces, Anganwadi, immunisation, one person in many places

- **Workplaces (OSH Code 2020, VGDF):** an OSH checklist scored only on the provisions that apply to the workplace's size; an industrial hygiene walk-through; and a worker exposure history for pre-placement and periodic exams. Exposures (vapours, gases, dusts, fumes, noise, heat, lead, pesticides) decide the tests: ILO chest X-ray, spirometry, audiometry, blood lead, cholinesterase. Each test points to the nearest facility that does it.
- **Anganwadi checklist, immunisation session-site practices, reasons for missed vaccines (WHO 3 Cs), and a grid vaccination coverage survey.**
- **One person, many settings:** one record linked to their house, workplace, school and Anganwadi. Search before adding; "house not known yet" records; a merge for duplicates; forms record where they were done; each place is linked to its health facility.

Details: [docs/ASSESSMENTS.md](docs/ASSESSMENTS.md) sections 8-10.

## Identification, field response, medicines, teams, records, site types, storage

- **QR health cards** (no personal data in the QR), scanning, and ID numbers people already carry (MCP / RCH, ABHA, PEN, e-Shram, ESI). No Aadhaar numbers and no biometrics.
- **Location-based field response:** a breeding site with larvae or a case sets up a ring of houses and people, with steps that tick themselves from what is recorded and the supplies needed.
- **Medicines and supplies:** a store tree from district to volunteer kit, batch and expiry (first-expiry-first-out), min-max indents, redistribution, and medicines given linked to people and sites.
- **Teams and kits:** enumerator, environment surveillance, occupational hygiene, screening camp and response teams. The **manager plan** turns what is due into team-days and supplies, then a shortfall against stock.
- **Health records:** a printable person record, plus school, Anganwadi and worker registers. The employer copy of the worker register shows fitness only.
- **Open-ended site types:** add garbage bins, ration shops, toilets or anything else, with your own fields, distances from houses and dashboards.
- **Storage:** an NAS with Docker and Cloudflare Tunnel, daily snapshots, and free Firebase as a relay for photos only.

- **One Health:** household animals and where they are kept, free-roaming animal counts (dogs, monkeys, rats, birds), animal bite follow-up, and alerts for bird and livestock deaths.
- **Bites and stings:** snake bite, scorpion sting, wild-animal injury and bee / wasp sting, with emergency alerts, follow-up, a house risk check and a map layer.
- **Food:** every kind of food seller (grocery, vegetable and fruit vendors, meat / chicken / fish, milk booths, restaurants and hotels, cloud kitchens, street tiffin and tea stalls, bakeries) with FSSAI hygiene checklists, prices and menus. When a seller does not record a sale, the family records what it paid for, as an item list or a photo of the bill or food that the local AI reads. Shops record sales by scanning the family card, with a UPI QR for the bill. Mothers log purchases, stock checks and meal photos. Family energy, protein and dietary diversity come from food actually eaten, and a local AI suggests food groups from photos.
- **Family, shop and department phones (same app):** families ask for services, report problems and map places with the enumerator's questions, and order groceries; shops join themselves and get a price list, orders, credit book, sales totals and a hygiene-grade poster; municipal, veterinary and water-supply staff see checked problems and mark them fixed with a photo. Volunteers check everything in an inbox (except grocery orders, which go straight to shops). Each phone has its own token and sees only its own records.
- **Reminders, points and gifts:** medicine, visit, vaccine and refill reminders as phone notifications (like Dawai Dost); points and levels for checked reports, neighbourhood births, deaths, sickness and dog bites, meal photos and stock checks; useful health gifts at each level, handed over by the volunteer.
- **Doctor / ANM link:** field workers ask the sub-centre, PHC or hospital about a person and get advice, a date and follow-ups back. Doctors and ANMs use the same app in clinic mode and can ask the field team to visit a patient at home.
- **NAS admin page** (`/admin/`): server health, disk, phones and tokens, join requests, local AI (Ollama) for meal and problem photos, backups and logs.
- **People met at a school, workplace, Anganwadi or camp** before the house visit are listed on matching house pages, and get their HDSS ID when added to a family.

Details: [docs/OPERATIONS.md](docs/OPERATIONS.md) and [docs/STORAGE.md](docs/STORAGE.md).

## Project layout

```
www/                 the app (Android via Capacitor, any browser, laptop)
  js/questions.js    every question + why + references (single source of truth)
  js/core.js         IDs, HDSS, dates, map maths, place/facility/syndrome lists
  js/forms.js        skip logic, prefills, validation, family moves/splits/exits
  js/growth.js       WHO z-scores (LMS tables in data/who-data.js, same as the CRHA form)
  js/vaccines.js     UIP schedule, due/overdue, zero-dose, full immunisation
  js/surveillance.js Aedes indices, clusters, intervention rules (with reasons and refs)
  js/planner.js      visit plan + walking order
  js/geoimport.js    Google Open Buildings / GeoJSON footprints, GPS checks
  js/store.js        offline storage (IndexedDB) + outbox audit trail
  js/sync.js         upload/download to a sync server, daily upload time
  js/backup.js       backups locked with a recovery code (from Dawai Dost)
  js/exporter.js     CSV, GeoJSON, AI training table
  js/app.js          screens
server/server.js     serves the app + /api/sync (no npm dependencies)
scripts/             build-who, build-docs, clip-buildings, check, copy-vendor
test/                node --test (logic, forms, surveillance, planner, store, backup, imports)
docs/                QUESTIONS, LITERATURE_REVIEW, DATABASE, DATA_SOURCES, AI
```

## Commands

| Command | What it does |
|---|---|
| `npm start` | App + sync server on port 8790 (set `SYNC_TOKEN` to turn sync on) |
| `npm test` / `npm run check` | Unit tests / syntax check |
| `npm run docs` | Rebuild docs/QUESTIONS.md from the question file |
| `npm run who` | Rebuild WHO growth tables from `data-src/who/*.csv` |
| `node scripts/clip-buildings.js tile.csv.gz LAT LON 2000 out.csv` | Cut Google Open Buildings to your site |
| `npx cap add android && npm run android:build` | Android APK (needs Android Studio / JDK 21) |

## Data, sync and AI

- Where the data should live (on-site PC or NAS vs Supabase vs Firebase, with costs and upload times): [docs/DATABASE.md](docs/DATABASE.md)
- Using existing data (Open Buildings, patta/chitta, government registers): [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md)
- AI plan (grid-week training table, baseline → ML, human in the loop): [docs/AI.md](docs/AI.md)

## Not done yet (next steps)

- User accounts and roles on the server (volunteer / field staff / supervisor / admin), and each user seeing only their assigned grids.
- A supervisor dashboard across grids (visits per worker, data-quality flags, sync lag).
- Telugu labels (the questions file is ready for a label dictionary).
- An Android project (`npx cap add android`), with the location permission added to the manifest.
- Grid boundary polygons, and offline map tiles cached for assigned grids.
- Clinical visit checklists (full ANC/PNC/CBAC/RBSK) as in the CRHA Kobo form.
- A "flag for review" step for clinical fields that change on two devices.

Not a medical device. Thresholds and schedules follow Indian programme guidelines as cited. Confirm them with the district programme officers before use.
