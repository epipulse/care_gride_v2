# CareGrid: Literature Review of Similar Digital Tools and Evidence on CHW Apps

*Prepared December 2026 for the CareGrid v2 design. Each source in Section 6 was looked up online while this review was written. Where a number is quoted, it comes from the cited source. Where we could not confirm a detail, we say so.*

---

## 1. Summary: 10 takeaways

1. **Offline first is not optional.** Every mature field tool we reviewed (DHIS2 Capture, CommCare, CHT, ODK, OpenSRP, Reveal, SORMAS) treats the phone as the main place where work happens. The server is only where data meets. CareGrid's device-first design is the right one [1][5][9][10].
2. **The best tools tell workers what to do next. They do not just collect forms.** CHT "tasks" and CommCare case lists turn schedules (ANC visits, vaccine due dates, follow-ups) into a daily to-do list. CareGrid's visit planner should be driven by rules like these, not typed in by hand [9][6].
3. **Grid/spatial targeting works for vector control.** Reveal (Akros) and its predecessor mSpray use maps of structures to plan and track coverage of spraying and drug campaigns. In Zambia, areas that used the satellite-enumeration tool had lower malaria incidence than sprayed areas that did not [12][13]. CareGrid's "grid of 50-100 houses" fits this model well.
4. **Use the community-health hierarchy that others use.** Place → household → person is the standard in CHT, CommCare (parent/child cases) and DHIS2 Tracker (org unit → tracked entity). CareGrid's Grid → House → Family → Person matches it. Keep stable IDs at every level [9][6][2].
5. **Form logic belongs in the form, not in code.** XLSForm (ODK, Kobo, CHT, CommCare-like) shows that skip logic ("relevant"), validation ("constraint") and calculations should be declared per question. This makes forms easy to review and to version [14][15].
6. **Align with Indian government systems, do not compete with them.** IHIP (S/P/L forms), U-WIN, ANMOL/RCH, NP-NCD and Poshan Tracker already exist. CareGrid should use the same case definitions, age bands and indicator names, so data can be compared and later exported [18][19][20][21][22].
7. **Use standards for export.** FHIR (via WHO SMART Guidelines and OpenSRP 2) and DHIS2 metadata packages are the two most common ways to share community data. Design the data model so one or both exports are possible later [3][4][7][8].
8. **Evidence for CHW apps is positive but modest.** Reviews show better data timeliness, completeness and guideline adherence. Proof of effect on health outcomes is still thin. Success depends on network, power, workload, training and supervision, not only on software [24][25][26][23].
9. **Entomological indices alone do not predict dengue well.** House, Container and Breteau indices are useful for action. However, outbreak prediction works better when cases, larval data and weather are combined, as in WHO/TDR's EWARS [27][28][29].
10. **AI should come last and be judged honestly.** Most dengue prediction models in the literature use rainfall, temperature and humidity. Many have weak methods and are not used in practice. CareGrid should first collect clean grid-week data and use a simple baseline (EWARS-style), then test ML against it [30][31][29].

---

## 2. Comparison table

Legend: Y = yes, P = partial or needs configuration, N = no / not a core feature. "Cost" refers to the software itself. Hosting, devices and support always cost money.

| Tool | Main users | Offline? | Maps / GIS | Task / visit planning | Surveillance / alerts | Standards | Licence / cost |
|---|---|---|---|---|---|---|---|
| **DHIS2 + Android Capture** | Ministries of health in many countries; HMIS, tracker programmes | Y (tracker works offline after sync) | P (org-unit maps, GIS app, coordinates on events) | P (tracker due dates, "working lists") | Y (program rules, indicators, WHO surveillance packages) | DHIS2 metadata; WHO packages; FHIR via add-ons | Open source (free); hosting/support cost |
| **CommCare (Dimagi)** | NGOs and governments; CHW case management | Y | P (GPS capture, case maps) | Y (case lists, due-date logic) | P | Open APIs; data export | Open-source core; paid hosted plans (case sharing on Advanced plan and above) |
| **ODK / KoboToolbox / Enketo** | Surveys, research, humanitarian teams | Y (Collect app; Enketo web forms offline after caching) | P (geopoint/geotrace/geoshape questions) | N (forms, not workflows) | N | XLSForm / ODK XForms | Open source; Kobo free for humanitarian orgs, free tier for others |
| **OpenSRP / OpenSRP 2 (FHIR Core)** | Government CHW programmes (ANC, immunisation, nutrition) | Y | P | Y (register-based schedules) | P | FHIR R4, WHO SMART Guidelines | Open source (Apache-2.0 for FHIR Core) |
| **Community Health Toolkit (Medic)** | CHW programmes in Africa and Asia | Y (PouchDB on device, CouchDB server) | P | Y (tasks, targets, priority scores) | P (configurable) | XLSForm; FHIR interop module | Open source (AGPL-3.0) |
| **Reveal (Akros)** | Malaria, NTD and campaign teams (IRS, SMC, nets) | Y | **Y (core: structure maps, satellite imagery, operational areas)** | **Y (spatial microplanning, coverage tracking)** | P (focus investigation) | OpenSRP-based | Open source |
| **SORMAS** | Outbreak response (Nigeria, Ghana, Germany, others) | Y (mobile app) | P (case maps) | Y (task assignment for contacts) | **Y (case, contact, event management)** | Global goods maturity model | Open source (GPL-3.0) |
| **IHIP (IDSP, India)** | ANMs, MOs, labs, district surveillance units | P (web-based; mobile use varies) | P (geo-tagged outbreaks) | N | **Y (S/P/L forms, early warning)** | National case definitions | Government system |
| **ANMOL / RCH portal** | ANMs; mother and child tracking | P | N | Y (due lists for ANC, immunisation) | N | Linked to U-WIN, RCH | Government system |
| **U-WIN** | Immunisation staff | Y (offline mode stated) | N | Y (due vaccines) | N | Name-based e-registry; ABDM linkage stated | Government system |
| **NP-NCD app** | ASHAs, ANMs, PHC/CHC | Y (offline ASHA app manual exists) | N | P (screening follow-up) | N | National CBAC form | Government system |
| **Poshan Tracker** | Anganwadi workers | P | N | P | P (malnutrition flags) | WHO Child Growth Standards | Government system |
| **Epicollect5** | Researchers, citizen science | Y | P (location capture, map view) | N | N | Own format | Free |
| **CareGrid (planned)** | Field staff + grid volunteers, AIIMS Mangalagiri area | Y | Y (grid polygons, places, facilities) | Y (visit planner, walking order) | Y (syndromic, Aedes indices, clusters) | Plan FHIR / DHIS2 export | To be decided |

