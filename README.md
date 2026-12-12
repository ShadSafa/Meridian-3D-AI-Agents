# Meridian 3D AI Agents

A customisable 3D AI agents office, built by Meridian Intelligence as a white-label template for clients. This repo started from the Neon HQ sales dashboard; the review, architecture and roadmap are in [`docs/TEMPLATE-PLAN.md`](docs/TEMPLATE-PLAN.md).

## Deploy for a client (VPS)

```bash
cp .env.example .env              # set CLIENT_SLUG and PORT
$EDITOR public/client.config.json # client brand, accent, currency
docker compose up -d --build
```

Client branding is read from `client.config.json` at startup, so it can be changed later without a rebuild. Without Ollama the AI falls back to the built-in rule-based assistant.

---

## Base dashboard (Neon HQ)

A complete sales CRM with a **live 3D office run by AI**. **Neon**, the AI Head of Sales, works from a glass office and runs the floor. Every rep is an **AI agent** with a customisable 3D character: reps qualify leads, write proposals and follow-up emails, and close deals with a local model, and their work updates the CRM. **Nova**, a flying AI coach robot, coaches whoever is behind. Stand-up meetings are real: the reps report on their own numbers, Neon assigns action items, and the minutes are saved.

The theme is clean and light: charcoal plus one accent colour, a warm oak floor and a sage feature wall. The AI is local, and data is stored in the browser.

## The AI office

