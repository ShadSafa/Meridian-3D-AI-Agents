# Meridian 3D AI Agents: template review and plan

Starting point: the "Neon HQ" 3D sales CRM (React 19, three.js, React Three Fiber, Vite). Goal: a white-label template that Meridian Intelligence customises and deploys for each client.

## 1. What the code is today

A single-page, browser-only app. No backend.

| Layer | Where | Notes |
|---|---|---|
| 3D office | `src/scene/` | Characters are built from primitives (`Chibi.jsx`, `poses.js`), so there are no model files. Light, fast and easy to restyle. The floor plan is in `data/team.js` (`LAYOUT`). |
| State | `src/store.js` | A tiny global store persisted to `localStorage`. The 3D scene reads it every frame. |
| Agents | `src/ai/` | `neon.js` is the head agent with tool calls, `agents.js` runs per-rep jobs, `nova.js` is the coach, `email.js` drafts email. All use a local Ollama model, with rule-based fallbacks when offline. |
| Integration | `src/api.js` | `window.NeonHQ` lets a host page push deals, reps and commands in. |
| Data | `src/data/`, `workspace.js` | Seed team and deals, CSV and JSON import and export. |

Health: `npm run build` and `npm run lint` pass. Bundle is about 1.4 MB (400 KB gzip).

## 2. Review: what is template-ready and what blocks selling it

**Strengths**
- Character Studio, accent colour, brand name and currency are already configurable from the UI.
- Fully offline demo mode. A client can see it working with no setup.
- No asset licensing risk, since everything is procedural.
- Approve mode keeps a human in the loop for AI actions.

**Gaps (in priority order)**
1. **It is a sales CRM.** Roles, deal stages, prompts and the "Neon" persona are hard-coded to sales. Clients will want other offices: support, recruiting, operations, real estate. The domain must become configuration.
2. **"Neon" and "Nova" are hard-coded in about 60 places.** The head agent and coach names, prompts and UI text need to come from config.
3. **Browser-only data.** Settings and workspace live in `localStorage`. Two staff members cannot share a workspace and clearing the browser loses data. A real client needs a backend.
4. **AI runs through a local Ollama proxy.** That works on a laptop. For clients it needs a server-side AI gateway, with provider choice (Ollama, Claude API, OpenAI) and the key kept off the browser.
5. **No auth, no multi-tenancy.** Fine for one deployment per client, not for shared hosting.
6. **Single 1.4 MB chunk.** Needs code-splitting, mainly the three.js scene.
7. **Floor plan fixed at 10 desks.** Larger teams do not appear in the 3D scene.
8. **No tests, no CI.**

## 3. Architecture for the template

**One deployment per client** (same model as the Paperclip project on the Hostinger VPS: one folder, one `docker compose`, one port). It is simple, isolates client data, and is easy to bill as a setup fee plus a monthly retainer.

```
Client config (JSON, edited per client, no rebuild)
   brand, accent, currency, office type, agent roster, persona names
        │
        ▼
3D dashboard (this repo, one Docker image for all clients)
        │  DataAdapter interface
        ▼
Adapters:  mock (demo, default)  |  REST/webhook  |  n8n  |  Supabase  |  client's own CRM
        │
AI gateway:  Ollama (local)  |  Claude API  |  OpenAI, behind a small server route
```

**Paperclip is an example, not a dependency.** It becomes one demo "office pack" (a sample roster and sample activity) shipped with the template, so the sales team can show prospects what an agent team looks like. Nothing in the template calls Paperclip. Clients connect their own systems through adapters.

## 4. Roadmap

**Phase 0: done in this commit**
- Original dashboard imported, rebranded to "Meridian 3D AI Agents".
- Runtime client config: `public/client.config.json` (brand, accent, currency, storage key) loaded at startup, no rebuild needed.
- Deployment: `Dockerfile`, `docker-compose.yml`, nginx with an Ollama proxy and health check. One folder per client on the VPS.

**Phase 1: make it generic (about 1 week)**
- Move persona names (Neon, Nova), role titles and deal stages into the client config, and replace the 60 hard-coded references.
- "Office packs": JSON files holding the roster, looks, stages, prompts and sample data. Ship packs for Sales, Support and Operations, plus a Paperclip-style demo pack.
- Make the wall logo, floor colours and the office layout (seats beyond 10) configurable.

**Phase 2: data and AI plumbing (1 to 2 weeks)**
- `DataAdapter` interface (`getAgents`, `getTasks`, `subscribe`, `command`) with a mock adapter and a REST/webhook adapter. This replaces the `window.NeonHQ` approach for production use.
- A small Node service next to nginx: AI gateway (provider switch, keys in env), plus persistence (SQLite or Postgres) so state is shared across users.
- Simple auth (one login per client, then SSO later).

**Phase 3: sell it (1 week)**
- `scripts/new-client.sh`: copies the template, writes `client.config.json` and `.env`, picks a free port, brings the stack up on the VPS.
- Setup guide, client onboarding checklist, pricing sheet and a demo URL for the agency site.
- CI (lint, build, Docker build), and code-splitting.

## 5. Commercial notes
- Licence: keep the repo private. Add a licence file that grants each client a single-deployment right.
- Offer tiers: Starter (branding, demo data), Pro (adapters to their tools, shared storage), Custom (new office pack and agent behaviours).
- Keep Approve mode on by default for clients with real data.
