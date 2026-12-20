# Storage: one NAS + free Firebase

## Who keeps what

| Data | Where | Why |
|---|---|---|
| Everything entered (houses, people, forms, screenings, stock, places, site types) | **Phone first** (IndexedDB), then the **CareGrid sync server on the NAS** | Works offline; the NAS is the team's master copy and never leaves your office |
| Daily compressed snapshots (`caregrid-data/snapshots/records-YYYY-MM-DD.jsonl.gz`, 30 kept) | NAS | Undo a bad day; restore after a mistake |
| NAS snapshots / RAID | NAS | Disk failure, ransomware (keep snapshots read-only) |
| Encrypted backup file (Settings → Save backup file, `CGB1.` + recovery code) | A second place: a USB disk kept elsewhere, or Google Drive | 3-2-1 rule: 3 copies, 2 kinds of media, 1 off-site. Encrypted, so the cloud copy reveals nothing |
| Photos for AI analysis (next step) | **Firebase Firestore, free Spark plan, region asia-south1 (Mumbai)** | Phones can upload from anywhere; the laptop AI picks them up; deleted after the result is confirmed |

Firebase is **only a relay for photos**. Health records do not go to Firebase.

## 1. Run the sync server on the NAS

Any NAS that runs Docker works: Synology (Container Manager), QNAP (Container Station), TrueNAS, or a mini-PC.

1. Copy the project folder to the NAS. A shared folder with snapshots turned on is best.
2. Copy `.env.example` to `.env`.
3. Set `SYNC_TOKEN` to a long random word. To make one:
   `node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"`
4. Run `docker compose up -d`. The app and the sync server are then at `http://<nas-ip>:8790`.
5. On each phone, go to **Settings → Sync** and enter that address and the same token.

Records are stored in `caregrid-data/records.jsonl` (append-only, never edited) plus the daily snapshots.

Without Docker, install Node 20+ on the NAS and run:

```
SYNC_TOKEN=... DATA_DIR=/volume1/caregrid node server/server.js
```

## 2. Reach the NAS from the field: Cloudflare Tunnel (free)

The NAS stays behind your router. You don't open any ports, you don't need a fixed IP address, and the connection is HTTPS.

1. Make a free Cloudflare account and add a domain to it. Cloudflare's tunnel with a fixed address needs a domain; buying one costs about ₹700–1,000 a year from any registrar. Alternatively, use a subdomain your institution already has on Cloudflare.
2. Go to **Cloudflare Zero Trust → Networks → Tunnels → Create a tunnel** (type: Cloudflared) and name it `caregrid`.
3. Copy the token shown under "Install connector" (the long text after `--token`) into `.env` as `CLOUDFLARE_TUNNEL_TOKEN`.
4. Under **Public hostname**, add `caregrid.<your-domain>` → service `http://caregrid:8790`. The service name `caregrid` works because the two containers share the Docker network.
5. Run `docker compose --profile tunnel up -d`.
6. On the phones, set the sync address to `https://caregrid.<your-domain>`. It works on mobile data anywhere, and on the office Wi-Fi.

**Security**
- The sync token is still required on every request, and the tunnel adds HTTPS.
- Keep the token secret. If a phone is lost, change it in `.env`, restart, and enter the new token on the other phones.
- Do not put the web app behind Cloudflare Access login pages. The phones sync with the token and cannot pass an interactive login.

**Testing only:** `cloudflared tunnel --url http://localhost:8790` gives a random `trycloudflare.com` address with no account. It changes on every restart and has no uptime guarantee, so don't use it for real data.

## Phones of families, shops and departments
Every phone that is not the team's gets **its own token**, so a lost phone is switched off alone (NAS admin page → Phones → Revoke). Tokens are kept on the NAS only as hashes.

| Phone | Sends | Receives |
|---|---|---|
| Team (staff, volunteers): the team token | everything | everything except shops' credit books and families' grocery orders |
| Family | its own food records, meal photos, problem reports, service requests, grocery orders | its own reports, requests and orders with their status; shops' details, price lists and grades |
| Shop | its own sales, price list, shop details, credit book; status of orders to it | orders to it, its own records, its grade |
| Department (municipal / panchayat, veterinary, water) | progress and "fixed" photos on reports sent to it | checked reports for its department: place, photo, what is wrong, never who reported it |

The server enforces these rules (`www/js/community.js`), whatever a phone sends. A family cannot change a report once the volunteer has checked it; a shop can move an order on (accepted, ready, delivered) but cannot change what was ordered; a department cannot close a report (the volunteer confirms the fix); nobody but the team can grade a shop.

**Getting a token.** Two ways:
1. **The phone asks to join** (Home → Connect this phone), giving the server address, name and phone, and the family card (families), shop details and location (shops), or department and post (departments). A volunteer approves it in the team app's 📥 Inbox (families: the app shows whether the phone number is on the family record; shops: approving creates the shop on the map and opens the hygiene check). Departments can also be approved on the admin page. The phone then collects its token once, automatically.
2. **The admin makes it** on the admin page (Phones → Add a phone) and types it into the phone (Settings → Sync).

The old shared `LIMITED_TOKENS` still work (upload food records only) but move those phones to their own tokens.