---

## 3. Tool-by-tool notes

### 3.1 DHIS2 and the Android Capture app

**What it is.** DHIS2 is the most widely used open-source health information platform. The Android Capture app replaced older separate apps (Tracker, Event and Data Capture) in 2020 [1]. The full tracker dashboard works offline, and program rules run on the device [1][2].

**Copy this.**
- *Program rules on device.* Rules (show/hide, warnings, assign values) run offline, so validation does not need a network [2].
- *Central device settings.* A web app sets sync rules for every phone. Central settings override device settings [2].
- *Visible sync errors.* Failed sync shows a message and a red icon next to the programme [2]. Workers always know what has not reached the server.
- *WHO metadata packages.* WHO and DHIS2 publish ready-made packages (data elements, indicators, tracker programmes) for HIV, TB, malaria, immunisation and community health. They share a common library [7]. CareGrid can reuse their indicator names and age bands.

**Avoid this.**
- Records must be downloaded to the device before they can be used offline [5]. CareGrid should pre-load each worker's assigned grids automatically.
- DHIS2's SDK reports conflicts, but the public pages do not clearly explain how they are resolved [8b]. CareGrid must define its own conflict rule (see Section 5).
- DHIS2 is strong at aggregate reporting and weaker at spatial micro-planning. Do not expect DHIS2 alone to do grid-level vector work.

### 3.2 CommCare (Dimagi)

**What it is.** A configurable case-management app for frontline workers. Workers open, update and close "cases" offline. Changes sync when a connection is available [6].

**Copy this.**
- *Case model.* Each person or household is a case. Cases have parent/child links (household → member). Every form either creates or updates a case.
- *Case sharing groups.* By default each worker sees only cases they created. Case sharing lets a team (e.g. field staff + volunteer for one grid) work on the same cases [6]. CareGrid's "grid team" is the same idea.
- Dimagi's own documentation asks what happens when two offline users edit the same case [6]. This shows the problem is real and must be designed for.

**Avoid this.**
- Users in no group, or in more than one group, get errors [6]. CareGrid should allow one worker to cover several grids without confusing access rules.
- Key features sit behind paid plans [6]. If CareGrid copies the model, keep it self-hosted and free.

### 3.3 ODK, KoboToolbox and Enketo

**What they are.** ODK Collect (Android) and Enketo (web forms) run forms written in XLSForm, a spreadsheet format [14][16]. KoboToolbox is a hosted service built on the same stack. It is free for humanitarian organisations and has a free tier for others [16].

**Copy this.**
- *XLSForm columns.* `relevant` (skip logic), `constraint` and `constraint_message` (validation), `calculation`, `required`, `choice_filter` [14][15]. Store CareGrid form definitions in a similar declarative format. Domain experts can then review forms without reading code.
- *Blocking validation.* A failed constraint stops the user from moving on and shows a clear message [15].
- *Geo questions.* Point, trace and shape questions map well to houses, drains and grid boundaries.
- *Web forms offline.* Enketo-based Kobo web forms work offline once cached. Queued submissions upload later [16]. This is the same pattern as a Capacitor/PWA app.

**Avoid this.**
- Kobo warns that clearing browser cache while offline can delete queued submissions [16]. CareGrid must store data in durable storage (SQLite via Capacitor, or IndexedDB with persistence requested), and must back up before any update.
- ODK/Kobo are survey tools. They have no longitudinal follow-up or task lists by default. Do not copy their "one form, one submission" model for household follow-up.

### 3.4 OpenSRP and OpenSRP 2 (FHIR Core)

**What it is.** OpenSRP 2 is a Kotlin Android app built on FHIR and WHO SMART Guidelines. It loads its configuration as FHIR resources and syncs with a HAPI FHIR server [3]. It needs Android 8.0 or later and is Apache-2.0 licensed [3].

