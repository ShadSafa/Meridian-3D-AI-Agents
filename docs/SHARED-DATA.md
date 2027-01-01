# Shared data and login

With the Meridian server running (`npm start`, Docker, or `npm run server` next to `npm run dev`), the team, pipeline, emails and settings are stored on the server and shared live. Without the server the dashboard still works, using browser storage as before.

## How it works

- Data lives in `DATA_DIR` (`./data`, or the `/data` volume in Docker): `meridian.db` (the shared workspace, with its history), `users.json`, `secret.json` and the saved AI settings. Back this folder up (while the server runs, copy `meridian.db` together with `meridian.db-wal` if it is there, or stop the container first).
- A browser sends its changes a moment after they happen. Other browsers get them over a live connection, so a change shows up in about a second.
- If two people save at the same moment the server keeps the first save, and the other browser switches to the server's version with a short notice.
- A brand-new server starts from the first browser that opens it (the demo data, or what was already stored in that browser).
- One open browser at a time runs the AI agents and the demo simulation (it holds a short "lease" from the server), so a second visitor does not make the agents work twice. If that browser closes, another takes over within about 25 seconds.

## Login

Login is off until the first admin exists. Two ways to turn it on:

1. Settings > **Users & access** > fill in the form > **Turn on login**.
2. Set `ADMIN_USER` and `ADMIN_PASSWORD` in `.env` before the first start.

After that, everyone signs in. There are two roles:

| Role | Can |
| --- | --- |
| Admin | everything, including adding users, resetting passwords and changing the AI provider (no `ADMIN_TOKEN` needed) |
| Member | use and change the dashboard |

Passwords are stored as scrypt hashes. Sessions are a signed cookie that lasts 7 days (marked Secure behind HTTPS). Failed sign-ins are limited to 8 per 10 minutes per address and name. The AI gateway requires a sign-in once login is on, so strangers cannot spend the key.

Put the server behind HTTPS (Caddy, Nginx or Traefik on the VPS) before real use. `ACCESS_PASSWORD` (HTTP Basic) still works as an extra outer layer.

## Not in this version

- Read-only (viewer) role.
- Postgres, or separate tables per record (cards, reps). The workspace is still saved as one document per version; changes are not merged record by record.
- Merging simultaneous edits to the same record (the first save wins).

## Managers and who reports to whom

A third role, **Manager**, is for someone who runs part of the team (for example the head of public training). In Settings > Users & access choose Role: Manager and pick **Their rep**. They then work on that rep and everyone who reports to them, directly or through others.

Set who reports to whom in each rep's **Config** popup (right-click a rep > Config > Profile > **Reports to**) or when adding a rep. The Team tab shows "Reports to …". A rep cannot report to themselves or to someone below them.

What a manager sees is limited to their team: the Pipeline board and its counts, the Team tab, recent activities, the AI workforce panel (approvals, documents to review, the log) and the approval badge. They can approve only their team's items, open Config only for their team's reps, and the CEO refuses orders for reps outside it. Company-wide figures on the Overview and Reports tabs are not limited yet, and this is a working scope in the app, not a security boundary: anyone signed in can still call the server. Admins and members see everything, as before.

**Approvals and the AI workforce list are shared.** They used to live only in the browser that runs the agents, so a second person saw an empty list. They are now saved with the workspace (last 50 approvals, last 40 log entries), so everyone who signs in sees the same list.

**Organisation chart.** The bottom of Settings shows the company chart in full width: the owner at the top, then every rep with their position under whoever they report to. Reps with nobody under them are grouped together; click a person to open their Config. Reps without a "Reports to" sit directly under the owner.

## Database and version history

The shared workspace (team, cards, emails, settings, approvals, AI log) is stored in **SQLite** (`DATA_DIR/meridian.db`, Node's built-in `node:sqlite`, no extra package). Every save is kept as a compressed version (a typical workspace is about 10 KB compressed, so history is cheap). The first start after updating takes over an existing `workspace.json` and keeps it as `workspace.json.migrated`.

Thinning: every version of the last 30 minutes and the newest 20 are kept, then the last version of each hour for 2 days and of each day for 90 days. A version with a name (restore point, import, restore) is kept for ever.

Settings > **Data history** (admins, or anyone on a single-user install) lists the versions with who saved them, when, and how many cards and reps they held. You can **Save a restore point** (name a moment before a risky change), **Download** any version as JSON, or **Restore** one: it becomes the newest version for everyone, and the version you left stays in the list, so a restore can be undone. Other people's browsers switch to it within a second or two.

Users, pipeline edits, AI settings, usage and generated documents are still files in the same folder; they are not part of this history. If the server's Node has no SQLite, the old single `workspace.json` is used, without history.

## Record tables (step 1 of per-record saving)

Next to the version history, the server keeps every card, rep, email, approval, log line and settings group as its own row (`records`), with its own revision, and a change log (`changes`: who, when, which fields, before and after). `server/records.js` holds this.

- Every whole-workspace save is also copied into the tables, so they always match. On first start they are filled from the current workspace.
- `POST /api/records` `{ changes: [{ kind, id, baseRev, set | unset | data | del }] }` edits single records. Two people changing different cards, or different fields of one card, both go through; the same field is refused and the current record comes back. The result becomes the next workspace version, so browsers that still save the whole document stay in step.
- `GET /api/records/changes?since=N` returns what changed after change number N. `GET /api/records/history?kind=deal&id=1` returns one record's edits.
- The browser now saves this way (`src/sync.js`, `src/lib/recordSync.js`): it sends only the records it changed, catches up from the change log when others save, and keeps its own unsent edits on top of what arrives. If someone changed the same field of the same card first, that card shows their version and a message says so; everything else still saves. Without SQLite the app falls back to saving the whole document. Back up `meridian.db` as before: it now holds both the versions and the tables.
