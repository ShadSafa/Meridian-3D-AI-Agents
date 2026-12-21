# Pipelines

A pack has one **main pipeline** (its top-level `stages`, described by `pipeline`) and can add more in `pipelines`.
Each pipeline has its own stages, a head (`lead`), a `team` (names from the roster) and a short `about`.

```json
"pipeline":  { "id": "accounts", "name": "Key accounts", "lead": "Mariana", "team": ["Karim", "Nour", "Meshal"], "about": "..." },
"pipelines": [ { "id": "content", "name": "Content & social", "lead": "Mariana", "team": ["Omar", "Yara", "Rana"], "stages": [ ... ] } ]
```

Rules

- **Stage ids are unique across all pipelines.** A stage id tells which pipeline a card is in, so a card has no separate pipeline field. `npm test` checks this.
- Each pipeline has open stages, exactly one `won` stage and one `lost` stage. Open stages need a `job` (the agent's work there).
- Only the **main pipeline** credits sales and feeds the Overview and Reports totals. Finishing a card in another pipeline celebrates it but credits nothing, and the last step there always finishes (it is never lost at random).

Routing between people and pipelines (set on a stage)

- `"by": ["Yara"]` — when a card enters this stage it goes to the least busy of those people.
- `"opens": { "stage": "Brief received", "by": ["Hana"] }` — when a card enters this stage a linked card starts at that stage in another pipeline, owned by the least busy of those people. The linked card keeps `linkedFrom`. When it finishes, the card that asked gets a note in its history.

A member can also be added to a pipeline's team without editing the pack: set `pipelines: ["content"]` on the member.

The Pipeline tab shows one tab per pipeline. New cards ask for the pipeline and default the owner to its team.

Country routing

- A card has an optional `country` (set in the New card form and the card panel).
- The pack maps countries to reps in `countries` (for example `"Oman": "Meshal"`), with `countryAliases` for other spellings.
- A stage handoff with `"byCountry": true` gives the new card to that country's rep, and falls back to the least busy of `by` when the country is empty or not listed.
