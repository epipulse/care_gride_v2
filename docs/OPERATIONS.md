# Operations: identification, field response, medicines and supplies, teams, records, site types

## 1. Identification without biometrics (`ids.js`)

- **QR health card.** Each card holds only `CG:P:<record code>` (person) or `CG:F:<code>` (family). There is no name or health data in the QR, so a lost card reveals nothing.
  - **Printing:** on the house, place or person page, tap 🪪 Cards → 🖨 Print on A4. One family card plus one card per member.
  - **Scanning:** 📷 Scan opens the record. If you start from a place, the scan also records "done at" that place.
  - A card scanned from a merged record opens the kept record.
- **ID numbers people already carry** are stored with consent: RCH / MCP, ABHA, school PEN / UDISE+, e-Shram UAN and ESI number.
  - Lengths are checked and you are warned if one looks wrong, but saving is never blocked.
  - **Aadhaar numbers are not stored.**
- **Printer:** no special printer is needed.

  | Option | Cost | Notes |
  |---|---|---|
  | Office laser or ink-jet + A4 sticker sheets or 250 gsm card | ₹5–10 per sheet of 12 cards | Laminate cards in a local shop (₹5–10 each), or stick them on the MCP card / school ID |
  | Thermal label printer (Bluetooth / USB, e.g. 50 × 30 mm) | ₹3,000–8,000 | Only worth it for hundreds of cards a week. Labels fade in heat and sun; laminate them |
  | Print shop | ₹2–5 per card on PVC | For a whole village at once; send the PDF from the print screen |

## 2. Location-based field response (`respond.js`)

| Trigger | Ring | Steps (tick themselves from what is recorded) | Supplies worked out |
|---|---|---|---|
| Breeding site with larvae / pupae | Typical flight range of that mosquito (Aedes 150 m, Anopheles / Culex 1 km, JE vectors 2 km) | Source reduction / larvicide at the site → container check + IEC in ring houses → fever enquiry for ring people → 7-day recheck | Temephos or Bti per positive container, leaflets, RDTs (Anopheles) |
| Dengue / chikungunya / zika case | 100 m | Fever survey → NS1 / IgM referral → source reduction of sites in range → IEC | Temephos, paracetamol, leaflets |
| Malaria / JE / filaria case | 500 m | Fever survey → RDT / smear for every fever → source reduction → bed nets | RDTs, LLINs (1 per 2 people), paracetamol |
| Diarrhoea, cholera, typhoid, hepatitis A / E | 100 m, plus houses within 1 km using the same unsafe kind of source | ORS + zinc for the case → case search → test and chlorinate the source (≥0.2 ppm at the tap) → hygiene IEC | ORS, zinc, chlorine tablets, leaflets |
| TB | Household | Contact screening → TB preventive treatment → Ni-kshay notification | Sputum containers |

**Status**

| Status | Meaning |
|---|---|
| Open | No step done yet |
| Actioned | Some steps done |
| Verified | The site was negative on recheck, or no new case appeared in the ring for 14 days |
| Stalled | Untreated for more than 10 days, or new cases keep appearing |

Ring sizes are planning values; follow the district VBD / IDSP officer where they differ. Open responses show on the grid's Alerts tab, and on the page of every person and house inside a ring.

## 3. Medicines and supplies (`stock.js`)

- **Store tree:** district → CHC / block → PHC → sub-centre / AAM → ASHA / volunteer kit (plus camp kits).
- **Ledger.** Every receipt, issue, dispensing, use at a site, expiry, damage or count correction is one line, never edited. Stock is worked out from the ledger, so syncing never loses stock.
  - An issue is "arriving" until the receiving store taps **Received**.
- **Batches and expiry.** The earliest-expiring usable batch is issued first (FEFO). Expired stock is never issued and raises an alert. Batches expiring within 90 days are flagged.
- **Min–max.** These are planning defaults; change them per store if your state's DVDMS settings differ.

  | Store | Min–max (months of stock) |
  |---|---|
  | District | 3–6 |
  | CHC | 2–4 |
  | PHC | 1–3 |
  | Sub-centre | 1–2 |
  | Kit | 0.5–1 |

  **Indent** = maximum + what open field responses need − stock − arriving. It can be exported as CSV, or issued straight from the parent store.
- **Higher-level view:** each store shows its own stock and everything below it.
- **Redistribution before ordering.** Stock above the maximum, or that will expire before it can be used, is matched to stores that are short. The same parent is tried first.
- **Linked to people and places.** Medicines given are recorded on the person; larvicide and chlorine are recorded on the site. The person's page and health record show them.
- **Coverage figures:** IFA in pregnancy, calcium, deworming 1–19 years, weekly IFA for adolescents, and ORS and zinc for diarrhoea.

