# AI in CareGrid: a proposal

The literature review gives one rule: **clean data first, a simple baseline second, machine learning third, and a human always decides.**
CareGrid already produces the data. The steps below add AI without making the field app depend on it.

## 1. Training data (built)

**Settings → Export → AI training table** writes one row per **grid per week**. Names and phone numbers are never included.

| Features (known by the end of the week) | Labels (what happens next) |
|---|---|
| Fever, diarrhoea, ARI and jaundice counts this week; fever last week | `y_fever_next`: fever cases next week |
| Aedes House, Container and Breteau indices (latest survey per house, last 30 days) | `y_diarrhoea_next`: diarrhoea cases next week |
| Open breeding sites, places needing action | |
| Grid environment: stray dogs, ponds, waterlogging, open drains | |
| Month (season) | |

Add later: **IMD rainfall and temperature** (lagged 1-3 weeks), and **satellite indices** (NDVI and surface water from Sentinel-2 via Google Earth Engine) per grid.

## 2. Models, in order

1. **Rules (built):** `www/js/surveillance.js`. These are transparent thresholds from IDSP, NCVBDC and WHO, and they are the benchmark.
2. **Statistical baseline:** a negative-binomial / Poisson regression of next-week cases on lagged cases, entomological indices, rainfall and season. Then **EWARS**, the WHO/TDR dengue early-warning system, which uses the same kind of inputs.
3. **Machine learning:** gradient-boosted trees (LightGBM / XGBoost) on the same table. Validate on **held-out weeks and held-out grids** (time-split, never random). Report sensitivity, PPV, **lead time** and calibration. Adopt only if it beats the baseline.
4. **Spatial:** Getis-Ord Gi* or SaTScan hotspots, once there are enough grids and months.

## 3. Using a model in the app

- Run training on the server (Python/R) on the pseudonymised table. Export the model as **coefficients or a small JSON tree ensemble**. The phone then scores grids **offline** with no AI service.
- Show the result as **"Outbreak risk next week: High (fever ↑, Breteau 25, heavy rain)"**, with its top factors next to the rule-based alerts. Never act automatically: the supervisor plans or dismisses it, and the decision is logged. That log already exists (Alerts → Decisions log).
- Version every model (training period, data cut-off, performance). Retrain each season.

## 4. Other AI that helps field work

| Use | How | Note |
|---|---|---|
| Read vaccine cards / MCP cards from a photo | A vision model on the server or laptop (as in Dawai Dost: Ollama `qwen2.5vl` locally, or Gemini / Claude with a key) | Show the result for the worker to confirm. Never auto-save. |
| Telugu voice entry and read-aloud | The device's speech recognition and text-to-speech (Dawai Dost platform layer) | Works offline on many Android phones |
| Data-quality flags | Rules plus anomaly detection (duplicates, impossible values, forms filled too fast) | Show on the supervisor dashboard |
| Summaries for the MO | An LLM drafts a weekly grid summary from the aggregated table | Aggregates only, no names |

Privacy: train only on pseudonymised, aggregated data. Keep identifiable data on the AIIMS server. Get ethics approval for secondary use.

## 4b. The AI station on the office Windows PC

All AI runs on the office Windows PC's GPU (Ollama); the NAS keeps the data. Open `scripts/windows/CareGrid NAS.cmd` → **8 AI station**:

| Job | What it reads | Where the answer goes |
|---|---|---|
| Run now (or nightly, admin page) | Family meal photos, bill / food photos, family problem photos (breeding sites, garbage, drains, dead animals) | Saved on the record as a suggestion; the family or the volunteer accepts it |
| Survey photos | A folder of drone or walk-through JPGs with GPS | Each photo where the AI sees a likely problem (confidence ≥ the level you choose) becomes a **new report** in the team inbox, marked "drone / walk-through photo · AI candidate"; the field team accepts (it goes on the map) or rejects it after checking on the ground. A CSV of every photo is kept on the PC. |

The survey job shrinks each photo on the PC (1280 px for the AI, 640 px stored), reads the GPS from the photo, uses the prompt and model set on the NAS, and sends only candidates (admin token, typed each session). Photos without GPS are skipped. Running the same folder twice adds nothing new.

## 5. Camera, drone and AI for mosquito and environment mapping (ideas, in order of feasibility)

The question was whether you can fly over the grid, or walk it with a phone camera, and ask AI to map the risks. **Yes, partly.** AI can find *candidate* risks from images: water bodies, containers, tyres, garbage, blocked drains, roof types. It cannot see larvae from the air. A person always confirms on the ground, and that confirmation becomes the training label.

| # | Idea | How | What it finds | Effort / cost |
|---|---|---|---|---|
| 1 | **Phone photo at each breeding site** (start now) | Add a photo to the inspection. A vision model (local Ollama `qwen2.5vl` on the office PC, or a cloud model with a key) suggests the site type, container count and whether water is visible. The worker confirms. | Faster, more consistent site records; a labelled photo set for training | Low |
| 2 | **Larva photo identification** | A photo of a larva in a white tray, through a ₹200 clip-on macro lens. A small image classifier sorts it as Aedes, Anopheles or Culex (the body angle at the surface and the siphon shape differ). | Species without a microscope; confirm a sample with the entomologist | Medium; needs about 500 labelled photos per type |
| 3 | **Walk-through video** | The volunteer records a slow street video along a fixed route each month. A detector (YOLO-type, run on the server) marks tyres, open containers, garbage piles, blocked drains and stagnant water, with GPS from the phone. The detections become *candidate* places on the map for checking. | Changes month to month; how complete the place mapping is | Medium |
| 4 | **Drone survey** (needs permission) | A small drone (under 2 kg, DGCA Digital Sky registration and a remote pilot certificate; check the current Drone Rules 2021 and green / yellow / red zones on the Digital Sky map) flies a grid pattern at 40-60 m. Photos are stitched into a high-resolution image with OpenDroneMap, which is free. A segmentation model marks water surfaces, roof types, overhead tanks, garbage and vegetation. | Ponds, pools, waterlogging, overhead tanks, tin roofs (heat), dumps | High; do it before and after the monsoon |
| 5 | **Free satellite layers** | Sentinel-2 (10 m) through Google Earth Engine: NDWI for surface water and NDVI for vegetation, monthly per grid. The Open Buildings roof layer is already imported. | Water and green change over seasons; a predictor for malaria and JE risk | Low-medium |
| 6 | **Risk model** | Combine the layers (breeding sites, water, cases, rainfall lag, house scores) in the grid-week table (section 1). Predict next week's House Index or fever cases. | Which grids to visit first | After about a year of data |

Rules for all of these:

- Show AI results as **suggestions to check**, never as facts.
- Store the human-confirmed answer next to the AI guess, so accuracy can be measured.
- Blur faces and house numbers before images leave the device or the AIIMS server.
- Get consent from households for photos of their homes.
- Drones need DGCA and local police permission and must not fly over people's courtyards without consent.
- Keep images on the AIIMS server.