**Copy this.**
- *WHO SMART Guidelines.* WHO publishes "Digital Adaptation Kits" (L2) for antenatal care, immunisation, child health and others, with FHIR Implementation Guides (L3) for some [4]. CareGrid's ANC, immunisation and growth logic should follow these kits rather than inventing rules.
- *Configuration as data.* Registers, forms and workflows are data, not code. This makes it easy to update the app without a new release.
- *Register views.* Lists like "children due for vaccines" or "pregnant women due for ANC" are what CHWs use daily.

**Avoid this.**
- A full FHIR server is heavy for a small research site. CareGrid can store its own simple tables and produce FHIR on export.

### 3.5 Community Health Toolkit (CHT, Medic)

**What it is.** An open-source (AGPL-3.0) toolkit for CHW apps [11]. It is "offline-first": the app never relies on internet for daily work. Data sit in PouchDB on the phone and replicate to CouchDB when online [9][10].

**Copy this.**
- *Tasks.* Tasks prompt users to do activities on a schedule, defined in one rules file (`tasks.js`). For example, "complete an assessment within 7 days of registration" [9b]. Tasks appear on a Tasks tab and on each person's profile.
- *Priority scores.* Tasks can be ranked so the most urgent appear first [9b]. CareGrid's visit planner should sort by risk score, then by walking order.
- *Targets.* Each worker sees progress toward monthly goals (e.g. % of households visited). This supports self-monitoring and supervision.
- *Place hierarchy.* Area → household → person matches CareGrid exactly.
- *Replication model.* CouchDB/PouchDB give two-way sync with revision history out of the box [10].

**Avoid this.**
- AGPL means changes to server code must be shared if offered as a service. Check licence fit if any CHT code is reused.
- CHT apps need technical staff to configure JavaScript rules. Keep CareGrid's rules readable and documented.

### 3.6 Reveal (Akros)

**What it is.** An open-source "spatial intelligence" platform for campaigns such as indoor residual spraying (IRS), seasonal malaria chemoprevention (SMC) and bed-net distribution [12][12b]. It uses satellite imagery to map every structure in an operational area. Field teams then see on the phone which structures still need a visit [12].

**Evidence.** A retrospective study in Zambia found that IRS was associated with lower malaria incidence. The effect was stronger where the satellite-based enumeration tool (mSpray) was used, which the authors linked to better coverage. They note the design is observational [13]. Akros reports large gains in coverage and cost-effectiveness, but these come from Akros-linked material and should be treated as self-reported [12].

**Copy this. This is the closest model to CareGrid.**
- *Operational areas = grids.* Each area has a boundary, a list of structures, an assigned team and a status (not visited / visited / not eligible / refused).
- *Coverage map in real time.* Colour structures by status. Show % coverage per grid. This is exactly what a supervisor needs for vector control.
- *Focus investigation.* When a case appears, plan a reactive visit to houses around it. CareGrid can do this for dengue: a positive case triggers a larval survey in the case house and nearby houses.

**Avoid this.**
- Satellite imagery and map tiles are large. Pre-cache only the tiles for assigned grids, at a few zoom levels.
- Do not depend on paid map services. Use OpenStreetMap-based tiles where licensing allows.

### 3.7 SORMAS

**What it is.** An open-source (GPL-3.0) outbreak response system, first built for Ebola in Nigeria [17][17b]. It manages cases, contacts and events, and assigns tasks to staff [17]. It was the first surveillance and outbreak-response tool to score 100% on the Digital Square global goods maturity model [17b].

**Copy this.**
- *Personas and process models.* SORMAS was designed with field workers using design thinking [17]. CareGrid should map real workflows of field staff, volunteers and supervisors before building screens.
- *Event → case → contact → task.* An outbreak (e.g. fever cluster in a grid) becomes an "event". Linked cases and follow-up tasks hang off it.

**Avoid this.**
- SORMAS is built for national outbreak teams. It is too large to adopt for a single research area.

### 3.8 Indian government systems

- **IHIP / IDSP.** IHIP is a web-based near-real-time surveillance platform. It replaced IDSP's older system and was rolled out to all states in April 2021 [18]. It links Syndromic (S), Presumptive (P) and Laboratory (L) forms and covers 33+ conditions [18b]. *Copy:* use IDSP syndromes and case definitions exactly, so CareGrid data match what the district receives. *Avoid:* do not duplicate official reporting. CareGrid is a local research and planning tool.
- **ANMOL / RCH portal / U-WIN.** U-WIN is a name-based registry that records every vaccination for pregnant women and children under the Universal Immunization Programme, and has an offline mode [19][19b]. Vaccination details are also recorded in ANMOL and on paper cards [19b]. *Copy:* use the national immunisation schedule and the same vaccine codes. Store the beneficiary's RCH ID / U-WIN reference if the family consents. *Avoid:* triple entry. Field staff already enter data in several apps. CareGrid must not add a fourth copy without clear value.
- **NP-NCD app.** A tablet/mobile app for ASHAs and ANMs plus web software for facilities, built with MoHFW, Tata Trusts and Dell [20]. ASHAs use the Community Based Assessment Checklist (CBAC) for people aged 30+ [20b]. An offline ASHA app manual exists [20b]. *Copy:* use CBAC questions and scoring for NCD risk.
- **Poshan Tracker.** The Ministry of Women and Child Development's app for anganwadis. Its calculator uses WHO Child Growth Standards for stunting, underweight, wasting and overweight [21]. *Copy:* compute z-scores with WHO standards and the same cut-offs.

