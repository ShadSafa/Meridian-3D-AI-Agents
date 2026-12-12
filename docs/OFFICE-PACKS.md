# Office packs

A pack is one JSON file that turns the template into a different kind of office: who works there, what the pipeline stages are, what each agent does at each stage, and the words used on screen. No code changes.

Built in: `sales` (B2B sales), `real-estate`, `recruiting`. Pick one in `public/client.config.json`:

```json
{ "pack": "real-estate", "brand": "Acme Realty HQ", "accent": "#2F6FEB" }
```

For a client-specific pack, mount a file and point to it: `"packUrl": "/my-pack.json"`.

## Pack format

```jsonc
{
  "id": "real-estate",
  "terms": { "item": "listing", "items": "listings", "worker": "agent", "workers": "agents",
             "client": "client", "office": "agency floor", "idPrefix": "LS-" },
  "persona":    "System prompt shared by all agents. Placeholders: {brand} {head} {headRole} {coach} {workers} {office}",
  "headPrompt": "System prompt for the head agent (the one you chat with).",
  "head":  { "id": "head", "name": "Atlas", "role": "AI Head of Agency", "look": { /* skin, hair, outfit... */ } },
  "coach": { "name": "Echo" },
  "wallTagline": "Find the right home, faster.",
  "defaultRole": "Property Agent",
  "roster":    [ /* 9 team members: name, role, look, target, skill */ ],
  "companies": [ /* demo clients: name, color, contact, phone */ ],
  "titles":    [ /* demo item titles */ ],
  "stages": [
    { "id": "Inquiry", "label": "New inquiry", "tone": "blue", "kind": "open", "weight": 5,
      "job":   { "title": "Qualifying inquiry", "prompt": "...", "fallback": "...", "dropIf": "not serious|skip" },
      "email": { "goal": "...", "subject": "...", "body": "..." } },
    /* more open stages, then exactly one "won" and one "lost" stage */
  ]
}
```

Rules:

- `kind` is `open`, `won` or `lost`. Order matters: items move through the open stages in order. The **last open stage** ends in a win or a loss decided by the agent's skill; the earlier ones advance to the next stage.
- A won item credits the owner's revenue and triggers the celebration on the 3D floor.
- `job.prompt` is sent to the LLM; `job.fallback` is used when no AI is available. Set `job.email: true` to have the agent draft a full email at that stage.
- Templates can use `{company} {title} {titleLower} {value} {first} {sign}`. `{first}` is the contact's first name, `{sign}` the agent's sign-off.
- Stage `id`s are stored with the data, so avoid renaming them after a client has live data.

## What packs do not change yet

The metrics are still revenue-and-target based (money value per item, monthly target per person). Offices that do not fit that model, such as customer support with SLAs, need configurable metrics. That is on the roadmap (see `TEMPLATE-PLAN.md`).
