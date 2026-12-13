# Office packs

A pack is one JSON file that turns the template into a different kind of office: who works there, what the pipeline stages are, what each agent does at each stage, and the words used on screen. No code changes.

Built in: `sales` (B2B sales), `real-estate`, `recruiting`, `support` (customer support desk, counts effort points instead of money), `standards` (HR consultancy and training: proposals, events, invitations, RSVPs, fees; see `docs/STANDARDS.md`). Pick one in `public/client.config.json` (optional `font` and `fontUrl` set the brand font):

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

## Metrics: what the office measures

The dashboard's main figure, its goal and the value of each item are configurable, so offices that do not count money fit. Add a `metrics` block to the pack; every key is optional and the defaults are the sales wording.

```jsonc
"metrics": {
  "unit": "number",                    // "money" (default) or "number"
  "label": "Effort points resolved",   // the main figure, in headings and charts
  "short": "Resolved",                 // the same on an agent's card
  "targetLabel": "Monthly goal",
  "valueLabel": "Effort points",       // what each item's value means
  "avgLabel": "Avg {item} effort",
  "callsLabel": "Replies",             // the activity count on an agent's card
  "wonWord": "resolved", "lostWord": "closed without a fix", "winRateLabel": "Resolution rate",
  "suffix": " pts",                    // after a number-unit figure
  "valueRange": [1, 8], "valueStep": 1, "defaultValue": 3,   // demo and default item values
  "history": { "main": [/* 11 numbers */], "target": [/* 11 numbers */] }  // optional: past months for the charts
}
```

How it fits together:

- A won item credits its `value` to the owner, exactly as before; with `"unit": "number"` that value is shown as a plain number (with the suffix) everywhere money used to appear: cards, charts, the wall screen, prompts and emails.
- Targets and each agent's "sales" figure in the roster use the same unit, so write the roster numbers in points, tickets, and so on.
- Past-month history is scaled to the roster's targets unless you supply `history`.
- Agent KPIs (Config > KPIs) are separate and have their own units. They already cover tickets resolved, response time and similar figures.
- Other optional pack keys: `adminRole` (the signed-in person's job title) and `coachTips` (the coach's lines when no AI is available: `done`, `close`, `lowConversion`, `behind`, `steady`, with `{name} {pct} {gap} {items}`).

See `src/packs/support.json` for a complete non-money pack.

## Attendees (events and trainings)

Set `"attendees": true` at the top level of a pack to add an **Attendees** tab to every item: per-person RSVP, fees and payments, event date/venue/seats, CSV export. See `docs/STANDARDS.md`. Use `{attendees}` in a stage's `job.prompt` to give the agent the current attendee summary.