### 3.9 Epicollect5

**What it is.** A free form-based app from the EpiCollect line, first published in 2009 for epidemiology and ecology data [22]. Forms can be linked in parent-child hierarchies with location and media [22].

**Copy:** simple parent-child forms with GPS and photos. Good for mapping places (breeding sites, eateries).
**Avoid:** no case follow-up, tasks or role-based access suited to health records.

---

## 4. What makes CHW apps work: evidence

### 4.1 Effectiveness

- **Braun et al. (2013)** reviewed 25 studies. Mobile tools showed some benefit for quality of care, efficiency and programme monitoring. They found major gaps in evidence [24].
- **Agarwal et al. (2015)** reviewed 42 studies. Workers could use phones after short training (hours to a week). Mobile data collection was faster, more complete and had fewer errors. Only two robust studies showed better adherence to treatment algorithms with decision support. Evidence on health outcomes was insufficient [25].
- **WHO (2019) digital health guideline** gave recommendations on uses such as birth and death notification, stock management, targeted client communication, decision support, digital tracking of client health status and services, telemedicine and digital provision of training. WHO stressed that digital tools do not replace a functioning health system, and that evidence on cost is limited [23].
- **Björkman Nyqvist et al. (2019)**, a trial in 214 Ugandan villages, found 27% lower under-5 mortality with a CHW model (Living Goods/BRAC) [32]. Smartphones and an app were added to that programme from 2013 [32]. The trial tested the whole CHW model, not the app alone.

**For CareGrid:** promise data quality and planning benefits, not mortality effects. Measure your own outcomes (coverage, timeliness, completeness, index trends).

### 4.2 Usability and workload

The Cochrane qualitative synthesis by Odendaal et al. (2020, 43 studies) found [26]:
- Health workers liked feeling connected to colleagues. This improved coordination.
- Most preferred mHealth to paper. Some still preferred paper, and **some felt it added work**.
- Poor network and limited electricity were common barriers.
- Some clients trusted workers more when they used phones. Others were suspicious.
- Success depended on the mix of technology, context and people.

**For CareGrid:** keep forms short; prefill known data; never ask the same question twice; let the volunteer do simple tasks (place mapping, container counts) and field staff do clinical ones; design for low battery (dark mode, no constant GPS).

### 4.3 Data quality

- Mobile tools reduce errors and improve completeness when validation is built into forms [25].
- Program rules / constraints at entry are standard in DHIS2 and XLSForm tools [2][15].
- Digital Square's Global Goods Guidebook notes that tool claims are supplied by developers and not independently checked [33]. Apply the same caution to your own dashboards: show data-quality flags next to indicators.

### 4.4 Supervision and feedback

- CHT targets and DHIS2 dashboards give workers and supervisors the same view of progress [9][2].
- Reveal's live coverage maps let supervisors move teams to gaps the same day [12].
- SORMAS assigns tasks to named people with due dates [17].

### 4.5 Sync and connectivity

- Offline-first with later sync is the norm [9][10][1].
- Workers must see what is pending and what failed [2].
- Sync should be manual-trigger plus background when possible. DHIS2 moved away from full sync at every app start because it was slow [8].

### 4.6 Privacy, consent and law

- **India's Digital Personal Data Protection Act, 2023 (Act No. 22 of 2023)** governs digital personal data [34]. Health data of identifiable people, including children, are in scope. Core ideas: lawful purpose, notice and consent, using only the data needed for the stated purpose, accuracy, security safeguards, deleting data when no longer needed, and extra care for children's data (verifiable parental consent). Check the Act and the DPDP Rules 2025 for exact duties before go-live [34][34b].
- **Principles for Digital Development** (refreshed in 2024, stewarded by DIAL) include designing with people, understanding the existing ecosystem, and establishing people-first data practices [35].
- WHO's guideline also warns that digital health must not endanger vulnerable populations [23].
- Research use at AIIMS also needs Institutional Ethics Committee approval and ICMR ethics guidance. This is outside the scope of this review, but consent screens must match the approved protocol.

### 4.7 Local language

- WHO SMART kits and CHT both support translations as part of configuration [4][11].
- CareGrid should ship Telugu and English from day one, with icons for low-literacy volunteers, and store answers as codes so language does not affect analysis.

### 4.8 Vector surveillance and spatial epidemiology

- **Aedes indices.** WHO defines House Index (% houses with larvae/pupae), Container Index (% water-holding containers positive) and Breteau Index (positive containers per 100 houses) [27]. Thresholds like HI 1% or BI 5 have been used for years, but reviews question how well they predict transmission [27b].
- **EWARS.** WHO/TDR's Early Warning and Response System uses alarm indicators (cases, larval indices, rainfall, temperature) to predict district-level dengue outbreaks. It has a web dashboard and an R-based tool [28][29]. TDR reports that the climate-sensitive version can forecast dengue about 12 weeks ahead [29].
- **Hotspot analysis in India.** Studies in Delhi, Karnataka, Tamil Nadu, West Bengal and undivided Andhra Pradesh used Getis-Ord Gi* and Moran's I to find dengue hotspots [36][36b]. Most worked at district or city level. CareGrid's grid-level data would be finer than most published Indian work.

### 4.9 Machine learning for outbreak prediction