## 4. Teams, kits and the manager plan (`logistics.js`)

| Team | Who | Kit (equipment, checked / calibrated) | Supplies per unit of work |
|---|---|---|---|
| 🚶 House-to-house enumerator | ASHA / volunteer | Phone + power bank, BP monitor, glucometer, thermometer, weighing scale, length board, MUAC tapes, torch + larva dipper, ASHA drug kit, sharps box, IEC flip book, QR cards, consent sheets | Leaflet per house, QR card per new person, consent sheet per new family |
| 🌫 Environment surveillance | Health inspector / MPW + volunteer | Class 2 sound meter + calibrator, PM2.5 sensor, thermo-hygrometer / WBGT, H2S and residual chlorine kits, larva dipper / vials, GPS phone | H2S vial and chlorine test per water source, batteries per point, vials per site |
| 🦺 Occupational hygiene | Occupational health MO / hygienist + technician | Sound meter (dosimeter if available), dust monitor, lux meter, WBGT, spirometer + 3 L syringe, screening audiometer, BP, glucometer, Snellen + Ishihara, respirators | Mouthpiece per spirometry, leaflets and demo respirators per workplace |
| 🏕 Screening camp | CHO / MO + ANM + helpers | Privacy screen, BP monitors, glucometer, haemoglobinometer, VIA set, Snellen chart, sharps / waste bags, referral slips | By test: strip + lancet + swab (sugar, Hb, sickle), VIA set + gloves, tongue depressor |
| 🚨 Field response / vector control | MPW / insect collector + volunteer | Larva dippers, sprayer / measuring cups, RDTs and slides, ORS / zinc / chlorine, leaflets, house-marking stickers | From each open response |

The **manager plan** (🗓) covers 7, 30 or 90 days for a grid. It works out:

- house visits due;
- noise / PM2.5 / heat rounds at the fixed points, using the seasonal interval;
- monthly water source tests;
- breeding rechecks;
- Aedes surveys (every 2 weeks in the rainy season);
- workplaces due and exposure-based worker tests;
- screening camps;
- open field responses.

It turns these into **team-days** (planning rates: 15 houses, 50 camp people or 8 measurement points a day) and **supplies**. It then compares the supplies with a chosen store; the shortfall can be issued from the parent store or exported as CSV.

Each team's kit list and its calibration checks are shown with its activities.

## 5. Health records and registers (`records.js`)

- **Person health record (📄).** Printable: IDs, conditions, growth, vaccines, screenings, assessments and work exams, medicines given and illness, each with where it was done.
- **School health register:** class / roll, height / weight / BMI, vision, Hb, deworming (6-monthly), weekly IFA, Td 10/16, and referrals.
- **Anganwadi register:** growth z-scores, vaccines due / missed, vitamin A, IFA syrup, deworming, and illness in the last 3 months.
- **Worker health register (OSH):**
  - role / ID, exposures and years, pre-placement exam;
  - spirometry, audiometry, ILO chest X-ray, BP / sugar;
  - fitness, next exam due, respirator issued, notifiable disease (and whether it was reported).
- **Employer copy:** fitness, restrictions and next exam only. Diagnoses and test results stay with the health team.
- **Work fitness examination (MO form):** pre-placement / periodic / return to work / exit, test results, fitness decision, restrictions, notifiable disease and reporting, and next due date.
- Cells are yellow when something is due or missing and red when it is abnormal or overdue. Every register exports to CSV and prints.

## 6. Open-ended site types (`sitetypes.js`)

🧩 **Site types** lets a supervisor add any kind of map entry without changing the code. Each type has:

- a name, icon and colour;
- fields, one line each in the format `Question | type | options (* = a problem) | why`;
- a list of problems to tick;
- an optional distance from houses, with a limit.

The type then gets an add button, inspection form, map pins and alerts. Its dashboard shows:

- open sites and those needing action;
- % of houses within the limit, with a list of far houses;
- totals of numbers over 30 days of inspections (e.g. **kg of garbage collected**);
- counts of each answer.

The house page shows the distance to the nearest site of each type. Custom place forms can target them.

**Templates:**

| Template | Records | House distance limit |
|---|---|---|
| Garbage bin / collection point | Bin type, capacity, collection frequency, kg collected, by whom, condition | 100 m |
| Ration shop (PDS) | Food availability: open, days open, items, stock-outs, ePoS problems | 1 km |
| Vegetable / fruit / fish seller | Food groups sold, days a week, prices | 500 m |
| Community toilet | In use, water, cleaning, lighting | — |
| Animal / poultry shed | Animals (pigs → JE), dung handling, sick animals | — |

## 7. Animal health: One Health (`animals.js`)

