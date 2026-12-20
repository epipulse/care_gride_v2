# Security and privacy

CareGrid holds health records of households, so treat every bug that exposes data as serious.

## Reporting
Report security or privacy problems **privately** through GitHub's "Report a vulnerability" (Security tab → Advisories), not in a public issue. Include steps to repeat it with the demo grid. Never attach real data.

## What must never be in this repository
- Real names, phone numbers, addresses, HDSS IDs, Aadhaar numbers, photos or exported records
- `.env`, sync / admin / device tokens, the Firebase service-account key, Cloudflare tunnel credentials
- The NAS data folder (`data/`, `caregrid-data/`) or snapshots

If something like this is pushed by mistake: rotate the token or key at once (deleting the commit is not enough, the history and forks keep it), then remove it from history.

## Design rules the code keeps
- Family, shop, department and doctor / ANM phones get their own tokens, stored on the server only as hashes, and can read and change only their own records (`www/js/community.js`).
- Training mode uses a separate database that never syncs.
- QR codes carry only an ID (`CG:P:`, `CG:F:`, `CG:L:`), never personal details.
- CareGrid never handles money: UPI links open the customer's own UPI app.
- The admin page is for the office network, or behind Cloudflare Access.