- **Leung et al. (2023)** reviewed 99 dengue prediction models from 64 studies; 39.4% used ML. Methods and performance reporting were often inadequate [30].
- **Sylvestre et al. (2022)** found 60% of data-driven studies used ML. Neural networks and decision trees performed best. New data sources were rarely used in practice [31].
- Rainfall, temperature and humidity were the most common predictors [31].

**For CareGrid:** collect a clean grid-week table first (cases by syndrome, HI/CI/BI, rainfall, temperature, visit coverage). Use an EWARS-style threshold model as the baseline. Only replace it with ML if ML is better on held-out weeks. Report sensitivity, positive predictive value and lead time. Keep the AI as a suggestion with reasons, never as an automatic decision.

---

## 5. Best practices for CareGrid (implementation checklist)

**A. Data model and identifiers**
1. Keep a strict hierarchy: Grid → House → Family → Person, plus Grid → Place and Grid → Facility link. Every record has a UUID created on the device, plus a human-readable HDSS-style code.
2. Never reuse or renumber IDs. When a person migrates or dies, close the record with a reason and date; do not delete it.
3. Store every coded answer as a code (not display text). Keep labels in Telugu and English in a separate dictionary.
4. Use national code lists: IDSP syndromes and case definitions, UIP vaccine schedule, CBAC items, WHO growth standards, NHM facility levels (SC/AAM, PHC, CHC, SDH/DH, tertiary).

**B. Forms and logic**
5. Define forms declaratively (XLSForm-like JSON): `relevant`, `constraint`, `constraint_message`, `required`, `calculation`, `choice_filter`.
6. Version every form. Save `form_id` and `form_version` on every record. Old records stay readable after form changes.
7. Validate at entry: ranges for age, weight, height, MUAC, BP; dates not in the future; EDD consistent with LMP; z-score plausibility flags (e.g. |WHZ| > 5).
8. Prefill from previous visits. Ask only what changed.
9. Keep each form short. Split long surveys (house environment, family, person) into sections that can be saved and resumed.

**C. Tasks and visit planning**
10. Generate tasks from rules, not by hand: ANC due, PNC days, vaccines due/overdue, growth monitoring, NCD follow-up, TB DOT checks, fever follow-up, larval re-survey after positive containers.
11. Give each task a due date, an overdue date and a priority score. Sort the daily plan by priority, then by walking order.
12. Compute walking order from house GPS points (nearest-neighbour or simple route heuristic), starting from the worker's current location.
13. Show monthly targets per worker and per grid (households visited, containers checked, children with up-to-date vaccines).

**D. Maps and spatial features**
14. Store grid boundaries as polygons and houses/places as points. Show coverage status colours like Reveal.
15. Record GPS accuracy with every point. Reject or flag points with accuracy worse than a set limit (e.g. > 20 m) or outside the grid polygon.
16. Pre-cache map tiles only for assigned grids. Allow the app to work with no tiles (list view fallback).
17. Map places (breeding sites, drains, water sources, eateries, markets, PDS shops, dumps, animal sheds, schools, anganwadis) with type, status, last-checked date and photo.
18. Link each grid to its nearest facility at each level, with distance and services offered.

**E. Surveillance and interventions**
19. Capture IDSP-style syndromes at household visits. Run simple alert rules per grid-week (e.g. fever cases above a moving baseline).
20. Compute HI, CI and BI per grid per survey round. Show trends, not just one number. Note that indices alone do not predict outbreaks.
21. Run hotspot checks (e.g. count of cases within a radius, or Getis-Ord Gi* when data allow).
22. Every suggested intervention shows: trigger, reason, reference and who should act. A supervisor accepts or rejects it, and the decision is logged.

**F. Offline storage and sync**
23. Store data in durable on-device storage (SQLite via Capacitor; on web, IndexedDB with persistent storage requested). Never rely on browser cache alone.
24. Encrypt data at rest on the device and encrypt backup files. Protect the app with a PIN.
25. Use a sync queue with record-level change tracking (`updated_at`, `updated_by`, `device_id`, `version`).
26. Define conflict rules up front. Suggested: field-level last-writer-wins for simple fields; keep both versions and flag for supervisor review for clinical fields (vaccine dates, pregnancy status, deaths).
27. Show sync status clearly: last sync time, number of pending records, failed records with reasons.
28. Encourage daily sync when back at base, and require at least weekly sync. Block app updates until pending data are uploaded or backed up.
29. Allow export of an encrypted backup file to SD card or PC for areas with no internet.

**G. Security, access and audit**
30. Role-based access: volunteer (place mapping, house environment, no clinical data), field staff (all data for assigned grids), supervisor (read all grids, approve interventions), admin (users, forms).
31. Each user sees only data for assigned grids (like CommCare case sharing groups).
32. Keep an append-only audit trail: who created, edited or viewed sensitive records, when, on which device, old and new values.
33. Auto-lock after inactivity. Allow remote wipe or remote logout of a lost device at next sync.

**H. Consent and privacy (DPDP Act 2023)**
34. Capture consent per family (and per adult where needed) before collecting personal data. Store consent version, date, who consented and a witness if illiterate. Use parental consent for children.
35. Show a short notice in Telugu: what is collected, why, who sees it, how to withdraw.
36. Collect only what each purpose needs. Mark each field as identifying or not. Do not collect Aadhaar unless strictly required by protocol.
37. Pseudonymise data for analysis and AI training (remove names, phone numbers, exact house GPS — use grid IDs or jittered points).
38. Support withdrawal: stop further data collection and handle deletion or anonymisation per the approved protocol.
39. Set retention periods and delete or archive data when they end.