**Household animals.** House page → 🐾 **+ Animals**. Record one entry per kind of animal:
- how many, and where they are kept at night: inside the living house, attached to the house, a separate shed in the compound, a shed away from the house, or free-roaming
- distance from the house, or stand at the shed and record its GPS
- last vaccinations, from a planning schedule; follow the veterinary officer (VO)
- sick animals and deaths in the last 30 days, and signs seen
- whether milk is drunk unboiled, whether animals are slaughtered at home, and what happens to dung
- whether sick or dead animals were reported to the VO

| Signal | What the app does |
|---|---|
| Sudden deaths in cattle, goats or sheep | **Urgent:** suspect anthrax. Do not open the carcass. Tell the VO. |
| 3 or more poultry deaths a month, or birds with twisted necks; dead crows | **Urgent:** possible avian influenza. Tell the VO. Fever and cough watch for 10 days. 2 or more such houses, or 3 dead crows, raises a grid alert. |
| Animal changes behaviour or bites | **Urgent:** possible rabies. Anyone exposed needs the vaccine the same day. |
| Abortions in animals | Possible brucellosis. Gloves; boil milk; tell the VO. |
| Pigs within 50 m of a house | JE risk. Move the pigs; mosquito control; JE vaccine for children. |
| Animals kept inside the house; raw milk; dung cakes used as fuel | Advice for the family |
| Pet dog or cat with no rabies vaccine this year | Advice for the family; counts towards coverage |

**Free-roaming animals** (🐕 *count spot*, a place type). Count street dogs, cats, monkeys, pigs, stray cattle, rats, birds and bats at the same spots, at the same time of day, each round. Record:
- dead animals, and aggressive or sick animals
- ear-notched dogs (sterilised) and collared or painted dogs (vaccinated)
- what feeds them, e.g. garbage or meat-shop waste
- bites at that spot

The grid shows % sterilised and % vaccinated against the 70% target (ABC Rules 2023, NAPRE). It also flags bite hotspots, many rats (leptospirosis) and monkey deaths (KFD in the Western Ghats).

**Animal bite follow-up** (NRCP 2019). This form appears on a person's page after a dog-bite report. It records:
- category I, II or III, and whether the wound was washed
- intradermal or intramuscular schedule, and doses received
- rabies immunoglobulin (RIG) for category III, and the animal after 10 days

The next dose date becomes an alert. Previously vaccinated people need 2 doses and no RIG. Rodent bites need no rabies vaccine.

**Snake bites, stings and wild animals** (`www/js/bites.js`). Report these as an illness: *snake bite*, *scorpion sting*, *injury by a wild or large animal*, *bee / wasp sting*.

| Event | Alert | Follow-up form |
|---|---|---|
| Snake bite, last 3 days | 🚑 Emergency, top of the alerts: 108, first aid, nearest facility listed with anti-snake venom | Time to care, danger signs, venom, late reaction, wound, disability. Visits at about day 7 (if venom was given) and day 30 |
| Scorpion sting, last 2 days | Emergency for a child or unknown age; other adults the same day | Danger signs, time to care, treatment, outcome |
| Wild or large animal injury | Urgent: wound care, rabies vaccine, forest department | Animal and injury. A mammal bite or scratch also opens the rabies form |
| Bee / wasp sting | Allergic-reaction warning for a day | None |

- **Two first-aid rules that must never be mixed:** wash a dog, monkey or wild-pig bite with soap and water for 15 minutes; **do not wash**, cut, suck or tie a snake bite (MoHFW 2017).
- The nearest facility is only as good as the list: tick *Anti-snake venom* under the services of each facility that has it, and call before sending someone.
- **House check:** *Snake and scorpion risk check* on each house page, once a year, best before the monsoon. The points are a planning aid, not a tested score.
- **Map:** the layer *Bites and stings (1 year)* marks the houses; the place type *Snake / wild animal spot* marks where animals are seen. Two or more snake bites or scorpion stings in a grid in a year raise a hotspot alert.
- **Families** can report a snake bite, a sting, or a wild animal seen. Sightings go to the forest department after the volunteer checks them.
- The app states no drug doses. **A clinician should check the wording before field use**, above all for scorpion stings: no national first-aid guideline was found for them.

**Does AI help with animal surveillance?** Partly.

Useful now:
- counting and naming species in photos taken at count spots, or from camera traps
- spotting dead birds in photos

Not reliable:
- recognising individual dogs
- diagnosing disease from a photo, such as lumpy skin or mange. The AI may flag it; the VO decides.

The structured counts and alerts above do most of the work. Photo counting can reuse the meal-photo AI script later.

## 8. Food environment and family nutrition (`food.js`)

**Shops are built-in place types.** Each has an FSSAI hygiene checklist, what is available, prices, and the shop's UPI ID.

