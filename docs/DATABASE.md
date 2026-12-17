# Where CareGrid data lives, and how it gets there

**Short answer:** the data lives on each phone first, always. Once a day each phone uploads its outbox to **one sync server you choose**. That server is the "single source of truth" for dashboards, analysis and AI. Treat Supabase, Firebase and a NAS as three places to run that same server. You can start with one and move later, because the app only knows the `/api/sync` contract (see `www/js/sync.js`).

```
 Phone (IndexedDB, offline)  --daily upload 17:00 / on opening-->  Sync server  -->  Dashboard, exports, AI
   outbox = audit trail                                              records.jsonl     (grid-week table)
   encrypted backup file  ------------------------------------>  Google Drive / PC (disaster copy)
```

## The three options

Prices below are approximate. Check the current price pages before you budget.

| | Office PC / NAS on site (included `server/server.js`) | Supabase (managed Postgres) | Firebase (Firestore) |
|---|---|---|---|
| What runs | `node server/server.js` on a Windows PC, mini PC or a NAS that runs Docker/Node | Hosted Postgres + REST/auth; needs a small adapter in `sync.js` | Hosted NoSQL; needs the Firebase SDK and an adapter |
| Cost | One time. A 2-bay NAS (e.g. Synology DS224+) with 2 × 4 TB disks in RAID-1 costs roughly ₹50,000-65,000. A refurbished mini PC costs about ₹20,000-30,000. Electricity and a UPS are extra. | Free tier: small (about 500 MB) and pauses when idle, so it suits a pilot. Pro is about US$25 a month per project with 8 GB included. | Free "Spark" tier has daily read/write limits. "Blaze" is pay as you go, usually a few hundred rupees a month at this scale. Cost grows with reads. |
| Data location | Inside AIIMS: easiest for ethics, DPDP Act and institutional policy | Choose the Mumbai region (ap-south-1) | Choose the Mumbai region (asia-south1) |
| Reach from the field | Only on the office Wi-Fi, unless you add a secure tunnel (Cloudflare Tunnel / Tailscale) or a public IP | Anywhere with mobile data | Anywhere with mobile data |
| Who maintains | You: updates, disk health, backups | The provider | The provider |
| Lock-in | None: plain JSON lines | Low: standard Postgres, easy export | Higher: proprietary queries and pricing |

### Recommendation for the AIIMS Mangalagiri field site

1. **Pilot (now):** run `server/server.js` on an office PC or NAS at the field office. Set `SYNC_TOKEN`. Staff upload on office Wi-Fi at the end of the day (default **17:00**). Copy `data/` to a second disk every night and keep an encrypted off-site copy.
2. **If staff must upload from the field:** add a Cloudflare Tunnel or Tailscale to the same server. Or move to **Supabase Pro in Mumbai**: it is Postgres (good for SQL, R and dashboards), costs little, and keeps the data in India.
3. **Firebase** is fine for chat-like apps. It is a weaker fit here: the analysis is relational (grid → house → family → person), and every read costs money. Only choose it if your team already runs Firebase.
4. **A Windows app is not needed for field staff.** The phone app is the field tool. On a Windows PC, the same web app opens in Chrome/Edge from the server (`http://<server>:8790`). An installable Windows app (Electron, as in Dawai Dost) can be added later for supervisors who want it.

## Upload timing for enumerators

| When | Why |
|---|---|
| Every day at the set time (default 17:00), on office Wi-Fi | End of field work. Cheap and reliable. The app shows "N changes waiting". |
| When the app opens, if the last upload missed that time | For a phone left off at 17:00 that comes back online the next morning |
| At least weekly, always | Supervisors see the grid within a week, and a lost phone loses at most a week's work |
| Before any app update or phone change | Upload first, or save an encrypted backup file |

Turning the system on with no network is fine: everything works offline, and the outbox waits.

## Conflicts

Each record carries `rev`, `updatedAt`, `by` and `device`. The rule is **higher rev wins; if revs are equal, the later time wins**. The server and the app use the same rule. Field staff work in their own grids, so the same record is rarely edited on two phones. The outbox keeps every version, so nothing is lost. Before scaling up, consider adding a "flag for review" step for clinical fields (vaccine dates, pregnancy, deaths), as the literature review recommends.

## Security checklist before real data

- A long random `SYNC_TOKEN`, and HTTPS (put the server behind a tunnel or reverse proxy with TLS).
- Disk encryption on the server/NAS. Encrypted backups (built in, with the recovery code).
- Consent recorded per family (built in). Write a retention policy (how long you keep the data) into the protocol.
- Per-user accounts and role-based access (volunteer / field staff / supervisor) on the server: **not built yet**, and needed before scale-up.