### Doctor / ANM phones (clinic mode)
- A clinic phone reads and writes only its own facility's `consults`, `messages`, `opd`, `labs`, `stores`, `stockmoves` (add only; a pending delivery can be marked received), `facreports`, `nursing`, `otlist` and `faccheck`, plus the gift list (`config`). A family phone receives an OPD visit only as the prescription, advice and review date (no diagnosis, vitals or lab tests), and only when the doctor ticked "send to the family".
- On a consultation it can change only the reply fields: advice, action, date, referral, medicines, doctor, follow-up date and what to check. It cannot change the patient, the question, or whether a follow-up was done.
- Messages it sends are always marked as from the clinic.
- It can start only "please visit at home" requests.
- Approve doctor and ANM phones in the team app's inbox, choosing their facility. You can also make a token on the admin page with the facility's code.

### Reminders and gifts on family and shop phones
- A family reads its own `reminders` and `rewards` and can tick or stop a reminder the team set.
- A gift request (`rewards`) can only be created as "asked". Only the team marks it as given.

## The NAS admin page
Set `ADMIN_TOKEN` in `.env` (a different long random word from `SYNC_TOKEN`), restart, and open `http://<nas-ip>:8790/admin/` from the office network. Do not use the admin page over the tunnel unless the tunnel has Cloudflare Access (email login) in front of `/admin`.

| Tab | What it does |
|---|---|
| Status | records by kind, data size, free disk (warns under 5 GB), uptime, phones, join requests and photos waiting for the AI |
| Phones | make a token for a family, shop or department phone; see when each last synced; revoke a lost phone |
| Join requests | approve or reject department phones (families and shops are approved by volunteers in the app) |
| Local AI | Ollama address and vision model, whether it is reachable and the model downloaded, download the model, run now, run every night at a set hour |
| Backups | make a snapshot now, download any daily snapshot, download everything |
| Logs | the last 300 server events: joins, phones made or revoked, AI runs, snapshots |

## Photos and the local AI
Meal photos and families' problem photos (about 60–150 KB each) sync to the NAS like any other record. The AI only suggests; people decide:
- meal photos: which of the 12 food groups are on the plate (`meal.ai`); staff accept with one tap
- problem photos: what is visible (stagnant water, tyres, garbage, dead birds…) and whether it matches what was reported (`report.ai`), shown to the volunteer in the inbox

Run Ollama on an office PC or laptop (16 GB RAM; a GPU makes it fast). Most NAS boxes are too slow for vision models. On that PC set `OLLAMA_HOST=0.0.0.0`, allow port 11434 for the local network only, then on the admin page → Local AI enter `http://<pc-ip>:11434`, download the model (`qwen2.5vl:7b`, about 6 GB) and tick "Run every night". Photos never leave your network.

Without the admin page, `scripts/ai-meals.js` still does the meal photos from the laptop:

```
SYNC_URL=http://<nas-ip>:8790 SYNC_TOKEN=<team token> node scripts/ai-meals.js
```

This replaces the Firebase relay for photos when the phones can reach the NAS (directly or through the tunnel). Firebase remains an option for teams without a NAS.

## 3. Firebase (free Spark plan) for photos

When the photo step is built, it works like this:

1. Create a Firebase project. Add **Firestore** in **asia-south1 (Mumbai)**; the region can't be changed later. Don't enable Cloud Storage, which now needs the paid plan.
2. Turn on **Authentication** (email/password) and add one account per staff member.
3. Use security rules that allow only signed-in team members:

   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{db}/documents {
       match /photos/{id} {
         allow create: if request.auth != null && request.resource.data.by == request.auth.uid
                       && request.resource.data.image.size() < 900000;
         allow read, update: if request.auth != null && (resource.data.by == request.auth.uid || request.auth.token.ai == true);
         allow delete: if request.auth != null && request.auth.token.ai == true;
       }
     }
   }
   ```

4. Phones shrink each photo to about 100–150 KB, keep it on the phone, and upload it when online with status `new`.
5. The laptop AI script (service account; its key stays on the laptop only) analyses the photo, writes suggestions back, and deletes the image once the worker confirms. Only the result and a small thumbnail are kept.

**Free limits:** 1 GB storage, 20,000 writes and 50,000 reads a day. 200 photos a month is about 30 MB, well inside the limit.

## 4. Privacy checklist

- [ ] Consent recorded per family (the app asks).
- [ ] QR cards hold only a record code, never names or health data.
- [ ] No Aadhaar numbers stored. Biometrics are not used.
- [ ] Workplace registers for employers show fitness status only.
- [ ] NAS admin account has a strong password and 2-step login; the NAS is not exposed to the internet except through the tunnel.
- [ ] Encrypted backup recovery code is kept on paper with the PI, not on the NAS.
- [ ] Data stays in India (NAS on site; Firestore in Mumbai).

- `layers` (one per grid, id `ly_<gridId>`): roads and water bodies from OpenStreetMap (ODbL) for the grid map. Grid records carry `boundary` ([[lat, lon], ...]), `boundaryAreaM2`, `boundaryBy`, `boundaryAt`; building records carry `ring`, `houseId` and `source` (Open Buildings, OpenStreetMap or drawn).