**I. Data quality and supervision**
40. Duplicate detection: same name + sex + age band + house; same phone; same GPS within a few metres for houses.
41. Flag impossible or unlikely values, very short form durations, and many identical answers in a row.
42. Supervisor dashboard: visits per worker per day, coverage per grid, overdue tasks, data-quality flags, sync lag.
43. Supervisor back-checks: randomly select a small share of houses each month for re-visit and compare key answers.

**J. Interoperability and export**
44. Export CSV and JSON for analysis, with a data dictionary.
45. Design a mapping to FHIR resources (Patient, RelatedPerson, Group/Location for house, Observation, Immunization, Encounter) for future export.
46. Use DHIS2-compatible indicator names and org-unit-like codes for grids, so aggregate export to DHIS2 is possible later.
47. Store optional links to national IDs (RCH ID, U-WIN, ABHA) only with consent and only when there is a clear use.

**K. AI layer**
48. Build a clean grid-week dataset first. Start with an EWARS-style baseline. Compare any ML model on held-out weeks and grids.
49. Show AI outputs as risk levels with top contributing factors. A human decides. Log the decision and later outcome for evaluation.
50. Train only on pseudonymised, aggregated data. Document model version, training period and performance.

**L. People and process**
51. Co-design screens with field staff and volunteers. Test on the cheapest phones used in the field, outdoors, with low battery.
52. Train in short sessions with practice data. Provide a training mode that never syncs.
53. Measure workload: time per form and visits per day. Remove questions that are not used for any decision.

---

## 6. References

All URLs were checked in December 2026. Some government and project pages change often; access dates are December 2026.

1. DHIS2. Android Capture app overview (implementation guide). https://docs.dhis2.org/en/implement/android-implementation/android-capture-overview.html (English content also served on localised paths such as https://docs.dhis2.org/ar/implement/android-implementation/android-capture-overview.html)
2. DHIS2. DHIS2 Android Configuration Guide. https://docs.dhis2.org/en/full/implement/dhis2-android-configuration-guide.html ; DHIS2 Android landing page: https://dhis2.org/android/
3. OpenSRP. OpenSRP 2 / FHIR Core (GitHub repository, Apache-2.0). https://github.com/opensrp/fhircore ; topic page: https://github.com/topics/opensrp
4. World Health Organization. SMART Guidelines. https://smart.who.int/ ; WHO. Enabling FHIR-based SMART guidelines natively on Android devices. https://www.who.int/teams/digital-health-and-innovation/smart-guidelines/fhir-based-smart-guidelines
5. DHIS2 Academy. Learner's guide to Android Capture (Tracker Use Academy). https://docs.dhis2.org/en/topics/training-docs/tracker-use-academy/tracker-capture-android/traineraposs-guide-to-tracker-capture-android.html
6. Dimagi. Case Sharing (CommCare Help Site). https://dimagi.atlassian.net/wiki/spaces/commcarepublic/pages/2143957537/Case+Sharing ; Managing Case Sharing & Data Access in Organizations: https://dimagi.atlassian.net/wiki/spaces/commcarepublic/pages/2918482012 ; CommCare case management: https://commcare.dimagi.com/case-management/
7. DHIS2. WHO Health Data Toolkit. https://dhis2.org/who-dq/ ; WHO Integrated Data Platform: https://www.who.int/tools/who-integrated-data-platform
8. DHIS2. Android app version 2.7 release notes. https://docs.dhis2.org/en/implement/software-release-information/android-app-releases/dhis-core-version-239/android-app-version-270/release-notes.html
   8b. DHIS2 Developers. Android SDK workflow. https://developers.dhis2.org/docs/mobile/android-sdk/workflow
9. Community Health Toolkit. Offline-First in the CHT. https://docs.communityhealthtoolkit.org/technical-overview/concepts/offline-first/
   9b. Community Health Toolkit. Tasks overview. https://docs.communityhealthtoolkit.org/building/tasks/tasks-overview/ ; Simple tasks tutorial: https://docs.communityhealthtoolkit.org/building/tasks/simple-tasks/
10. Community Health Toolkit. Data (technical overview: CouchDB/PouchDB replication). https://docs.communityhealthtoolkit.org/technical-overview/data/
11. Medic. cht-core (GitHub repository). https://github.com/medic/cht-core ; Digital Public Goods registry entry: https://www.digitalpublicgoods.net/r/community-health-toolkit
12. Akros. Spatial intelligence platform Reveal empowers Angola NMCP, MENTOR Initiative and E8 (Medium). https://medium.com/@AkrosGlobal/spatial-intelligence-platform-reveal-empowers-angola-nmcp-mentor-initiative-and-e8-to-achieve-f6c11a71faf1 ; Esri. Seeking to eradicate malaria, Zambia turns to geospatial data. https://www.esri.com/about/newsroom/arcnews/seeking-to-eradicate-malaria-zambia-turns-to-geospatial-data
    12b. UNDP Digital X. Reveal. https://digitalx.undp.org/catalogs/reveal.html
