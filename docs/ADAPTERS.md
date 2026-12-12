# Connecting a client's own system (adapters)

By default Meridian HQ runs on demo data. An **adapter** is how it reads the team and tasks from the client's real system (CRM, helpdesk, n8n flow, a spreadsheet API) and sends changes back. Nothing here is specific to one product: the client's system only has to speak a small JSON contract.

```
client's system  <--  GET /agents, GET /tasks (polled)      -->  Meridian server  -->  dashboard
                 -->  POST /api/webhook (pushed events)     -->
                 <--  POST /commands (changes made in HQ)   <--
```

The address and keys live in the server's `.env`. The browser never sees them.

## Turn it on

```bash
ADAPTER=rest
ADAPTER_URL=https://crm.example.com/api      # base address, no trailing slash
ADAPTER_TOKEN=...                            # sent as "Authorization: Bearer ..." (optional)
ADAPTER_POLL_SECONDS=30                      # how often to ask for changes (min 5)
WEBHOOK_TOKEN=...                            # lets the system push events to /api/webhook (optional)
```

Then in `public/client.config.json` set `"demo": false` so the simulation stops inventing activity, and start with an empty office (**Settings > Data > Start empty**) if you don't want the sample team next to the real one. Settings now shows a **Connected system** card with the status.

`ADAPTER=mock` (the default) keeps the built-in demo and calls nothing.

## What your system provides

**`GET {ADAPTER_URL}/agents`** returns a list (or `{ "agents": [...] }`):

```json
[{ "id": "u-12", "name": "Rita Ortiz", "role": "Account Exec", "target": 40000 }]
```

Fields: `id` (or `name`), `name`, `role`, `target` (or `goal`), `color`, `active`. Anything missing is left alone. Sales and closed counts are not taken from here: they come from the tasks that reach the won stage.

**`GET {ADAPTER_URL}/tasks`** returns a list (or `{ "tasks": [...] }`):

```json
[{ "id": "CRM-1", "title": "Renewal", "company": "Globex", "value": 12000, "stage": "Proposal", "owner": "Rita Ortiz" }]
```

| Dashboard field | Also accepted |
|---|---|
| `id` | `key`, `ref` |
| `title` | `name`, `subject` |
| `company` | `customer`, `account`, `client` |
| `value` | `amount`, `points` |
| `stage` | `status`, `state` |
| `owner` | `ownerId`, `assignee`, `agent` (an agent id or name) |
| `contact`, `email`, `phone` | `contactName`, `contactEmail`, `contactPhone` |
| `expectedClose` | `closeDate`, `dueDate`, `due` |

A stage is matched against the pack's stage ids and labels, ignoring case and punctuation. Common words for the end states also work: `won`, `closed won`, `done`, `resolved`, `completed` finish the item; `lost`, `cancelled`, `rejected` close it unsuccessfully. Anything unknown goes to the first stage. An unknown owner keeps the current owner, or the first team member for a new task.

Rules worth knowing:
- A task is matched by its `id`, so the same task is never added twice.
- A task already won when first seen counts toward its owner's totals without a celebration. Send this period's tasks, not all of history.
- A task that was in the last poll and is missing from the next one is removed here too. A failed poll never removes anything.
- Moves to the won stage celebrate and credit the owner like any other win.

**`POST {ADAPTER_URL}/commands`** receives changes made in the dashboard (by people or by agents). Return any 2xx. A failure shows in the Connected system card.

```json
{ "type": "task.move",   "id": "CRM-1", "stage": "Won", "from": "Proposal" }
{ "type": "task.create", "task": { "id": "DL-1090", "title": "...", "company": "...", "value": 5000, "stage": "New", "ownerId": "rita" } }
{ "type": "task.update", "id": "CRM-1", "patch": { "value": 15000 } }
{ "type": "task.delete", "id": "CRM-1" }
```

Changes that came from your system are never sent back, so there are no loops.

## Pushing events (webhook)

Polling is the safe default. For instant updates, have the system call the dashboard:

```bash
curl -X POST https://hq.example.com/api/webhook \
  -H "Authorization: Bearer $WEBHOOK_TOKEN" -H "Content-Type: application/json" \
  -d '[{"type":"task.move","id":"CRM-1","stage":"Won"}]'
```

Send one event, a list, or `{ "events": [...] }` (up to 100 per call). Types:

| Type | Body |
|---|---|
| `task.upsert` | `task`: the task fields above. Creates or updates. |
| `task.move` | `id`, `stage` |
| `task.delete` | `id` |
| `agent.upsert` | `agent`: the agent fields above. Creates or updates. |
| `agent.update` | `agent`: only updates someone who is already on the team |

Events are kept on the server until a dashboard has applied them, so nothing is lost while nobody has it open (the last 500 are kept). The webhook is exempt from `ACCESS_PASSWORD` because it has its own token.

## How it behaves with several people

One open browser (the same "runner" that drives the AI agents) reads from the system. What it applies reaches everyone through the shared workspace, so adding viewers doesn't add traffic to your CRM. Changes made by any person are sent to the system from that person's browser.

## In the code

`src/adapters/index.js` documents the interface (`getAgents`, `getTasks`, `subscribe`, `command`). `mock.js` and `rest.js` implement it, `normalize.js` maps field names and `apply.js` turns events into dashboard changes. The server side is `server/adapter.js`. For a system that needs more than renaming fields (OAuth, paging, a different shape), write another adapter file with the same four functions, or put a small translator in front of the system that serves the contract above (an n8n flow works well for this).

`window.MeridianHQ` stays for demos and quick scripts; real integrations should use the adapter.

## Not covered yet

- Pagination: return the full list, or the part you want shown.
- The team's skills, KPIs and personalities stay configured in the dashboard.
- Emails drafted by the agents are sent through the dashboard's own flow, not through the adapter.