| Who | What they do |
|---|---|
| **Neon** (AI Head) | Takes your commands from the office command bar or the chat drawer: "Run the daily stand-up", "Emma, follow up Nimbus Labs", "Assign a new lead from Acme to Leo", "Move DL-1042 to Won". It calls reps into the glass office to brief them, chairs meetings and assigns action items. Uses tool calls on Ollama, and a built-in parser when offline |
| **Reps** (AI agents) | Each rep picks their next open deal and does the stage's job with the local model: qualify (Lead), write the proposal (Qualified), follow up (Proposal), close (Negotiation). The text appears as a speech bubble in 3D, is logged in the AI workforce card, is saved as the deal's latest note, and moves the deal. In **Approve** mode each stage change waits for your approval |
| **Nova** (coach robot) | Flies to the reps furthest from target, beams a coaching tip, and boosts their win rate for a while |
| **Emails** | "Write email" on any deal (Pipeline card, Recent activities menu, or a rep's popup in the office), or tell Neon "Chloe, email Sora Travel". The deal owner writes a full email (subject and body) with the local model, matched to the deal stage: intro, proposal, follow-up, closing or thank-you. Edit it, then copy it or open it in Gmail, Outlook or your mail app. Every draft is saved under the ✉ icon. Reps' follow-ups now produce full drafts too |
| **Stand-ups** | Everyone walks to the meeting table. Neon opens, four reps give first-person updates from their real numbers, and Neon assigns the three biggest open deals as action items. Minutes are saved ("Last minutes"), then the reps go back and work those deals |

## Features

| Area | What you get |
|---|---|
| **Overview** | The whole page is the live 3D office. A dock of icons on the left opens floating panels over it: total revenue and pipeline, key metrics, revenue overview chart, top performers, monthly target, recent activities (search, filters, bulk actions, export) and the AI workforce. Or just ask Neon ("revenue overview dikhao", "show top performers") and it opens the right panel |
| **3D sales floor** | 10 desks, Neon's glass office, a meeting table, a lounge and coffee corner, and a wall TV with live revenue. Click a rep to zoom in and see their stats or send them to work. A command bar for Neon, full-screen mode and orbit/zoom camera controls |
| **Pipeline** | Kanban board (Lead → Qualified → Proposal → Negotiation → Won/Lost) with drag and drop. Dropping a card on **Won** credits the rep, and their 3D character cheers. Filter by rep, export CSV |
| **Contacts** | Every client account with owner, status (Customer / Prospect / Lead), open value and lifetime value. Search, status filters, sorting |
| **Team** | Rep cards with target progress, deals, calls, conversion and open deals. One click to coach a rep or jump to them on the floor |
| **Reports** | Twelve-month revenue trend vs target, revenue by rep, pipeline value by stage, and a conversion funnel. All charts have hover tooltips. Print and CSV export |
| **Settings** | Dashboard name, wall logo, your name, currency, accent colour, AI and demo toggles, team management with the **Character Studio**, data import/export |
| **Nova AI** | A chat drawer in English or Roman Urdu. Nova sees the live team and pipeline numbers and can call or end meetings and coach reps through tool calls. In auto-coach mode it coaches the weakest reps on its own |
| **Extras** | Global search (reps, deals, contacts), notifications, toasts, URL tabs (`#pipeline`), deep links (`?focus=emma`), responsive layout |

## 3D controls

Drag to rotate · right-drag (or two fingers) to pan · scroll, pinch or the on-screen + / − buttons to zoom · **W A S D** / arrow keys to move · **Q / E** to turn · **+ / -** to zoom. Click a rep to zoom in on their card; close it to zoom back out. Click Neon to open the command sidebar. The full-screen button shows only the office.

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
```

### Local AI (recommended)

```bash
ollama pull qwen2.5:3b     # or any chat model, e.g. llama3.1:8b for better answers
ollama serve
```

Nova picks the first installed model automatically. To override it:

```bash
VITE_OLLAMA_MODEL=llama3.1:8b npm run dev
OLLAMA_HOST=http://10.0.0.5:11434 npm run dev     # Ollama on another machine
```

Without Ollama, Nova falls back to a built-in rule-based assistant. Everything else works the same.

> The Ollama proxy is set up for `npm run dev` and `npm run preview`. When you deploy `dist/` behind your own server, forward `/ollama/*` to your Ollama host (see `vite.config.js`).

## Make it yours

### 1. From the UI (no code)

Open **Settings** to:
- rename the dashboard and the wall logo, and set your name and currency
- pick the accent colour; the UI and the 3D office both follow it
- add, edit or remove reps. **Edit** opens the Character Studio: name, role, target, team colour, skin tone, hair (short, spiky, bun, long, bob, curly, hijab), hair colour, outfit (blazer, hoodie, t-shirt) and accessory (headset, glasses, cap), with a live 3D preview
- **Start empty** to clear the demo data, or **Restore demo** to bring it back
- turn **Demo activity** off once you use real data

Changes save automatically in the browser (localStorage).

### 2. Bring your data

- **Import deals (CSV):** columns `title, company, value, stage, owner, created`, in any order and any case. Owners are matched to reps by name; unknown owners are added as new reps.
- **Import / export workspace (JSON):** team, deals and settings in one file, for backups or for moving between machines.

### 3. Connect a backend (JavaScript API)

The dashboard exposes `window.NeonHQ`, so your own code can push real events. The 3D characters react to them.

```js
NeonHQ.addDeal({ title: 'CRM Migration', company: 'Acme', value: 4200, owner: 'Emma', stage: 'Proposal' })
NeonHQ.moveDeal('DL-1042', 'Won')          // owner's revenue goes up and their character celebrates
NeonHQ.advanceDeal('DL-1042')              // next stage
NeonHQ.setRepTask('emma', 'calling')     // 'calling' | 'typing'
NeonHQ.celebrate('Jake')                  // trigger a celebration
NeonHQ.coach('Max')                     // Nova flies over and coaches
NeonHQ.callMeeting(); NeonHQ.endMeeting()
NeonHQ.command('Leo, follow up Kite Logistics')   // any natural-language order to Neon
NeonHQ.work('sophie', 'DL-1042')             // Sophie's AI agent works that deal now
NeonHQ.addRep({ name: 'Sana', role: 'SDR', hair: 'long', outfit: 'hoodie', color: '#2F6FEB' })
NeonHQ.updateRep('sana', { target: 40000 })
NeonHQ.importWorkspace({ members: [...], deals: [...] })
NeonHQ.getState()
```

Example: stream deal updates from a WebSocket.

```js
const ws = new WebSocket('wss://your-crm.example/events')
ws.onmessage = (e) => {
  const ev = JSON.parse(e.data)
  if (ev.type === 'deal.created') NeonHQ.addDeal(ev.deal)
  if (ev.type === 'deal.stage') NeonHQ.moveDeal(ev.id, ev.stage)
  if (ev.type === 'rep.call') NeonHQ.setRepTask(ev.rep, ev.active ? 'calling' : 'typing')
}
```

### 4. Defaults in code

`src/config.js` holds the product defaults (name, accent, currency, demo mode). `src/data/team.js` and `src/data/crm.js` hold the demo team and deals.

## Data model

```ts
Rep  { id, name, role, color, skin, hair, hairColor, accessory, outfit, sales, target, deals, calls }
Deal { id, title, company, value, stage: 'Lead'|'Qualified'|'Proposal'|'Negotiation'|'Won'|'Lost', ownerId, createdAt, updatedAt }
```

## Reusing the 3D characters in other projects

The characters are plain React Three Fiber components built from primitives, with no model files. They work in any R3F scene:

```jsx
import Chibi from './scene/Chibi'
import { applyPose, blink } from './scene/poses'

function Rep() {
  const rig = useRef(null)
  useFrame((s, dt) => {
    applyPose(rig.current, 'wave', s.clock.elapsedTime, dt) // type, call, talk, cheer, listen, meeting, walk, wave, champion
    blink(rig.current, s.clock.elapsedTime)
  })
  return <Chibi ref={rig} look={{ skin: '#e9b892', color: '#F26B3A', hair: 'bun', hairColor: '#2b1a12', outfit: 'blazer', accessory: 'headset' }} />
}
```

`src/ui/CharacterPreview.jsx` is a ready-made turntable preview you can drop into any page.

## Project layout

```
src/
  config.js            product defaults
  api.js               window.NeonHQ integration API
  crm.js               deal actions (move, win, add, CSV export)
  workspace.js         import/export, reset, start empty
  store.js             global store + localStorage persistence
  data/                demo team, deals, companies, character options
  sim/                 demo activity generator (switchable)
  ai/                  Nova: Ollama client, prompts, tools, autopilot
  scene/               3D office (reps, Neon, Nova, furniture, wall TVs)
  ui/                  shell, views (Overview, Pipeline, Contacts, Team, Reports, Settings), drawer, modals
```

## Notes

- The 3D floor seats the first 10 reps; larger teams still show everywhere else.
- With real data, keep **AI rep agents** on *Approve* (Settings) so no deal changes stage without you. "Start empty" sets this automatically.
- Requires a WebGL-capable browser. The 3D view adapts its resolution to keep frame rates smooth (about 50–60 fps full-screen on a Retina MacBook).
- Built with React 19, three.js, @react-three/fiber and @react-three/drei.
