# Meridian 3D AI Agents: template review and plan

Starting point: the "Neon HQ" 3D sales CRM (React 19, three.js, React Three Fiber, Vite). Goal: a white-label template that Meridian Intelligence customises and deploys for each client.

## 1. What the code is today

A single-page, browser-only app. No backend.

| Layer | Where | Notes |
|---|---|---|
| 3D office | `src/scene/` | Characters are built from primitives (`Chibi.jsx`, `poses.js`), so there are no model files. Light, fast and easy to restyle. The floor plan is in `data/team.js` (`LAYOUT`). |
| State | `src/store.js` | A tiny global store persisted to `localStorage`. The 3D scene reads it every frame. |
| Agents | `src/ai/` | `neon.js` is the head agent with tool calls, `agents.js` runs per-rep jobs, `nova.js` is the coach, `email.js` drafts email. Originally Ollama only; now LLM calls go through `provider.js` and the server gateway, with rule-based fallbacks when offline. |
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
1. **It is a sales CRM.** Phase 1 made roles, stages, prompts and wording pack-driven (Sales, Real Estate, Recruiting). Offices with different metrics, such as support, still need Phase 2.
2. ~~"Neon" and "Nova" hard-coded in about 60 places.~~ Fixed in Phase 1: they come from the office pack.
3. **Browser-only data.** Settings and workspace live in `localStorage`. Two staff members cannot share a workspace and clearing the browser loses data. A real client needs a backend.
4. ~~AI runs through a local Ollama proxy.~~ Fixed in Phase 1: server-side gateway, Claude by default, client's own provider and key supported.
5. **No auth, no multi-tenancy.** Fine for one deployment per client, not for shared hosting.
6. **Single 1.4 MB chunk.** Needs code-splitting, mainly the three.js scene.
7. **Floor plan fixed at 16 desks.** Larger teams do not appear in the 3D scene.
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

**Phase 0: done**
- Original dashboard imported and rebranded to "Meridian HQ".
- Runtime client config (`public/client.config.json`) and Docker/VPS deployment.

**Phase 1: make it generic (done)**
- **Office packs** (`src/packs/*.json`, see [OFFICE-PACKS.md](OFFICE-PACKS.md)): head and coach names, roles, pipeline stages, agent prompts, email templates, roster and wording now come from a pack. Shipped: B2B Sales, Real Estate, Recruiting. About 60 hard-coded "Neon", "Nova", "deal" and "rep" references replaced.
- **LLM gateway** (`server/`, see [LLM-PROVIDERS.md](LLM-PROVIDERS.md)): Claude by default using Meridian's key, kept on the server. A client can bring their own provider and key (OpenAI, OpenRouter, Ollama, any OpenAI-compatible endpoint) from the Settings page or `.env`. Replaces the Ollama proxy. Includes rate limits, a daily call cap and optional password protection.
- Single Node container (app plus gateway) replaces the nginx image.

Not done in Phase 1, moved on:
- **Customer Support and Operations packs.** These need configurable metrics (tickets, SLAs) because the dashboard's numbers are still revenue and target based. Moved to Phase 2.
- **A Paperclip-style demo pack.** Needs its real agent roster and workflows, which live on the VPS. Drop them into a pack file and it works.
- Configurable floor layout beyond 16 desks, and the wall logo and colours per pack.

**Phase 2: data and product plumbing (1 to 2 weeks)**
- **Done:** `DataAdapter` interface (`getAgents`, `getTasks`, `subscribe`, `command`) with a mock adapter and a REST/webhook adapter, see [ADAPTERS.md](ADAPTERS.md). `window.MeridianHQ` stays for demos and scripts only.
- **Done:** persistence on the server so state is shared across users, and basic login (see [SHARED-DATA.md](SHARED-DATA.md)). It is a JSON file, not SQLite or Postgres, which is enough for one client's team; swap `server/store.js` if one outgrows it.
- **Done:** configurable metrics (a pack `metrics` block, see [OFFICE-PACKS.md](OFFICE-PACKS.md)) and a Customer Support pack. An Operations pack is a new JSON file now.

**Phase 3: sell it (1 week)** (done: new-client script, CI, pack tests, code-splitting, first HR client `standards`; pricing sheet and demo URL remain)
- `scripts/new-client.sh`: copies the template, writes `client.config.json` and `.env`, picks a free port, brings the stack up on the VPS.
- Setup guide, client onboarding checklist, pricing sheet and a demo URL for the agency site.
- CI (lint, build, Docker build), tests and code-splitting.

## 5. Commercial notes
- Licence: keep the repo private. Add a licence file that grants each client a single-deployment right.
- Offer tiers: Starter (branding, demo data), Pro (adapters to their tools, shared storage), Custom (new office pack and agent behaviours).
- Keep Approve mode on by default for clients with real data.
