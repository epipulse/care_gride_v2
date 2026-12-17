# Existing data that can speed up grid set-up

## 1. Building footprints (Google Open Buildings): supported

- **What:** a footprint for every building Google detected in satellite imagery, with centre point, area (m²), confidence and Plus Code. India is covered. Licence: **CC BY 4.0** (some areas ODbL). Free to use with attribution.
- **Where:** https://sites.research.google/open-buildings/ (download by tile). It is also in Google Earth Engine (`GOOGLE/Research/open-buildings/v3/polygons`).
- **How CareGrid uses it (Reveal-style pre-enumeration):**
  1. Download the tile for your area and clip it to the field site:
     `node scripts/clip-buildings.js <tile.csv.gz> 16.3632 80.5568 2000 site.csv`
  2. In the app, go to **Grid → Map → Import building footprints** and pick `site.csv`. Buildings within 600 m of the grid centre with confidence ≥ 0.7 are kept.
  3. Unvisited footprints show in **orange**. Tap one, then **Register house here**: the house number, GPS point and living area (from the footprint) are filled in. The worker confirms them, so they show as "check".
  4. Mark sheds and shops as **Not a house**. The map and summary show **"X of Y footprints enumerated"**, which is your coverage of structures.
- **Limits:** footprints can miss houses under trees, merge row houses, or include sheds. Always confirm on the ground. Use the phone GPS when you are standing at the door.
- **Google Maps itself** (the Map Tiles API, satellite and 3D) needs an API key, billing and acceptance of Google's terms. Map tiles must not be stored offline. If you have a licence, paste its tile URL in **Settings → Map background**. Built in: OpenStreetMap streets, and Esri World Imagery satellite (check Esri's terms for your use).
- **Other free sources:** OpenStreetMap buildings (ODbL) and Microsoft Global ML Building Footprints (ODbL). Both import as GeoJSON. ISRO's **Bhuvan** gives Indian satellite imagery and village maps.

## 2. Patta / Chitta / Adangal / FMB (land records): not for household enumeration

| Record | What it is | Useful for CareGrid? |
|---|---|---|
| **Patta / 1-B (ROR)** | Who owns a land parcel (by survey number) | No. It is about ownership, not where people live. Many households (tenants, landless labourers, the poorest) have no patta. |
| **Chitta / Adangal (pahani)** | Land extent, classification and crop per survey number | No household or health data. It could add context such as the paddy area near a grid (JE / malaria). |
| **FMB (Field Measurement Book) / cadastral village maps** | Survey-number boundaries of a village (AP: Bhu Bharati / Meebhoomi; TN: TNGIS / e-services) | **Possibly, for grid boundaries and water bodies**, if obtained officially as GIS files from the district Survey & Land Records office. |

**Why not import them directly:**
- They record **land, not households or people**. Each household would still need a visit, a GPS point and a consent.
- The portals (AP **Meebhoomi**, TN **e-Services / Patta Chitta**) are for **looking up one record at a time**. Bulk downloading or scraping them is usually against their terms and creates a dataset of owners' names. That is personal data, and the DPDP Act 2023 requires a lawful purpose and minimal collection.
- The right route is a **formal data-sharing request** through the District Collector or the Survey & Land Records department. Ask for village boundary and survey-parcel **GIS layers** (no owner names). The ethics committee should know about it.

## 3. Other existing data worth asking for (with permission)

| Source | Holder | What it gives |
|---|---|---|
| ANM/ASHA eligible-couple and child registers; RCH portal / ANMOL | PHC / DMHO | Pregnant women and children already registered: match them to your houses (consent needed) |
| U-WIN | MoHFW | Vaccination records, to confirm doses instead of relying on recall |
| NP-NCD (CBAC) screening lists | PHC | Adults 30+ already screened for hypertension and diabetes |
| Village / Ward Secretariat household data (AP: GSWS) | Panchayat / municipality | Household list and door numbers for a first list of houses |
| Census 2011 house-listing, village and ward boundaries (Census / Bhuvan / LGD codes) | Census of India, NIC | Village codes (LGD) and boundaries for consistent grid codes |
| IDSP / IHIP line lists | District surveillance unit | Past cases, to set baselines for alerts and AI |
| IMD rainfall and temperature | India Meteorological Department | Weather features for the dengue / diarrhoea early-warning model |

Any person-level list should be matched in the field, with consent. It should only be used to **prefill** answers, never to replace the visit.
