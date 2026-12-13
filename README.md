# Meridian HQ: 3D AI Agents

A customisable 3D office run by AI agents, built by Meridian Intelligence as a white-label template for clients. A head agent runs the floor, every team member is an AI agent with a customisable 3D character, and a coach robot helps whoever is behind. Agents do real work with an LLM (Claude by default, or the client's own provider): they qualify, draft proposals and emails, move items through the pipeline, hold stand-ups and write the minutes.

- **Office packs:** one JSON file switches the vertical (B2B sales, real estate, recruiting, customer support). Persona names, roles, pipeline stages, agent prompts and wording all come from the pack. See [docs/OFFICE-PACKS.md](docs/OFFICE-PACKS.md).
- **Bring your own LLM:** Claude by default, or OpenAI, OpenRouter, Ollama or any OpenAI-compatible endpoint with the client's own key. Keys live on the server only. See [docs/LLM-PROVIDERS.md](docs/LLM-PROVIDERS.md).
- **Per-client branding without a rebuild:** `public/client.config.json`.
- **One Docker image per client** on the VPS.
- Review, architecture and roadmap: [docs/TEMPLATE-PLAN.md](docs/TEMPLATE-PLAN.md).

## Run locally

```bash
npm install
cp .env.example .env     # set LLM_API_KEY (optional: without it the built-in assistant is used)
npm run server           # AI gateway on :3000
npm run dev              # dashboard on http://localhost:5173
```

Production build served by the same server: `npm run start`.

## Deploy for a client (VPS)

```bash
git clone <this repo> /docker/meridian-hq-acme && cd /docker/meridian-hq-acme
cp .env.example .env                 # CLIENT_SLUG, PORT, LLM_API_KEY, ADMIN_TOKEN, ACCESS_PASSWORD
$EDITOR public/client.config.json    # pack, brand, accent, currency
docker compose up -d --build
```

Edit `client.config.json` later and reload the page; no rebuild is needed. Put the container behind your reverse proxy for HTTPS, and set `ACCESS_PASSWORD` until user login ships.

## Configuration

| Where | What |
|---|---|
| `public/client.config.json` | `pack`, `brand`, `wordmark`, `accent`, `currency`, `locale`, `adminName`, `demo`, `agentMode`, `storageKey` |
| `.env` | AI provider and key, admin token, access password, limits |
| `src/packs/*.json` | Office packs |
| Settings page (in the app) | Team and characters (Character Studio), colours, AI provider, data import and export |

## What the agents do

| Who | What |
|---|---|
| **Head agent** (Neon in the sales pack) | Takes commands from the chat drawer or the 3D office: "run the stand-up", "Emma, follow up Nimbus Labs", "move DL-1042 to Won", "show the revenue". Uses LLM tool calls, with a built-in parser when AI is offline. |
| **Team agents** | Each picks its next open item and does the stage's job with the LLM. The text appears as a speech bubble in 3D, is logged, saved as the item's note, and moves the item. In **Approve** mode each stage change waits for a human. |
| **Coach robot** (Nova) | Flies to whoever is furthest from target, gives a tip and boosts them for a while. |
| **Emails** | Full drafts matched to the stage, ready to copy or open in Gmail, Outlook or the mail app. |
| **Stand-ups** | Everyone walks to the table, reports real numbers, the head agent assigns action items and the minutes are saved. |

3D controls: drag to rotate, right-drag to pan, scroll to zoom, W A S D / arrows to move, Q / E to turn.

## Connect a backend

The page exposes `window.MeridianHQ`, so your own code (a WebSocket, a webhook relay, an n8n flow) can push real events in. The 3D characters react to them.

```js
MeridianHQ.addDeal({ title: 'CRM Migration', company: 'Acme', value: 4200, owner: 'Emma', stage: 'Proposal' })
MeridianHQ.moveDeal('DL-1042', 'Won')        // owner's revenue goes up and their character celebrates
MeridianHQ.advanceDeal('DL-1042')            // next stage
MeridianHQ.setRepTask('emma', 'calling')     // 'calling' | 'typing'
MeridianHQ.celebrate('Jake'); MeridianHQ.coach('Max')
MeridianHQ.callMeeting(); MeridianHQ.endMeeting()
MeridianHQ.command('Leo, follow up Kite Logistics')   // any natural-language order to the head agent
MeridianHQ.work('sophie', 'DL-1042')         // that agent works the item now
MeridianHQ.addRep({ name: 'Sana', role: 'SDR', hair: 'long', outfit: 'hoodie', color: '#2F6FEB' })
MeridianHQ.importWorkspace({ members: [...], deals: [...] }); MeridianHQ.getState()
```

Import deals from CSV (`title, company, value, stage, owner, created`) or import and export the whole workspace as JSON from Settings.

## Reusing the 3D characters

The characters are plain React Three Fiber components built from primitives (no model files):

```jsx
import Chibi from './scene/Chibi'
import { applyPose, blink } from './scene/poses'
// poses: type, call, talk, cheer, listen, meeting, walk, wave, champion
<Chibi ref={rig} look={{ skin: '#e9b892', color: '#F26B3A', hair: 'bun', hairColor: '#2b1a12', outfit: 'blazer', accessory: 'headset' }} />
```

`src/ui/CharacterPreview.jsx` is a ready-made turntable preview.

## Project layout

```
server/        Node gateway: serves the app, /api/llm (Claude, OpenAI-compatible), admin endpoints
src/packs/     Office packs (sales, real-estate, recruiting, support)
src/pack.js    Pack loader and template helpers
src/clientConfig.js   Loads public/client.config.json at startup
src/ai/        Head agent, team agents, coach, email drafting, LLM client
src/scene/     3D office (characters, furniture, wall screens)
src/ui/        Shell, views (Overview, Pipeline, Contacts, Team, Reports, Settings), drawer, modals
src/store.js   Global store with localStorage persistence
```

## Notes

- With the Meridian server running, team data is stored on the server and shared live between everyone who opens the dashboard, with optional user login (see [docs/SHARED-DATA.md](docs/SHARED-DATA.md)). Without it the dashboard falls back to browser storage. Packs can change what the office measures (money or counts), and a Customer Support pack ships. A DataAdapter connects the client's own CRM or helpdesk (polling, webhook and write-back), see [docs/ADAPTERS.md](docs/ADAPTERS.md).
- The 3D floor seats the first 10 team members; more still appear everywhere else.
- With real data keep agents on **Approve** so nothing changes stage without a human.
- Requires a WebGL-capable browser. Built with React 19, three.js, @react-three/fiber and @react-three/drei.

- [`docs/AGENT-CONFIG.md`](docs/AGENT-CONFIG.md): the right-click **Config** popup for every agent.

## Starting a new client

```bash
scripts/new-client.sh acme --pack real-estate --brand "Acme Realty" --accent "#2F6FEB" --up
```

Creates `/docker/meridian-hq-acme/` with its own config, `.env` (free port, random admin token) and data folder. Put the client's LLM key in `.env`. A ready client example is in `examples/standards/` (see `docs/STANDARDS.md`). `npm test` checks every pack; CI runs lint, tests, build and a Docker build.

## Documents

Reps write proposals, invitations, attendee lists, fee statements and reports as PDF, PowerPoint, Excel or Word in the client's brand, and file them in the filing cabinet in the office. See `docs/DOCUMENTS.md`.