| Shop | Checklist highlights | House distance shown |
|---|---|---|
| 🍗 Meat / chicken / fish | Live birds and bird deaths this week (≥3 is an urgent avian-flu alert); where slaughter happens; waste thrown in the open (feeds dogs, crows and rats); cold storage | 1 km |
| 🏪 Grocery / kirana | Staples available today; fortified (+F) foods; expired items; non-iodised salt; snacks near schools | 500 m |
| 🥬 Vegetable / fruit | Greens and fruit available; days a week; carbide ripening; produce washed in dirty water | 500 m |
| 🥛 Milk booth / dairy | Loose milk in open cans; no cooling; watery milk; dirty cans | 500 m |
| 🍽 Restaurant / hotel / mess | Food handlers (cap, clean clothes, not sick); oil reused many times; food uncovered; drinking water; utensils washed in dirty water; newspaper on food; artificial colour; FSSAI hygiene rating displayed | 1 km |
| 🥡 Cloud kitchen / home kitchen | As restaurants, plus where it runs from (home or commercial), how orders come (Swiggy / Zomato, ONDC, WhatsApp), hot food in thin plastic, food cooked hours before delivery | 2 km |
| 🥟 Street food / tiffin / tea / juice stall | As restaurants, plus water source, ice of unknown source, stall next to a drain; fixed or moving cart | 500 m |
| 🥐 Bakery / sweet shop | Labels and expiry dates; artificial colour; flies; reused fat | 1 km |

Grocery, vegetable, meat and milk sellers are the everyday ones: the grid flags them when fewer than half the houses have one nearby. Restaurants, cloud kitchens, stalls and bakeries are counted and checked but not flagged for distance.

Ready-made food (meals plate, biryani, tiffin, chapati, parotta, fried snacks, egg / meat / fish dishes, fried rice and noodles, burgers and pizza, tea, juice, sweets, bakery items) is counted per plate, piece or cup with rough averages of common recipes, so energy from eating out is an estimate.

**When the seller does not keep a record, the payer does.** Many shopkeepers and vendors will not update CareGrid every time, and that is fine. The family records what it paid for, on its own phone (or the volunteer does):
- choose the seller: one on CareGrid, or the kind of seller (any of the above, or a market, online shop or relative) and its name
- **either** list the items (groceries or ready food, quantity, price)
- **or** take a photo of the bill or of the food and type the amount paid

The local AI (NAS admin page → Local AI) reads bill and food photos into an item list. The family or volunteer checks it and taps **Use this list**, or **Enter / correct items**. Until then the amount counts as food spending, and the family food page says how many purchases are still waiting for items. If a shop on CareGrid has already recorded a sale to the family that day, the family is asked before saving a second one.

Shops keep a price list or menu (restaurants and stalls get a menu of ready food) only if they want to, and untick "in stock" when something runs out.

**Recording food.** Records can come from three places:
- **Shop counter:** the shopkeeper scans the family's QR card.
- **Family:** the mother enters it on her phone.
- **Staff:** a health worker enters it.

PDS ration, own farm or garden, and Anganwadi or school food are entered the same way.

**Stock check before the next purchase.** Note what is left of each food and what was thrown away.

> Eaten = left at the last check + bought − left now − thrown away

The first check only sets the starting stock. Until there are two checks, purchases stand in for what was eaten.

**Meal photo.** The mother photographs the plate or pot, food only with no faces. The photo is shrunk to about 60–100 KB. She ticks the food groups herself. `scripts/ai-meals.js` runs Ollama on the office laptop to suggest groups; the family or staff accept them with one tap.

AI is good at naming food groups. Its calorie estimates for mixed Indian dishes are often 30–50% off, so calories come from purchases and stock checks, not photos.

**Family food page (🧺)** shows the last 30 days:
- energy and protein against ICMR-NIN 2020 needs, adding up each member's age, sex, pregnancy and breastfeeding
- food groups bought out of 12, and days with milk, egg, meat or fish
- oil, sugar and salt per person per day
- spend per person per day, and the share spent on snacks and sugary drinks
- the share thrown away
- groups per day from the meal log

"Too few to judge" is shown until there are two stock checks, or at least 4 records over 14 days. Food bought is not food eaten by each person, so confirm a low result with a 24-hour recall and a child growth check.

**Grid view:**
- shops by kind, and % of houses within reach of each
- average prices
- sellers that need action
- families recording food, and families under 70% of energy needs
- meals logged

**Which works better, mothers' photos or shop records?** Use both, and start with families.
- Mothers' photos and ticks give daily dietary diversity at no cost to shops.
- Family or staff purchase entries with stock checks give quantities, so energy and protein.
- Shops join one by one. They get a free sales record and a UPI QR with the amount filled in.

