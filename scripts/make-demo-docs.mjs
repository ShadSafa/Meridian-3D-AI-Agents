// Writes docs/demo/*.md: the demo plan, setup, prompt sheet, one file per pipeline and one per module.
// Step names, people and documents come from src/packs/standards.json; talking points and sample data from scripts/demo-content.mjs.
// Run: node scripts/make-demo-docs.mjs
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { MODULES, PIPELINE_DEMO, RUN_OF_SHOW, SAMPLE_CARDS } from './demo-content.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const out = path.join(root, 'docs/demo')
const pack = JSON.parse(fs.readFileSync(path.join(root, 'src/packs/standards.json'), 'utf8'))
const write = (rel, text) => {
  fs.mkdirSync(path.dirname(path.join(out, rel)), { recursive: true })
  fs.writeFileSync(path.join(out, rel), text.replace(/\n{3,}/g, '\n\n').trimEnd() + '\n')
}
const fence = (lines) => '```text\n' + lines.join('\n') + '\n```'
const all = [{ id: 'accounts', ...pack.pipeline, stages: pack.stages }, ...pack.pipelines]

// --- pipeline files
const pipelineIndex = []
for (const p of all) {
  const d = PIPELINE_DEMO[p.id]
  if (!d) throw new Error(`no demo content for pipeline ${p.id}`)
  const open = p.stages.filter((s) => s.kind !== 'lost')
  const steps = d.steps.map(([t, x], i) => `${i + 1}. **${t}.** ${x}`).join('\n')
  const stageTable = p.stages
    .map((s, i) => `| ${i + 1} | ${s.label ?? s.id}${s.kind === 'won' ? ' (finished)' : s.kind === 'lost' ? ' (closed)' : ''} | ${s.job?.title ?? ''} | ${s.sla ?? ''} |`)
    .join('\n')
  const md = `# Demo: ${p.name}

${p.about}

**Goal of this part of the demo:** ${d.goal}

**Lead and approver:** ${p.lead}. **Team:** ${(p.team ?? []).join(', ')}.

## 1. Sample data

Type these into the card (or let the prompt below create it):

| Field | Sample value |
| --- | --- |
${d.cards.map((c) => `| ${c.field} | ${c.value} |`).join('\n')}
${d.attendees ? `\nAttendees to paste on the Attendees tab (one per line: Name, email, phone):\n\n${fence(d.attendees)}\n` : ''}
## 2. Prompts to type to the CEO

Replace D+n with a real date in YYYY-MM-DD form (for example D+10 becomes the date ten days from the demo day).

${fence(d.prompts)}
${d.brief ? `\nLong brief (Proposal from a brief, pasted as one message):\n\n${fence([d.brief])}\n` : ''}
## 3. The steps, in order

${steps}

**What the audience should have seen at the end:** ${d.outcome}

${d.edge?.length ? `**If there is time:**\n${d.edge.map((e) => `- ${e}`).join('\n')}\n` : ''}
## 4. The pipeline's steps (from the app)

| # | Step (as shown in the app) | The AI rep's job | Target time |
| - | - | - | - |
${stageTable}

To move a card by order, use the step's internal name (for example "Move Al Futtaim to Training won"). The full table with who does each step, documents and handoffs is in [../PIPELINE-MAP.md](../PIPELINE-MAP.md) and in the app under Pipeline > Process map.

${open.length} open steps. Nothing is sent to a client at any step: documents wait for approval.
`
  write(`pipelines/${d.file}.md`, md)
  pipelineIndex.push({ p, d })
}

// --- module files
const moduleIndex = []
MODULES.forEach((m, i) => {
  const n = String(i + 1).padStart(2, '0')
  const md = `# Demo module: ${m.title}

**Say:** ${m.pitch}

**Why the client cares:** ${m.why}

![${m.title}](img/${m.shot}.jpg)

## What to show, in order

${m.show.map((x, k) => `${k + 1}. ${x}`).join('\n')}
${m.prompts.length ? `\n## Prompts\n\n${fence(m.prompts)}\n` : ''}${m.notes.length ? `\n## Notes\n\n${m.notes.map((x) => `- ${x}`).join('\n')}\n` : ''}`
  write(`modules/${n}-${m.id}.md`, md)
  moduleIndex.push({ n, m })
})

