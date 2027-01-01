# Shared data and login

With the Meridian server running (`npm start`, Docker, or `npm run server` next to `npm run dev`), the team, pipeline, emails and settings are stored on the server and shared live. Without the server the dashboard still works, using browser storage as before.

## How it works

- Data lives in `DATA_DIR` (`./data`, or the `/data` volume in Docker): `workspace.json`, `users.json`, `secret.json` and the saved AI settings. Back this folder up.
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
- SQLite or Postgres. The file store handles one client's team; replace `server/store.js` for more.
- Merging simultaneous edits to the same record (the first save wins).

## Managers and who reports to whom

A third role, **Manager**, is for someone who runs part of the team (for example the head of public training). In Settings > Users & access choose Role: Manager and pick **Their rep**. They then work on that rep and everyone who reports to them, directly or through others.

Set who reports to whom in each rep's **Config** popup (right-click a rep > Config > Profile > **Reports to**) or when adding a rep. The Team tab shows "Reports to …". A rep cannot report to themselves or to someone below them.

What a manager sees is limited to their team: the Pipeline board and its counts, the Team tab, recent activities, the AI workforce panel (approvals, documents to review, the log) and the approval badge. They can approve only their team's items, open Config only for their team's reps, and the CEO refuses orders for reps outside it. Company-wide figures on the Overview and Reports tabs are not limited yet, and this is a working scope in the app, not a security boundary: anyone signed in can still call the server. Admins and members see everything, as before.

**Approvals and the AI workforce list are shared.** They used to live only in the browser that runs the agents, so a second person saw an empty list. They are now saved with the workspace (last 50 approvals, last 40 log entries), so everyone who signs in sees the same list.

**Organisation chart.** The bottom of Settings shows the company chart in full width: the owner at the top, then every rep with their position under whoever they report to. Reps with nobody under them are grouped together; click a person to open their Config. Reps without a "Reports to" sit directly under the owner.