You do not need every shop. Each family's record is complete as long as the family or staff enter what the shops did not.

### Shop and family phones
Settings → **How this phone is used** → Shop counter or Family, then Home → **Connect this phone** (section 10). A shop phone keeps only card codes and items, never names or health data.

### UPI
On the sale screen, *Paid by: UPI* shows a standard UPI QR (NPCI `upi://pay`) for the shop's own UPI ID, with the bill amount filled in. The customer pays from their own UPI app, straight from their bank to the shop's bank.

CareGrid never touches or holds the money, and it cannot see whether the payment went through. The shopkeeper ticks "paid by UPI" and can note the UPI reference number. The customer's UPI ID and bank details are never stored.

## 9. People met at a school, workplace, Anganwadi or camp, before the house visit (`links.js`)

1. At the place, use **+ Add a person**. Search first by name, age, sex, phone, parent or spouse name, or an ID number. The same PEN, MCP/RCH, ABHA, e-Shram or ESI number is an exact match.
2. If nobody is found, add them as *house not known yet*. Record:
   - the parent or spouse name
   - phone
   - village or area
   - any ID they carry
   - the place's own number: roll number, employee number or camp token

   Screen them and fill the RBSK or other forms as usual; results are saved on this record, marked with where they were done. **Give a QR card on the spot** if possible.
3. On any later house visit, by you or another volunteer, the person can be found in three ways:
   - the **Houses** tab lists everyone met elsewhere whose house is not known
   - each **house page** shows *Met elsewhere, may live here* when a member's name matches the recorded parent or spouse name, the phone matches, or a member looks like the same person
   - scanning the QR card at the house opens the record
4. Then tap one of:
   - **Add to family of …**: the person gets their HDSS ID, and every school, workplace or camp result stays on the record
   - **Same as …: merge**: use this if the family already listed them

## 10. Family, shop and department phones; the team inbox (`community.js`)
One app, four uses (Settings → How this phone is used). Each phone connects by asking to join; a volunteer approves (see STORAGE.md for what each phone can send and see).

**Family phone**
- 🙋 **Ask for a service:** home visit for a sick person, BP / sugar check, medicine refill, pregnancy check, child vaccination, child growth, help for an elderly person, someone to talk to, help with a scheme or certificate, mosquito spraying. It says for whom, how soon, a phone number and the best time. Emergencies are not requests: the screen shows 108 and 112.
- 📍 **Report a problem or map a place:** mosquito breeding, garbage, drains, water problems, dead animals or birds, stray animals, unhygienic food shops, any place (school, temple, workplace…), and changes in the family (birth, death, moved in or out, new phone). Families stand at the place, the phone records the location, they take a photo (no faces) and fill **the same questions the enumerator uses** for that kind of place.
- 🛒 **Order groceries** from shops that have joined, nearest first, with their hygiene grade, price list and stock. Pickup or home delivery; pay the shop by cash or UPI on delivery. **Orders go straight to the shop; nobody checks them.** The health team does not see orders, only the sale once delivered (for family nutrition).
- 📨 **What we sent:** the status of every report, request and order. Food records and meal photos as before.

**Volunteer: 📥 Inbox** (team app, linked from Home)
- **Service requests:** "I will do it" (the family sees your name), Done (with a note), or Cannot (tell them why or where to go). Requests for today come first.
- **Reports to check:** photo, location (open in maps), what the family ticked, what the AI sees, and whether the place is already mapped nearby. **Accept** puts it on the map (or joins it to the place already there) and sends it to a department; **Reject** tells the family why. Family changes are accepted and updated at the next visit.
- **Fixed by departments:** compare the before and after photos; **Confirm fixed** closes the report (and the breeding site or garbage dump on the map), **Not fixed** sends it back.
- **Phones asking to join:** families (the app shows whether the phone is on the family record), shops (approving puts the shop on the map and opens its hygiene check), departments.

**Shop phone**
- New sale (scan the family card, UPI QR with the amount); 📥 orders (accept, ready, delivered and paid, cannot supply); a delivered order becomes a sale.
- 📋 Price list and stock: families see it. 📒 Credit book (udhaar): balances per customer; only the shop sees it. 📊 Sales: today, 7 and 30 days, UPI share, best sellers.
- 🏅 Grade and poster: the hygiene grade from the volunteer's last check (A no problems, B one or two, C three or more), what to fix to reach A, and a printable poster with the grade and the shop's UPI QR.
- **Why shops join:** a free sales and credit book, orders from families nearby, the UPI QR, their grade shown to families (checked shops first), sales totals, help with FSSAI registration and food safety, and their price list in front of families.