// --- prompt sheet (everything in demo order)
const sheet = [
  '# Prompt sheet',
  '',
  'Every prompt for the demo in the order it is used. Replace D+n with a real date (YYYY-MM-DD) before pasting. Paste one at a time and wait for the reply.',
  '',
]
for (const r of RUN_OF_SHOW) {
  const m = MODULES.find((x) => x.id === r.module)
  sheet.push(`## ${r.min} min: ${r.title}`, '', r.what, '')
  if (m?.prompts.length) sheet.push(fence(m.prompts), '')
}
sheet.push('## By pipeline', '')
for (const { p, d } of pipelineIndex) sheet.push(`### ${p.name}`, '', fence(d.prompts), '')
write('99-prompt-sheet.md', sheet.join('\n'))

// --- sample data
write(
  '01-sample-data.md',
  `# Sample data

All names, companies and figures are invented for the demo. The six cards below carry the whole story; the pipelines files add their own details.

| Card | Company | Programme | Fee (USD) | Country | Owner | Service | Used for |
| - | - | - | - | - | - | - | - |
${SAMPLE_CARDS.map((c) => `| ${c.id} | ${c.company} | ${c.title} | ${c.value.toLocaleString('en-US')} | ${c.country} | ${c.owner} | ${c.pillar} | ${c.note} |`).join('\n')}

## Country routing used in the demo

${Object.entries(pack.countries).map(([c, r]) => `- ${c}: ${r}`).join('\n')}

Words such as Riyadh, Jeddah, Dubai, Abu Dhabi and Beirut are understood as countries too.

## The team

${pack.roster.map((r) => `- **${r.name}**: ${r.role}`).join('\n')}

Head agent: ${pack.head?.name ?? 'CEO'}. Coach: ${pack.coach?.name ?? 'Compass'}.

## Contacts to type on the cards

| Company | Contact | Email |
| - | - | - |
| Al Futtaim | Layla Haddad, Head of L&D | layla.haddad@example.com |
| Emirates NBD | Karim Saad, Training Manager | karim.saad@example.com |
| Gulf Logistics | Nadia Farah, HR Director | nadia.farah@example.com |
| Cedar Bank | Joe Rahme, Head of Learning | joe.rahme@example.com |
| Najd Holding | Fahad Al Otaibi, CHRO | fahad.alotaibi@example.com |
| Beirut Retail Group | Maya Khoury, People Lead | maya.khoury@example.com |
`,
)

// --- setup
write(
  '02-setup-checklist.md',
  `# Setup checklist (do this the day before)

## Environment

- [ ] The app is running on the VPS (or locally with \`npm start\`) and opens over HTTPS.
- [ ] Settings > AI assistant shows the Claude key as saved (the key itself is never shown). Settings > "AI usage and budget" has a budget that covers the demo (about 40 AI calls).
- [ ] Settings > Agents mode is **Approve**. Nothing in the demo is sent to anyone; Approve lets you show the gate.
- [ ] The browser is Chrome or Edge with hardware acceleration on, window at 1920 x 1080 (or full screen with F11), zoom 100%.
- [ ] Do a Ctrl+F5 once after any update.

## Data

- [ ] Settings > Data > **Restore demo** to start from the shipped demo cards, then delete or ignore cards you do not need.
- [ ] Remove any real client data: use a clean copy of the install for demos to clients.
- [ ] Pick the demo day and write the dates: D+4, D+6, D+9, D+10, D+12, D+21 as real YYYY-MM-DD dates in the [prompt sheet](99-prompt-sheet.md).
- [ ] Keep the six sample cards in [01-sample-data.md](01-sample-data.md) at hand.

## Dry run

- [ ] Run the whole [run of show](00-demo-plan.md) once, at full speed, the day before.
- [ ] Note the time each AI answer takes on this connection; if the AI is slow, keep an answer back and narrate while it works.
- [ ] Have these tabs ready: the office, a second tab with the Process map, and the deck.

## Backup plan

- If the AI is unreachable: the CEO still understands plain-word orders ("move Al Futtaim to Training won", "Nour, follow up Al Futtaim"), and reps use their built-in text. Say so and continue.
- If 3D is slow on the machine: close other tabs, lower the browser zoom to 80% or use the Pipeline tab for the working parts.
- The deck has a screenshot for every module in case the live app cannot be shown.
`,
)