13. Keating J, Yukich JO, Miller JM, Scates S, Hamainza B, Eisele TP, Bennett A. Retrospective evaluation of the effectiveness of indoor residual spray with pirimiphos-methyl (Actellic) on malaria transmission in Zambia. *Malaria Journal*. 2021;20:173. doi:10.1186/s12936-021-03710-5. https://pmc.ncbi.nlm.nih.gov/articles/PMC8017828
14. ODK. Form Logic. https://docs.getodk.org/form-logic ; XLSForm. https://xlsform.org/en/
15. KoboToolbox. Adding constraints in XLSForm. https://support.kobotoolbox.org/constraints_xls.html
16. KoboToolbox. Collecting data using web forms. https://support.kobotoolbox.org/data_through_webforms.html ; What is KoboToolbox: https://kobotoolbox-documentation.readthedocs.io/en/latest/welcome.html ; Enketo: https://enketo.org/about
17. Fähnrich C, et al. Surveillance and Outbreak Response Management System (SORMAS) to support the control of the Ebola virus disease outbreak in West Africa. *Eurosurveillance*. 2015;20(12). Listed at SORMAS publications: https://www.sormas.org/learn/publications
    17b. Tom-Aba D, et al. The Surveillance Outbreak Response Management and Analysis System (SORMAS): Digital Health Global Goods Maturity Assessment. *JMIR Public Health and Surveillance*. 2020;6(2):e15860. doi:10.2196/15860. https://pmc.ncbi.nlm.nih.gov/articles/PMC7221633 ; SORMAS FAQ (licence): https://www.sormas.org/faq/
18. WHO India. Next-gen digital platform launched pan India to accelerate outbreak response (14 April 2021). https://www.who.int/india/news/item/14-04-2021-next-gen-digital-platform-launched-pan-india-to-accelerate-outbreak-response
    18b. Ministry of Health and Family Welfare. IDSP-IHIP portal. https://ihip.mohfw.gov.in/idsp ; MoHFW presentation on IHIP (2018): https://www.fssai.gov.in/upload/uploadfiles/files/MoHFW_Secretary_Presentation_IHIP_WHO_10_05_2018.pdf
19. Press Information Bureau. U-WIN update (MoHFW, November 2024). https://pib.gov.in/PressReleasePage.aspx?PRID=2079025 ; National Portal of India: U-WIN platform. https://www.india.gov.in/website-u-win-platform
    19b. Gavi VaccinesWork. The world's largest immunisation programme is going massively, ambitiously digital. https://www.gavi.org/vaccineswork/worlds-largest-immunisation-programme-going-massively-ambitiously-digital ; Vikaspedia. U-WIN portal. https://vikaspedia.in/health/health-care-innovations/u-win-portal
20. Ministry of Health and Family Welfare. NP-NCD Operational Guidelines. https://www.mohfw.gov.in/sites/default/files/NP-NCD%20Operational%20Guidelines_0.pdf
    20b. National Health Mission. Training Modules NCDs (2025-26). https://nhm.gov.in/New-Update-2025-26/Whats-new/Training-Modules-NCDs.pdf ; NHSRC. A training, process and impact evaluation of utilizing ASHAs for NCD screening. https://nhsrcindia.org/sites/default/files/IRHSS_%20A%20Training%2C%20Process%2C%20and%20Impact%20Evaluation%20of%20Utilizing%20ASHAs%20for%20NCD%20Screening.pdf
21. Ministry of Women and Child Development. Poshan Tracker process flow. https://wcd.nic.in/poshan/PoshanTracker/Poshan_Tracker_Process_Flow.pdf ; PIB release on Poshan Tracker: https://pib.gov.in/PressReleasePage.aspx?PRID=2199403
22. Aanensen DM, Huntley DM, Feil EJ, al-Own F, Spratt BG. EpiCollect: linking smartphones to web applications for epidemiology, ecology and community data collection. *PLoS ONE*. 2009;4(9):e6968. doi:10.1371/journal.pone.0006968 ; Epicollect5: https://five.epicollect.net
23. World Health Organization. WHO guideline: recommendations on digital interventions for health system strengthening. Geneva: WHO; 2019. https://www.who.int/publications/i/item/9789241550505 ; news release: https://www.who.int/news-room/detail/17-04-2019-who-releases-first-guideline-on-digital-health-interventions
24. Braun R, Catalani C, Wimbush J, Israelski D. Community health workers and mobile technology: a systematic review of the literature. *PLoS ONE*. 2013;8(6):e65772. doi:10.1371/journal.pone.0065772. https://pmc.ncbi.nlm.nih.gov/articles/PMC3680423
25. Agarwal S, Perry HB, Long LA, Labrique AB. Evidence on feasibility and effective use of mHealth strategies by frontline health workers in developing countries: systematic review. *Tropical Medicine & International Health*. 2015;20(8):1003-1014. doi:10.1111/tmi.12525. https://chwcentral.org/resources/evidence-on-feasibility-and-effective-use-of-mhealth-strategies-by-frontline-health-workers-in-developing-countries-systematic-review/
26. Odendaal WA, Anstey Watkins J, Leon N, Goudge J, Griffiths F, Tomlinson M, Daniels K. Health workers' perceptions and experiences of using mHealth technologies to deliver primary healthcare services: a qualitative evidence synthesis. *Cochrane Database of Systematic Reviews*. 2020;(3):CD011942. doi:10.1002/14651858.CD011942.pub2. https://pmc.ncbi.nlm.nih.gov/articles/PMC7098082/
27. World Health Organization. Dengue: monitoring and evaluation of programmes (vector indices). https://www.who.int/teams/control-of-neglected-tropical-diseases/dengue-and-severe-dengue/monitoring-and-evaluation-of-programmes ; WHO/TDR. Dengue: guidelines for diagnosis, treatment, prevention and control. 2009. https://www.who.int/publications/i/item/9789241547871
    27b. Bowman LR, Runge-Ranzinger S, McCall PJ. Assessing the relationship between vector indices and dengue transmission: a systematic review of the evidence. *PLoS Neglected Tropical Diseases*. 2014;8(5):e2848. https://archive.lstmed.ac.uk/3696/1/Plos_NTD_8_5_e2848.pdf