**Department phone** (municipal / panchayat sanitation, veterinary, water supply, forest)
- Only problems the volunteer has checked and sent to that department, oldest and most urgent first, with days open and an **overdue** mark (garbage after 2 days, drains 3, water 2, breeding sites 7, dead animals 1).
- Each shows the place, landmark, photo, what is wrong and the volunteer's note, never who reported it. **Open in maps**, **Work started**, **Mark fixed** (a photo after the work is required). The volunteer confirms.
- Use the counts (to do, overdue, fixed in 30 days) in the monthly convergence meeting.

## 11. Reminders, points and gifts, and the doctor / ANM link (`engage.js`, `community.js`)

**Neighbourhood events.** Families can report more than problems: *a baby was born nearby*, *someone died nearby*, *someone nearby is sick* (fever, jaundice, loose motions, rash, cough over 2 weeks, many sick together), *a dog or animal bite*, and *a pregnant woman not yet seen by the ANM*. This is community-based surveillance: the volunteer confirms each one.
- Sickness and bites are marked **visit within a day** in the team inbox.
- The bite form tells the family to wash the wound with soap and running water for 15 minutes and go for the anti-rabies vaccine the same day.
- A maternal or infant death reported this way should start the usual death review.

**Reminders (the Dawai Dost way).**
- Families set reminders for medicines (morning, afternoon or night, or set times; before or after food), appointments, vaccine doses, tests and refills.
- From a person's page, staff can set reminders for a family ("Remind the family"). The family can tick these or stop them, but not change them.
- Weekly stock-check and daily meal-photo reminders can be switched on.
- On the phone these are real notifications that ring even when the app is closed (allow notifications when asked). In a browser they show only while the app is open.
- Ticking **Taken** keeps a log.
- A field worker's own reminders include every doctor's follow-up due in their grids.

**Points, levels and gifts.**

| Who | Earns points for |
|---|---|
| Families | Reports, **only after the volunteer checks them** (neighbourhood events 25-30, breeding sites 20, others 5-15; +10 when the problem is confirmed fixed); a meal photo (1 a day); a stock check (1 a week); food records (2 a day); medicines ticked as taken (1 a day) |
| Shops | Sales recorded (up to 20 a day), orders delivered, keeping the price list up to date, a hygiene grade of A or B |
| Staff and volunteers | Houses listed, visits, forms, reports checked, requests and doctors' follow-ups done |

- Levels: Starter → Health Friend (100) → Guardian (300) → Champion (700) → Community Hero (1500) → Legend (3000).
- Each level unlocks a gift. Gifts are useful health items, never cash: soap and hand-wash kit, a mosquito net or water bottle, a first-aid and kitchen-garden kit, a water filter, recognition at the Gram Sabha. For shops: food-handler caps and gloves, covered bins, help with FSSAI registration, a top spot in the families' shop list.
- The manager changes the gift list in **Points and gifts** to what Panchayat, NHM IEC or CSR funds can pay for.
- The family taps **Ask for it**. The request appears in the team inbox with the points the team phone can see; the volunteer hands the gift over and taps **Given**.
- A phone cannot give itself points or mark its own gift as given: points are counted from checked records, and only the team records a gift.

**Consultations: field worker ↔ sub-centre, PHC or hospital.**
- On a person's page: **Ask a doctor / refer**.
  - Choose the facility (nearest first), who it is for (Medical Officer, ANM, CHO, staff nurse, specialist, counsellor) and how urgent.
  - Write the question and findings; optionally add a photo of a wound, rash or report.
  - The person must agree first.
  - The facility sees only a short summary: name, age, HDSS ID, village, phone, long-term illnesses, medicines given. It never sees the household record.
- The doctor, ANM or CHO uses the same app in **Doctor / ANM** mode. They:
  - reply with advice and an action (manage at home, come on a date, refer, home visit by the ANM, tests first)
  - add any medicines advised, with their name and registration number
  - ask the field team to follow up on a date
- The reply and the follow-up appear in the team inbox and in the field worker's reminders. The field worker records the result (for example "BP 142/90, taking 10 mg"), and the facility sees it.
- The facility can also start a request: **Ask the field team to see a patient at home**. Use it for TB treatment, a high-risk pregnancy, a newborn, missed doses or poor BP or sugar control.
- Both sides can send messages within a consultation.
- This follows the Telemedicine Practice Guidelines 2020: the doctor advises the health worker who is with the patient. Emergencies are referred (108), not managed by message.
- Joining: a doctor or ANM asks to join from their phone. The volunteer calls the facility to confirm who they are, then approves them for that facility in the inbox. A clinic phone sees only consultations sent to its facility.

## 12. Sub-centre / PHC: OPD, pharmacy, laboratory, nursing, OT, stock and daily report (`clinic.js`)