// --- plan
write(
  '00-demo-plan.md',
  `# Demo plan: the Meridian 3D AI office for Standards

**Audience:** the client's leadership team. **Length:** 45 minutes plus questions. **Format:** live demo in the app, with the deck ([Meridian-3D-AI-Office-Demo.pptx](Meridian-3D-AI-Office-Demo.pptx)) as the guide and the backup.

**One-sentence message:** the whole company is run by an AI team you can see, talk to and control, and nothing goes out without your approval.

## Run of show

| Minutes | Part | What happens | Module file |
| - | - | - | - |
${RUN_OF_SHOW.map((r) => `| ${r.min} | ${r.title} | ${r.what} | [${r.module}](modules/${String(MODULES.findIndex((m) => m.id === r.module) + 1).padStart(2, '0')}-${r.module}.md) |`).join('\n')}

## Order of the deck

The deck follows the same order: the problem, the office, the CEO, pipelines and cards, documents, approvals, the wall, coaching, team and settings, the eleven Standards pipelines, security and rollout, next steps. Each module slide has a screenshot and a "Try it" prompt.

## Files

- [Setup checklist](02-setup-checklist.md)
- [Sample data](01-sample-data.md)
- [Prompt sheet](99-prompt-sheet.md): every prompt in order, ready to copy
- Pipelines: ${pipelineIndex.map(({ p, d }) => `[${p.name}](pipelines/${d.file}.md)`).join(', ')}
- Modules: ${moduleIndex.map(({ n, m }) => `[${m.title}](modules/${n}-${m.id}.md)`).join(', ')}

## Rules of the room

1. Say "the AI proposes, you approve" before the first order and show an approval before the first document.
2. Never read out a key or a token. Settings shows only that a key is saved.
3. Nothing is sent to a client and nothing is posted to social media; say so when the content pipeline is shown.
4. If an answer is slow, narrate what the agent is doing (the speech bubble tells you) rather than waiting in silence.
5. Finish with the client's own process: ask which of their processes they would put in the pipeline editor first.
`,
)

// --- index
write(
  'README.md',
  `# Demo package

Everything to demo the 3D office to a client.

- **[Meridian-3D-AI-Office-Demo.pptx](Meridian-3D-AI-Office-Demo.pptx)**: the deck, every feature in order, with screenshots.
- **[00-demo-plan.md](00-demo-plan.md)**: the 45-minute run of show.
- **[01-sample-data.md](01-sample-data.md)**: the invented clients, contacts and fees.
- **[02-setup-checklist.md](02-setup-checklist.md)**: what to do the day before.
- **[99-prompt-sheet.md](99-prompt-sheet.md)**: every prompt in order.
- **pipelines/**: one file per pipeline (${pipelineIndex.length}), each with sample data, prompts and the steps in order.
- **modules/**: one file per module (${moduleIndex.length}), each with the pitch, what to click and the prompts.

The files in pipelines/ and modules/, the plan and the prompt sheet are generated by \`node scripts/make-demo-docs.mjs\` from \`scripts/demo-content.mjs\` and the Standards pack, so step names stay in step with the app. Rebuild the deck with \`node scripts/make-demo-deck.mjs\`.
`,
)
console.log('wrote', fs.readdirSync(out).length, 'entries in docs/demo')