28. WHO/TDR. Operational guide using the web-based dashboard: Early Warning and Response System (EWARS) for dengue outbreaks. https://tdr.who.int/publications/i/item/operational-guide-using-the-web-based-dashboard-early-warning-and-response-system-(ewars)-for-dengue-outbreaks ; Hussain-Alkhateeb L, et al. Early warning and response system (EWARS) for dengue outbreaks: recent advancements towards widespread applications in critical settings. *PLoS ONE*. 2018. https://pmc.ncbi.nlm.nih.gov/articles/PMC5935393
29. WHO/TDR. Early Warning and Response System for climate-sensitive diseases (EWARS-csd). https://tdr.who.int/activities/ewars-csd
30. Leung XY, Islam RM, Adhami M, Ilic D, McDonald L, Palawaththa S, Diug B, Munshi SU, Karim MN. A systematic review of dengue outbreak prediction models: current scenario and future directions. *PLoS Neglected Tropical Diseases*. 2023;17(2):e0010631. doi:10.1371/journal.pntd.0010631. https://pmc.ncbi.nlm.nih.gov/articles/PMC9956653/
31. Sylvestre E, Joachim C, Cécilia-Joseph E, Bouzillé G, Campillo-Gimenez B, Cuggia M, Cabié A. Data-driven methods for dengue prediction and surveillance using real-world and Big Data: a systematic review. *PLoS Neglected Tropical Diseases*. 2022;16(1):e0010056. doi:10.1371/journal.pntd.0010056. https://pmc.ncbi.nlm.nih.gov/articles/PMC8740963
32. Björkman Nyqvist M, Guariso A, Svensson J, Yanagizawa-Drott D. Reducing child mortality in the last mile: experimental evidence on community health promoters in Uganda. *American Economic Journal: Applied Economics*. 2019;11(3):155-192. doi:10.1257/app.20170201. https://www.aeaweb.org/doi/10.1257/app.20170201
33. Digital Square. Global Goods Guidebook, Version 4.0 (2023). https://digitalsquare.org/s/Global-Goods-Guidebook-Version-40_FINAL-for-publishing.pdf ; Digital health global goods: https://digitalsquare.org/digital-health-global-goods
34. Government of India. The Digital Personal Data Protection Act, 2023 (Act No. 22 of 2023). India Code. https://www.indiacode.nic.in/bitstream/123456789/22037/2/a2023-22.pdf
    34b. Digital India / MeitY. DPDP Act 2023 and DPDP Rules 2025. https://digitalindia.gov.in/dpdp
35. Principles for Digital Development (DIAL). https://digitalprinciples.org/ ; The Principles for Digital Development have been refreshed for the next decade (2024): https://digitalprinciples.org/2024/03/29/the-principles-for-digital-development-have-been-refreshed-for-the-next-decade-heres-how/
36. Spatial epidemiology of dengue and chikungunya in Karnataka using GIS-based analysis. *Global Health Action*. 2025. https://pmc.ncbi.nlm.nih.gov/articles/PMC12372493/ ; Spatiotemporal dengue hotspots in Delhi (BMJ Open, 2021): https://pmc.ncbi.nlm.nih.gov/articles/PMC7925904
    36b. Hotspot analysis of dengue in Andhra Pradesh, 2011-2013. *Parasite Epidemiology and Control*. 2018. https://doaj.org/article/66e92444483a4056b74e3be07dd12fec
37. World Health Organization. Classification of digital interventions, services and applications in health, 2nd ed. (2023). https://www.who.int/news/item/07-11-2023-who-publishes-the-second-edition-of-the-classification-of-digital-interventions--services-and-applications-in-health ; v1.0 (2018): https://www.who.int/publications/i/item/WHO-RHR-18.06

**Note on the WHO Classification [37].** CareGrid's functions map to these classification areas: client identification and registration, health worker decision support, digital tracking of client health status and services (with alerts and reminders), data collection and reporting, location mapping (households, facilities, hazards), and public-health event notification. Using this vocabulary in protocols and grant reports makes CareGrid easier to compare with other tools.

**Limits of this review.** This is a rapid, structured review, not a formal systematic review. Some author lists marked "et al." were shortened because we did not confirm every name. Vendor and government pages describe intended features; actual field performance may differ. Figures from Akros on Reveal's impact are self-reported. Check the DPDP Rules 2025 and your ethics approval before finalising consent and retention rules.