A facility phone, tablet or PC (Doctor / ANM mode, set up from the admin page with the facility) has these screens:

| Screen | Who | What happens |
|---|---|---|
| New patient (OPD) | MO, CHO, ANM | Scan the CareGrid card or type name, age / sex, village. Complaints, vitals, diagnosis group (for the report), prescription (dose × frequency × days, the quantity is worked out and the pharmacy stock is shown), lab tests, advice, review date, referral. "Send to the family's phone" (on by default) and "ask the field team to check at home". |
| Pharmacy | Pharmacist | The queue shows the patient's name and the prescription. Per medicine: to give, in stock (with batch and expiry), **given now** (editable). "Mark given" takes stock from the earliest-expiring batch. A part-given prescription stays in the queue with what is left. |
| Laboratory | Lab technician | Tests ordered in the OPD, plus walk-ins. Each result uses one kit / strip from stock. Positive malaria, dengue, typhoid and TB results are flagged "notify IHIP". HIV is marked confidential. |
| Nursing station | Staff nurse / nursing officer | Injections (route, site, reaction), dressings with a **photo before and after** (wound only, no face, with consent), suturing, nebulisation, IV. A next-dressing date puts the patient on the "due" list; the earlier photos are shown side by side. Injections not dispensed by the pharmacy are taken from stock. |
| Operation theatre | Surgeon, OT nurse | Minor: a short safety list. Major: pre-op, the WHO Surgical Safety Checklist (sign in, time out, sign out) and post-op. Each record shows "complete" or "incomplete". |
| Monthly facility checklist | MO or nursing officer | About 45 items in 8 areas following Kayakalp, NQAS and IPHS 2022 themes (services, staff, medicines and lab, infection prevention, biomedical waste, upkeep and environment, patient rights and safety, records). Yes 2 / partly 1 / no 0; a score per area and the gaps; earlier months shown. This is a summary: use the official toolkits for assessment. |
| Stock and utilisation | Pharmacist, MO | Stock on hand, use per month, months left, next expiry; a monthly opening / received / used / issued / lost / closing table; receive, issue and correct from the store screen. |
| Daily report | MO | OPD by sex and age, diagnosis groups (IHIP-notifiable marked), medicines dispensed, prescribed-but-not-given, lab tally, stock to act on, consultations. "Send to the district" saves it; the team sees it under Facility reports. |

**The family's phone (Dawai Dost style).** When a prescription reaches the family, the phone sets medicine reminders for every medicine given, until the course ends, with a refill reminder 3 days before the end of courses of 28 days or more and a reminder on the review date. "My medicines" shows each medicine, the times, days left and a 7-day taken / missed strip, and can read today's medicines aloud.

**The field team** sees a person's facility visits on the person page, and the facility's request to check at home in the consultations list.

## 13. Staff PIN on team phones (`pin.js`)

Team phones are shared, so each staff member and volunteer unlocks the phone with their own PIN; every record saved carries the name of the person who unlocked it.

- **First use:** choose your name, set a PIN of 4 to 6 digits (not 1234, 0000, a year or one digit repeated). Set it yourself.
- **Any team phone:** the PIN is saved on your staff record as a salted hash (PBKDF2-SHA-256), never in clear, and syncs, so it works on every team phone, also offline.
- **Locks itself** after 10 minutes away from the app or untouched, and on every restart. "🔒 lock" on the home page locks at once; "switch" hands the phone to someone else.
- **Wrong PINs:** after 5, the phone waits 1 minute; each further 5 doubles the wait (up to an hour).
- **Forgot the PIN:** a Supervisor or Admin opens Staff & volunteers → PINs → Reset PIN; the person sets a new one at the next unlock. Resets are recorded (who, when).
- **Change:** home page → change PIN.
- **What it does not do:** a short PIN cannot stop someone who has the team token and the skill to test every PIN against the stored hash; it stops casual use of another person's name. Keep the team token secret, and cut off a lost phone on the admin page.
- Family, shop, department and Doctor / ANM phones are not affected: each has its own approved device key.

## 14. Grid boundaries, roads, water and building outlines (`boundary.js`)

Each grid can have a drawn **boundary** (a polygon). Without one, a report or place goes to the nearest grid centre; with one, it goes to the grid it falls inside, so every house and report belongs to exactly one grid.

On the grid's **Map** tab (card "Grid boundary and layers"):

