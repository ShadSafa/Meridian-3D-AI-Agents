# Pipelines

A pack has one **main pipeline** (its top-level `stages`, described by `pipeline`) and can add more in `pipelines`.
Each pipeline has its own stages, a head (`lead`), a `team` (names from the roster) and a short `about`.

```json
"pipeline":  { "id": "accounts", "name": "Key accounts", "lead": "Sales & Marketing Director", "team": ["Karim", "Nour", "Meshal"], "about": "..." },
"pipelines": [ { "id": "content", "name": "Content & social", "lead": "Sales & Marketing Director", "team": ["Omar", "Yara", "Rana"], "stages": [ ... ] } ]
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

## Processes and documents per pipeline (from the rep skills files)

- **Service ("pillar")**: a card can be Corporate training, Consultancy or Public training. The Key accounts "Proposal" step opens a brief for Hana (training) or Elias (consultancy).
- **Handoffs** carry a note (who sent it, from where, last update). `opens` can be a list with `when` conditions, `byCountry`, and `byPillar` (public training goes to the public-training seller; it falls back to the country owner when that person is not on the roster).
- **Waiting stages** (`waits`, `onParentWon`, `onParentLost`): the consultancy card waits "With sales" and moves to delivery when the sales card is won, or closes when it is lost.
- **Documents**: `docTemplates` in the pack become document kinds, offered only on the pipelines they name (`pipelines`). `docs.auto` makes them at a stage; `gate: false` means internal documents do not wait for approval.
- Launch pack in Public training opens a Content brief for Omar.

## Keeping the process map current

`docs/PIPELINE-MAP.md` lists every pipeline's steps, who can do each, the documents in and out, and the handoffs. It is generated from the pack: after changing stages, people, `opens`, `docs.auto` or `docTemplates`, run `npm run map` and commit the result. `npm test` fails if it is out of date. The same information shows in the app under Pipeline → Process map.

## Editing pipelines in the app

Pipeline tab → **Edit** (admins; anyone on a single-user install). You can rename steps, choose who can do each, change the AI task, choose the documents made at a step and whether they wait for approval, reorder open steps, and add or remove steps. Edits are saved on the server in `data/pipelines.json` (with a change log) and laid over the pack when the app starts (`src/pipelineEdits.js`, `src/pipelineLoad.js`), so the pack stays the default; "Reset to the original steps" removes the edits. A step that has cards, or that another pipeline hands cards to, cannot be removed. To make edits permanent in the pack, copy the step definitions from `data/pipelines.json` into `src/packs/<client>.json` and run `npm run map`. A pipeline can have several closed steps (declined, cancelled, on hold). Every saved version is kept on the server (the last 20 per pipeline) and can be loaded back in the editor; "Reset to the original (as shipped)" goes back to the pack. A document at a step can name a template file. Handoff rules, pipeline words and new pipelines are not editable yet.

## The two sales processes (from the process maps)

- **Corporate training sales** (the main pipeline) follows "B2B Corporate Training Sales Process Map": Targeting & prospecting, Qualification & triage, TNA, Programme scoping & trainer lock, Proposal & walkthrough, Commercial alignment & negotiation, Closing & delivery handoff. Each step shows its target time and forecast weight. Fewer than about six participants close the card as "Routed to public training", which opens an enquiry for Nourhane.
- **Consultancy sales** follows "Consultancy Sales Process Map": the same seven steps with a screening gate and MEDDPICC discovery. Not-ready leads close as "Back to nurture" and go back to Leya.
- The "Scoping" step opens a card for Hana (training) or Elias (consultancy). When that card reaches its drafting step (`advancesParent`), the sales card moves on to the proposal step. When the sale is signed, a mobilisation invoice card opens for Jad, and Elias's consultancy card goes on to delivery.
- Cards saved under the old step names (Enquiry, Proposal, Planning...) are moved to the nearest new step (`stageRenames` in the pack).
- When an AI rep closes a card without a win, it gives a reason from the same list people use, based only on what is on the card.

## Pipeline editor, phase 2

In Pipeline, Edit (admins only), each pipeline now also has:
- **Words and fields on the cards**: what one card is called, the labels of the title, company and value fields, whether a value, course, attendees tab, emails tab, service or seat type is asked.
- **Hands work to another pipeline** (on every step): add or remove handoffs, choose the step and who takes the card, a condition (always, by service, group seats), the country rep first, whether the value carries across, and a title prefix.
- **Step flags**: move the card that asked for this one on to its next step, and a waiting step with where it goes when the sales card is won or closed.
- **Timing**: target time and forecast weight per step.
Saves are checked first (a handoff must point at a real step and a real person). The change log, earlier versions and reset to the original work as before.

## Pipeline editor, phase 3: new pipelines

In Pipeline, the **+ New pipeline** tab (admins only) asks for a name and a starting point: a blank pipeline (one step, Done, Closed) or a copy of an existing one. A copy gets its own step ids, and its waiting steps and handoffs follow them. The new pipeline opens in Edit; it can use every document type, and is added after the shipped pipelines. Its words default to "card" with no value field, which can be changed under "Words and fields on the cards".

- A pipeline made in the app is saved in `data/pipelines.json` like other edits (`created: true`), with the same change log and earlier versions.
- **Delete this pipeline** (instead of "Reset to the original") is only allowed when it has no cards and no other pipeline hands cards to it.
- Names must be different from other pipelines. The shipped pipelines cannot be deleted, only edited.

## MEDDPICC (consultancy discovery)

Pipelines with the "Has the MEDDPICC questions" word (Consultancy sales) show eight boxes on the card's Details tab: Metrics, Economic buyer, Decision criteria, Decision process, Paper process, Identified pain, Champion, Competition. Leaving a step marked `needsMeddpicc` (Diagnostic discovery) moves forward only after a warning if the economic buyer, pain or champion is empty (the person can still go ahead). The answers are given to the AI when it writes the discovery summary and other documents. AI reps' moves still go through the approval gate and do not check these answers.

## Reading a document before approving

In the AI workforce panel, an approval with documents made at its step has a **Read** button. It shows the words of those documents (the same text as the downloaded file) under the approval, with a link to the cabinet to add remarks. The cabinet's **Review** panel shows the same text above the remarks box. Approve and reject work as before.

## Rates (consultancy)

Consultancy sales and Consultancy cards have a **Rates** block on the Details tab: consultant day rate, number of days, travel and expense terms, tax or VAT, and partner commission buffer (`src/rates.js`). Turn it on for another pipeline with "Has the rates fields". Leaving the Margin review step (`needsRates`) forward warns if the day rate, expenses or tax is empty. The margin review's AI task reads the rates from the card (`{rates}` in its prompt), and names what is missing instead of guessing or pointing at someone else. Rates and MEDDPICC answers are copied onto a card that a handoff opens.

## Internal documents are Markdown

Documents that stay inside the team (TNA intake, brief checks, scope and approach brief, discovery summary, kickoff and delivery handoffs, lead and participant handoffs, wrap-up report, content brief, candidate scorecard, onboarding checklist, course outline, handoff summary) are filed as **Markdown (.md)**, about 1 KB instead of about 90 KB. Client-facing ones stay Word, PDF or PowerPoint: proposal, executive summary, commercial schedule, champion one-pager, mutual action plan, fee statement, attendee list, closeout pack, cohort fact sheet, content pack, project charter and RAID log.

- Markdown needs no document skill: any rep can write it.
- They stay in the cabinet with approval, remarks, versions and the coach's check. Read them in the app; **Download** gives the `.md`, **As Word** makes a Word file from the text at that moment.
- A rep's next task sees the latest Markdown documents on the card, and on the card that handed it over (`src/ai/docContext.js`), so a handoff carries its facts forward.
- Per document type, the format can be changed in the pipeline editor (Markdown is the first choice for these types). Existing Word files are left as they are.

## the head agent's guidance (approvals and cards)

- **The head agent's view on an approval:** when a rep's move or document waits for your approval, the head agent adds a line under it: *Approve*, *Hold* (something needed is missing or wrong, and what) or *Note*. He reads the card, its notes and recent activity, the documents on it, the step's target time, the next step, and the MEDDPICC and rates gaps (`src/ai/hady.js`, `src/hadyCore.js`). Without the AI he gives a built-in line from the same gaps.
- **Ask the head agent** (card, Overview): guidance, up to three next actions, and **suggested values** for empty MEDDPICC and rates fields. Suggestions are starting points to check. Nothing is saved until you press **Use** (or **Use all**), and only empty fields are filled. For facts only the client can know, he writes "To confirm: " and the question to ask. The guidance is saved on the card and marked as written at an earlier step if the card has moved.
- the head agent only advises: no card moves, nothing is sent, and the approval step stays in force. Each answer is one AI call, counted in AI usage.

## The coach's advice (Compass)

Compass's tips come from the rep's own open cards (`src/coachFocus.js`), best first: a needed field still empty at a gated step (MEDDPICC, rates), a document sent back with remarks, a card closest to signature, a card with no activity for four days or more, a card with no contact. His free rounds use the top one as the tip, naming the card and the single next action. When you ask him to coach someone, the AI gets the top three facts and must use only those. The advice is also kept on that card ("Compass's advice" under the note), and a rep's next AI turn on the card reads it for 24 hours. Waiting steps and closed cards are left out. With nothing standing out, he gives the general tip from the rep's targets as before.

## Which pipelines count toward the sales totals

The main pipeline and any pipeline with `"sales": true` (Consultancy sales and Public enrollments in the Standards pack; a tick in the pipeline editor) count toward the totals: finishing a card there credits its owner, adds to the revenue and wins in Reports and Overview, and to the sales on the wall display. Finishing a card in another pipeline (a proposal ready, an invoice collected, content published) shows to the team but adds no revenue, so the same sale is not counted twice. Reports has a **Cards by pipeline** table that shows what each pipeline has in progress, finished and closed. Cards that finished in a sales pipeline before this was added are credited once when the app loads.

The **open totals** follow the same rule: Open pipeline, "Total N open" and the open value in Reports and Overview add up the in-progress cards of every sales pipeline (the main one, Consultancy sales and Public enrollments). The three wallets on the revenue card (awaiting reply, closing soon, closed) also add up the second-to-last step, the last step and the finished cards of each sales pipeline. A pipeline's own board header counts only its own cards. The conversion funnel in Reports still follows the main pipeline's steps.

## Orders to the CEO, the stall watch and the morning briefing

**Orders.** Write the CEO a plain request such as "Prepare a proposal for a new client in KSA, called "X", contact person "Y", a set of 3 corporate trainings on soft skills and sales skills, agreed budget 120,000 USD". He reads the client, contact, country, number of trainings, theme and budget (`src/orders.js`), then plans it without doing any work himself:

1. The sale opens in Corporate training sales (Consultancy sales when the order has no training) for the seller who covers the country (`pack.countries`), with the contact, country and budget filled in.
2. It moves to the step that opens the proposal request, so the Training proposals pipeline gets its card for the proposals manager.
3. He picks the trainings from the catalogue (the AI chooses; a keyword search does it when the AI is off) and splits the budget so the fees add up exactly.
4. The usual proposal plan (research, content, trainers, fees, deck, his own check) is attached to the proposal card and handed to whoever's skills fit. The deck goes to the proposals manager, and everything waits behind the approval gate.

**Stall watch.** Every ten minutes (in the open leader window) he looks for open cards that have sat longer than their step's time plus a day (a step with no time written down gets 7 days). The worst three get a note on the card, a line in the activity feed and a hint the owner's next AI turn reads. A card is nudged at most once every three days, and cards whose plan is running are skipped.

**Morning briefing.** A bell in the dock opens it, and it opens by itself the first time you visit each day. It lists what waits for your approval, plans waiting for your answer, stuck cards, sales at the last step, wins and new cards in the last day. Click an item to open its card. Ask the CEO "good morning" or "brief me" to get the same list in chat.

## Partner commissions (off by default)

Turn it on in Settings ("Partner commissions"). While it is off nothing appears and nothing is checked. When on:

- A card's Details tab gets **Partner who referred it** and **Commission rate (%)**. The commission is the card's value times the rate.
- It is **due once the client has paid**: the Finance card opened from the won sale reaching "Collected". Before that it shows as "if won" or "waiting for the client".
- **Mark commission paid** on the card records it. Nothing is paid or sent from the app.
- Reports shows a Partner commissions table per partner (if won, waiting for the client, due, paid, cards with no rate).
- The CEO's watch (same ten-minute sweep as stalled cards) flags a partner card with no rate and a commission still unpaid after 14 days (`commissionDays`), at most once every three days per card, with a note, an activity line and a line in the morning briefing.

**Waiting for what a card opened.** A step flagged "AI reps wait here until the cards this one opened are finished" (`holdsForChild`; Training proposal and Consultancy presentation in the Standards pack) is worked by the rep once on arrival, and then the card stays put while the proposal or scoping card it opened is still open. When that card reaches its finished step (or is dropped) the rep carries on. A person can always move the card by hand. At the last step of the main selling pipeline the rep never decides won or lost: that is always a person's move.

## Office look (Settings > Office look)

Floor (light wood, dark wood, concrete, carpet), walls (five tints), lighting (daylight, warm evening, night), a seasonal dressing (none, Ramadan lanterns, National Day bunting in the accent colours, Christmas tree and lights) and decor pieces (rugs, framed posters, more plants). Saved in `settings.office`; the options are in `src/officeLook.js` and the 3D pieces in `src/scene/Decor.jsx`. Reset puts everything back to the default look.

## Rep looks

The Look tab of a rep's config card has quick looks (Classic, Creative, Executive, Gulf formal, Abaya, Casual) and a Randomize button, plus: more hair (ponytail, afro, braids, bald), facial hair (moustache, goatee, full beard), more outfits (polo, suit and tie, thobe, abaya), extras you can combine (earrings, watch, name badge, scarf) and a desk item (plant, mug, photo frame, flag, headphones). Options live in `src/data/looks.js` and the 3D pieces in `src/scene/Chibi.jsx` and `src/scene/Furniture.jsx`. A rep saved before these options existed keeps their look.

**Country and the contact book.** A step for the sellers (Karim, Nour, Meshal) keeps a card with the seller who covers its country (`pack.countries`), so a KSA card stays with Nour as it moves from step to step; with no country, or a country nobody covers, the least busy seller takes it. Every client company on a card also gets an entry in the Contacts list (with the card's contact, email, phone and country), and a blank field on an existing entry is filled from the card. This covers cards the CEO opens, imports and cards added by hand.

## Call logging and availability

A card has a **Calls** tab: who called, how many minutes, what came of it (spoke to them, meeting agreed, call back, voicemail, no answer, not interested) and a note. Logging a call adds a line to the card's history and activity feed, counts as movement for the stall watch, and raises the rep's call count (and any KPI sourced from "Calls logged"). Nothing is dialled.

Ticking **on the call now** marks the rep busy for those minutes (`member.callUntil`; "End call" on the tab frees them early). While someone is busy:

- AI reps do not start a new step, the CEO's stall watch skips their cards until the next sweep, Compass does not visit them, and new cards go to a free colleague first (a card kept by country stays with its country owner).
- The Team list and rep card say "On a call · N min left", and the morning briefing lists who is on a call and how many are free.

Reports has a "Calls, last 7 days" table (calls, answered, meetings agreed, minutes per rep). In a demo office the calls are still faked at random; in a real one a rep shows as on the phone only when a live call is logged, and the Desk activity choice in the rep config is hidden. Code: `src/calls.js` (pure), `logCall`/`endCall` in `src/crm.js`.

## The same order twice

An order to the CEO for a client and amount that already has a sale card (open or signed, same client name loosely matched, same budget) does not open a second card; the CEO says which card it is. Two sale cards for the same client and amount that already exist are flagged in the morning briefing ("delete the extras: the totals count each card"). Deleting a sale card now offers to delete the cards it opened (proposal, invoice, ...) with it, and takes back what they credited. Code: `clientKey/sameSale/duplicateSales` in `src/ceoWatch.js`, `linkedCards` and `deleteDeal(..., { withLinked })` in `src/crm.js`.

## One deal, one amount

A sale card holds the deal's amount. A card that another card opened (`linkedFrom`) is the same deal's next step: when a sales card sits under another sales card, in any pipeline, its value is shown but is not added to the open or won totals, the pipeline column totals, the Contacts figures, the monthly credits or the owner's sales and deal count, and winning it credits nothing. The card says "Same deal as PR-xxxx". Cards that are not in a sales pipeline (proposals, finance, content...) were never summed. A one-off repair (`fixChildCredits`, run by the CEO's sweep) takes back credit that such cards already gave. Code: `src/amounts.js`, `holdersOf` in `src/lib/stats.js`.

Each rep's sales and deal count are kept as running totals. **Settings > Data > Recalculate sales** sets them again from the won cards that exist (plus credited attendee payments), which clears figures left behind by deleted or moved cards. In a real (not demo) office this also runs once by itself. Code: `recountSales` in `src/crm.js`.

## Requests that are not sales (intake)

A pipeline can say what it takes in: `"intake": { "label": "campaign", "words": ["campaign", "linkedin", ...], "contact": "Sales & Marketing Director" }`. When you give the CEO a request that is not a sales order or a proposal brief (for example a social media campaign), he matches it to the pipeline whose words fit (two hits, or "campaign" plus one more), opens a card there with the company as the client and the `contact` person as the client contact, gives it to the owner of the first step, and replies with the pipeline's steps: who does each, and what it files (from `pack.docs.auto`). The card title carries what, for what and when (channels, period); the full request is the first note, and the document writers read notes. Nothing is posted or sent; documents wait for approval. Standards has intake on Content & social, R&D and Trainers & HR.

Every rep, Compass and the CEO also read each pipeline's `about` line: reps in their own prompts (a campaign card is worked as marketing, not as a sale), Compass for the cards of the rep he visits, and the CEO for all of them. Code: `src/intake.js` (pure), `src/ai/intake.js`, `src/pipelineGuide.js`.

## Pictures, video and audio on a card

The Documents tab has "Attach pictures, video or audio" (up to 25 MB each; PDFs too). Pictures, video and audio play inline; any file can be downloaded or deleted, and deleting the card deletes them. They are stored with the documents. The reps do not make media: they write briefs, scripts and shot lists, and the media comes from a person or their tools. Code: `addAttachment`/`removeAttachment` in `src/crm.js`, `src/ui/Attachments.jsx`.

Intake also covers leads ("find 20 HR directors", lead lists), finance ("Invoice Al Futaim for the first instalment, 40000 USD": the client and the amount are required, and the CEO asks if either is missing), trainers, R&D and public cohorts (the city becomes the card's company). `intake.strong` lists words that are enough on their own; otherwise two `words` must appear. `intake.client: "external"` means the request names its own client instead of using the office. Sales orders and proposal briefs are checked first and keep their own path.

Every step of every pipeline now has a time limit (`sla`), so the CEO's stall watch and the briefing flag content, finance, leads, R&D, trainer and event cards that sit too long, not only sales. New documents: Payment reminder (Finance, "Payment overdue"), Outreach messages in English and Arabic (Leads, "Lead outreach") and Registration confirmation (Public enrollments, "Seat registered"); they wait for approval because they go to people outside. Handoffs checked: signed training sale and signed consultancy deal each open a Finance invoice; a launch pack opens a Content brief; a group seat opens a proposal brief; a qualified lead opens the right sales card by service and country.

## Head covers

Besides the hijab, a rep can wear a **ghutra** (white, or any colour picked in the cloth colour swatches) or a **red shemagh** (red and white check), both held by the black double ring (agal), with the cloth falling past the ears to the shoulders. Choose them under Hair in the character studio; "Gulf traditional" is a quick look (thobe, ghutra, beard). Ears and hair are hidden under a cover. Code: `Ghutra` in `src/scene/Chibi.jsx`, `COVERS` in `src/data/lookOptions.js`.

Each rep has a **Gender** (Profile tab: Not set, Male, Female), set by you and never guessed. It narrows the look choices: a ghutra, shemagh, thobe and facial hair for men; a hijab and abaya for women; Randomize respects it. A packs's roster can also carry `"gender"` per rep.

## Picture quality

There is one picture quality (the old Balanced and High levels were removed). Wooden floors show their board joints as a faint relief with a thin gloss.

## Humanoid people

Settings > Office look > **People**: **Humanoid (experimental)** draws the team with realistic proportions: a small head with a jaw, nose, lips and eyes with a white, iris and pupil; a neck; long legs with knees; arms with shoulders, elbows and hands. They bend at the knees and elbows, and sit down onto the chair (the whole body lowers). **Refined cartoon** (the default) keeps the figures round with a smaller head and smaller eyes; **Cartoon** is the original. Hair, head covers, beards, outfits (a thobe or abaya now reaches the ankles), extras and the poses work in both. Code: the `humanoid` branch of `Chibi` in `src/scene/Chibi.jsx` and the elbow/knee split in `src/scene/poses.js`.

Refined cartoon also has a waisted torso with shoulder caps, hands with four fingers and a thumb, and softer shading (a warm glow on skin, a velvet sheen on cloth, a highlight on hair). Plain Cartoon is unchanged.

Everyone also has small signs of life (all character styles): each rep blinks on their own rhythm (sometimes twice), glances around (down at the keyboard while typing), breathes, sways and tilts their head, lifts their brows now and then, types in bursts with the hands out of step, and moves their mouth while on a call or talking. Code: `alive`, `browLift` and `blink` in `src/scene/poses.js`.

Office polish: every desk has a notebook with a pen and sticky notes on the panel; reps' fingers tap the keys while they type; sitting and standing ease in and out; name tags show a small icon for what a rep is doing (☎ on a call, ✦ AI working, ☕ coffee, ▤ filing, ☾ lounge). Settings > Office look > Lighting has **Follow the clock** (daylight 07:00-17:00, warm evening until 20:00, night after; re-checked every minute). Code: `resolveLight` in `src/officeLook.js`, `src/scene/useLightMood.js`.

Hair: every style now has a swept fringe with a side part (instead of blobs), and long hair is drawn as smooth tapering locks. New styles: Long waves, Low bun, Side braid, Pixie cut (the first three are offered for female reps; Pixie for everyone). Bun, Long, Bob and Ponytail were redrawn. Desk items no longer sit on top of each other (the personal item, plant and notebook each have their own spot, and the sticky notes are on the outside of the panel).

## Legal and money templates (Tier 1)

Drafted starting points, always for review: **Training services agreement** (Training closing), **Consultancy engagement letter and statement of work** (Consultancy closing), **Mutual NDA** (Consultancy qualification, Training needs analysis, Candidate interviewed), **Invoice** (Invoice due; replaces the plain fee statement there), **Trainer services agreement** (Candidate onboarded), **Certificate of completion** (Certification). Each is client-facing, so it goes through the approval gate. Sections marked `"fixed": true` in `docTemplates` (the legal wording and invoice lines) are never rewritten by the AI; anything not known reads "To be confirmed", and the first section of each agreement says it is a draft that a legal advisor must review. To use your own wording or layout, upload your file as a template (Settings > Document templates) and bind it to the kind.

## Delivery templates (Tier 2)

**Attendance sheet** (internal) and **Participant evaluation form** (Programme delivery), **Joining instructions** (Seat enrolled), **Payment receipt** (Payment collected), **Weekly status report** and **Change request form** (Consultancy delivery), **Final report to the client** (Consultancy sign-off), and a **Programme flyer** plus the built-in **Invitation** (Launch pack). Forms and tables are fixed; the narrative ones (status report, final report, flyer) are written by the AI from the card's facts only, with "To be confirmed" where a fact is missing. Attendance sheets and evaluation forms are one blank form per programme, not one per attendee.

## Extra templates (Tier 3)

Made automatically: **Credit note** (Payment written off), **Content calendar** and **Social post approval sheet** (Content scheduled, Content review; internal), **Trainer welcome pack** (Candidate calibrated), **Trainer rate card** (Candidate active; internal), **Pilot feedback form** (R&D review), **Course release note** (R&D released; internal), **Testimonial or case study request** (Wrap-up, Consultancy done). Available from a card's new-document menu but not made automatically: **Final payment notice** (Finance), **Meeting minutes** and **Follow-up email after a meeting** (sales, consultancy, events, proposals). The credit note, rate card and calendar leave amounts and dates blank for you to fill in.

## Starter template files (Word, Excel, Markdown)

`server/starter-templates/` holds an editable file for every document type, in each editable format it is made in: **PowerPoint** (.pptx) for the decks (the proposal, the proposal from a brief, the executive summary and the champion one-pager). They carry the Standards proposal design and have a slide for every kind of section: the cover, a plain text slide, outline cards, the course page (introduction, objectives, outline), trainer profiles with photos, the timeline, the fees card, a table, and the closing slide with next steps. The app picks the slide that fits each section and repeats it as needed (three trainers per slide, six cards, five milestones, nine table rows). Make them again with `node scripts/make-proposal-decks.mjs`. A template that has only the plain text slide still works: every section then goes on that slide as text, **Word** (.docx) for every Word/PDF type, **Excel** (.xlsx) for spreadsheets (invoice, attendance sheet, content calendar, rate card, charter and RAID log) and **Markdown** (.md) for the internal notes. The server copies them once into the templates folder (`data/templates`) when it starts; a file you delete or change is never put back. Settings > Document templates then offers **Use N starter templates for their documents**; edit the wording and design first if you like. The fields are `{{company}}` `{{title}}` `{{date}}` `{{reference}}` `{{prepared_by}}` `{{stage}}` plus `{{brand}}` `{{value}}` `{{contact}}` `{{country}}`, and `{{section:name}}` for the AI-written parts. **PDF cannot be a template** (the app always draws PDFs itself); a Word template is the way to get your own design. A document made from a template has the template's design only: it does not add the logo and styles the app's own layout adds. Regenerate the files after changing a pack template with `node scripts/make-starter-templates.mjs`.

## Per-attendee documents

Three document types use the attendee list of the card (people who have not declined):

- **Certificate of completion** and **Participant evaluation form** are made once for every attendee, in one file with each person on their own pages. The name is `{participant}` in the pack and `{{participant}}` in a Word template: a Word template holding that token is repeated for every attendee.
- **Attendance sheet** has the attendees' names and the company filled into its first rows (`{{participant_1}}`, `{{participant_2}}`... in a Word or Excel template). Extra rows stay blank for people who join late.

With no attendees on the card, one blank certificate or form is made.