| Tool | How |
|---|---|
| ✏ Draw boundary | Tap each corner in order. Use roads, lanes, canals and field edges as boundaries, so the field team can see them on the ground. |
| 🚶 Walk the boundary | Walk round the grid; at each corner tap "Add my position" (wait for GPS ±10 m in the open). Best for the first demarcation with the volunteer and a ward member. |
| ⬆ Boundary from GeoJSON | One polygon → this grid. Several polygons (drawn in QGIS or Google Earth and exported) → matched to grids by a `code` (or `grid`, `name`) property. |
| 🛣 Roads, water and buildings | Downloads OpenStreetMap roads, water bodies (ponds, tanks, canals, streams) and building outlines inside the boundary (or 600 m round the centre). Only the map box is sent. Kept on the phone and synced; works offline. If the service is busy, try later. |
| 🏠 Match houses to outlines | Each house is joined to the building outline it stands in (or the nearest within 10 m). |
| ⬇ Boundary GeoJSON | For QGIS and reports. Grid boundaries are also in the GeoJSON exports. |

On saving a boundary the app refuses crossed lines and warns when it overlaps another grid or leaves houses of the grid outside. Saving a house whose GPS point is outside its grid's boundary gives a warning naming the grid it is in.

**Building outline for each house:** the house page has "✏ Draw building outline" (or "🏠 Outline … sq ft (redraw)"): tap the roof corners on the satellite map. Outlines also come from Google Open Buildings (import on the map tab) and OpenStreetMap; outlines larger than about 2,000 m² are questioned.

**How to demarcate the grids (suggested):** start from the house listing (50-100 houses per grid); draw first boundaries on the satellite map in the office along roads and lanes; walk them with the volunteer and correct; agree them with the ANM / ward member; then freeze them for the study (record the date) and change them only with a note.

## 15. Each team phone keeps only its own grids

Family, shop, department and Doctor / ANM phones already receive only their own records (the server checks every record). Team phones can now be limited too:

- **Settings → Sync → Data on this phone**: "Only my grids" (default for field staff) or "All grids" (default for Supervisor / Admin). "My grids" are the grids whose assigned staff member is the person signed in. Houses, families, people, visits, reports with a family, building outlines and map layers of other grids are not downloaded, and are removed from the phone after the next sync (never anything still waiting to be sent). Forms, staff, the grid list, facility stock and clinic records not tied to a family come to every team phone.
- When a grid is reassigned, the phone notices at the next sync, downloads its new grids from the start and drops the old ones.
- This setting saves data and exposure, but the shared team token (SYNC_TOKEN) could still ask for all grids. To **enforce** it, give each field worker their own token: admin page → Phones → "Field staff (own grids only)", with their grid codes (e.g. `NU-G01, NU-G02`). That phone can then never receive other grids, whatever it asks; revoke it when the person leaves. Leave the grid codes empty for a supervisor's phone (all grids).
- The app itself (screens and forms) is the same for everyone; which screens show depends on the mode chosen at set-up and the person's role.

## 16. Environmental data: who enters it, and public data feeds (`envaccess.js`)

**Field measurements** (the *Environment measurement* form: noise, PM2.5 / PM10, temperature and humidity) are entered only by people the admin has allowed: the environment team (who visit every 3 months with instruments and, later, the drone), or a volunteer or field staff member who asks.

- Anyone else sees **🔒 Environment team only** on the grid's Scores tab. Opening the form shows **Ask the admin for access**, with a box for why (instrument, points). The request goes with the next sync.
- On the NAS admin page, **Environment** tab: requests are at the top. **Allow** (with an optional end date, e.g. for one survey round) or **Remove**. The phone gets the change at its next sync.
- A team phone cannot give itself this permission: the server keeps the permission fields from its own copy, and refuses measurements from staff who are not allowed. Feed readings can be changed only by the server.
- Phones with no sync server (Settings → Sync = none): an Admin in the app can allow it in the staff record.

**Public data feeds** (admin page → Environment → Public data feeds). Readings are added to every grid that has a centre, as Environment measurement records marked *model* or *CPCB station*, never as field measurements. They appear on the map layers and in the grid profile like other readings.

| Feed | What | Key | Notes |
|---|---|---|---|
| Open-Meteo | Temperature, humidity (heat index), PM2.5, PM10 at the grid centre | None (free) | Modelled values from weather and CAMS air-quality models; good for heat, rough for PM |
| CPCB stations via data.gov.in | PM2.5, PM10 from a CAAQMS station | Your own free data.gov.in API key | Register on data.gov.in, paste the key (kept only in `DATA_DIR/admin.json` on the NAS, never sent back to the browser), enter the city, **List stations**, choose the nearest. If the call fails, check the dataset id `3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69` (Real time Air Quality Index) on data.gov.in |
| OpenAQ | Other monitors | Key needed | Not built yet; add when CPCB stations are too far away |

**Fetch now** runs once; **Fetch every day at** runs daily at that hour. Results and errors are in the Logs tab. Drone images from the environment team go through the AI station (candidates for the team inbox) as before; drone upload by the environment team is a later step.
