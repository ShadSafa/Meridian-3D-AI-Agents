// Builds docs/demo/Meridian-3D-AI-Office-Demo.pptx: every feature of the project in the order of the demo,
// with a screenshot per module, one slide per Standards pipeline and speaker notes.
// Screenshots: docs/demo/img/*.jpg. Content: scripts/demo-content.mjs and src/packs/standards.json.
// Run: node scripts/make-demo-deck.mjs
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Pptx from 'pptxgenjs'
import { MODULES, PIPELINE_DEMO, RUN_OF_SHOW, SAMPLE_CARDS } from './demo-content.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const pack = JSON.parse(fs.readFileSync(path.join(root, 'src/packs/standards.json'), 'utf8'))
const theme = JSON.parse(fs.readFileSync(path.join(root, 'examples/standards/client.config.json'), 'utf8')).docTheme
const logo = 'data:image/png;base64,' + fs.readFileSync(path.join(root, 'scripts/assets/standards-logo-light.png')).toString('base64')
const img = (n) => path.join(root, 'docs/demo/img', `${n}.jpg`)

const NAVY = theme.primary.slice(1)
const GOLD = theme.accent.slice(1)
const PAPER = theme.paper.slice(1)
const GREY = theme.muted.slice(1)
const EDGE = 'D7DBE6'
const H = { fontFace: theme.headingFont ?? 'Montserrat' }
const B = { fontFace: 'Open Sans' }

const pptx = new Pptx()
pptx.layout = 'LAYOUT_WIDE' // 13.33 x 7.5
pptx.title = 'Meridian 3D AI Office: client demo'
pptx.author = 'Meridian Intelligence'

let n = 0
function base(title, kicker) {
  const s = pptx.addSlide()
  n++
  s.background = { color: 'FFFFFF' }
  s.addShape('rect', { x: 0, y: 0, w: 13.33, h: 0.95, fill: { color: NAVY } })
  s.addShape('rect', { x: 0, y: 0.95, w: 13.33, h: 0.05, fill: { color: GOLD } })
  s.addText(title, { x: 0.5, y: 0.12, w: 10.6, h: 0.72, fontSize: 24, bold: true, color: 'FFFFFF', valign: 'middle', ...H })
  s.addText(kicker ?? '', { x: 0.5, y: 6.98, w: 9, h: 0.3, fontSize: 10, color: GREY, ...B })
  s.addText(String(n), { x: 12.3, y: 6.98, w: 0.6, h: 0.3, fontSize: 10, color: GREY, align: 'right', ...B })
  return s
}
const bullets = (s, items, o) =>
  s.addText(
    items.map((t) => ({ text: t, options: { bullet: { indent: 16 }, breakLine: true, paraSpaceAfter: 6 } })),
    { fontSize: 15, color: NAVY, valign: 'top', ...B, ...o },
  )
const pill = (s, text, x, y, w, color = NAVY, fg = 'FFFFFF', h = 0.4) => {
  s.addShape('roundRect', { x, y, w, h, fill: { color }, rectRadius: 0.08 })
  s.addText(text, { x, y, w, h, fontSize: 11, bold: true, color: fg, align: 'center', valign: 'middle', ...B })
}
const card = (s, x, y, w, h, head, body, accent = GOLD) => {
  s.addShape('rect', { x, y, w, h, fill: { color: PAPER }, line: { color: EDGE, width: 1 } })
  s.addShape('rect', { x, y, w: 0.07, h, fill: { color: accent } })
  s.addText(head, { x: x + 0.2, y: y + 0.08, w: w - 0.3, h: 0.4, fontSize: 14, bold: true, color: NAVY, ...H })
  s.addText(body, { x: x + 0.2, y: y + 0.5, w: w - 0.35, h: h - 0.58, fontSize: 12, color: NAVY, valign: 'top', ...B })
}

// ---------------------------------------------------------------- 1 title
{
  const s = pptx.addSlide()
  n++
  s.background = { color: NAVY }
  s.addShape('rect', { x: 0, y: 5.2, w: 13.33, h: 0.08, fill: { color: GOLD } })
  s.addImage({ data: logo, x: 0.7, y: 0.6, w: 3.2, h: 3.2 / (908 / 168) })
  s.addText('Your company, run by an AI team you can see', { x: 0.7, y: 1.9, w: 11.5, h: 1.3, fontSize: 38, bold: true, color: 'FFFFFF', ...H })
  s.addText('A live tour of the Meridian 3D AI office, built for Standards', { x: 0.7, y: 3.3, w: 11, h: 0.6, fontSize: 20, color: GOLD, ...B })
  s.addText('Meridian Intelligence AI Agency  ·  Client demo', { x: 0.7, y: 5.5, w: 11, h: 0.4, fontSize: 14, color: 'FFFFFF', ...B })
  s.addNotes('Welcome. One sentence: the whole company is run by an AI team you can see, talk to and control, and nothing goes out without your approval.')
}

// ---------------------------------------------------------------- 2 agenda
{
  const s = base('What you will see in the next 45 minutes', 'Demo agenda')
  const rows = RUN_OF_SHOW.map((r) => [{ text: r.min + ' min', options: { bold: true, color: NAVY } }, { text: r.title, options: { bold: true, color: NAVY } }, { text: r.what, options: { color: GREY } }])
  s.addTable(rows, { x: 0.5, y: 1.3, w: 12.3, colW: [1.3, 3.8, 7.2], fontSize: 12, fontFace: 'Open Sans', border: { type: 'solid', color: EDGE, pt: 0.75 }, rowH: 0.48, valign: 'middle' })
  s.addNotes('Run of show. The same order is in docs/demo/00-demo-plan.md.')
}

// ---------------------------------------------------------------- 3 idea
{
  const s = base('The idea: a company you can walk into', 'Why a 3D office')
  card(s, 0.5, 1.4, 3.9, 2.3, 'The problem', 'Work is spread across inboxes, spreadsheets and heads. Nobody can see who is busy, what is stuck or what is waiting for a decision.', 'C0392B')
  card(s, 4.7, 1.4, 3.9, 2.3, 'The idea', 'Every team member is an AI agent at a desk in a 3D office. They do real work with an LLM, and you watch it happen.', GOLD)
  card(s, 8.9, 1.4, 3.9, 2.3, 'The guarantee', 'The AI proposes, you approve. Nothing is sent to a client and nothing is posted without a human yes.', '2E8B57')
  bullets(
    s,
    [
      'A head agent (the CEO) takes orders in plain words and hands each task to the person whose skills fit.',
      'Seventeen reps, a coach robot, a filing cabinet, a wall calendar and a live revenue chart.',
      'Built from Standards\' own process maps, catalogue and brand, so it speaks their language.',
      'One configuration file turns the same office into another business.',
    ],
    { x: 0.7, y: 4.0, w: 12, h: 2.7 },
  )
  s.addNotes('Set the frame before showing the product.')
}

// ---------------------------------------------------------------- 4 how it works
{
  const s = base('How it works, end to end', 'Architecture in one picture')
  const steps = [['You', 'Type an order or click'], ['CEO agent', 'Plans, picks the right rep'], ['Reps', 'Do the step\'s job with the LLM'], ['Approval gate', 'You approve or send back'], ['Card + documents', 'Stage moves, files are saved']]
  steps.forEach(([a, b], i) => {
    const x = 0.5 + i * 2.5
    s.addShape('roundRect', { x, y: 1.7, w: 2.2, h: 1.5, fill: { color: i === 3 ? GOLD : NAVY }, rectRadius: 0.1 })
    s.addText(a, { x, y: 1.8, w: 2.2, h: 0.5, fontSize: 15, bold: true, color: i === 3 ? NAVY : 'FFFFFF', align: 'center', ...H })
    s.addText(b, { x: x + 0.1, y: 2.3, w: 2.0, h: 0.8, fontSize: 11, color: i === 3 ? NAVY : 'FFFFFF', align: 'center', valign: 'top', ...B })
    if (i < 4) s.addText('›', { x: x + 2.2, y: 2.05, w: 0.3, h: 0.6, fontSize: 28, bold: true, color: GOLD, align: 'center', ...B })
  })
  card(s, 0.5, 3.7, 3.9, 2.9, 'Behind the scenes', 'A small Node server serves the app and holds the AI key. Data is stored on the server and shared live between users, with optional login. One Docker image per client.')
  card(s, 4.7, 3.7, 3.9, 2.9, 'Bring your own AI', 'Claude by default. OpenAI, OpenRouter, Ollama or any compatible endpoint with the client\'s own key. Keys live on the server only; usage and budget are counted.')
  card(s, 8.9, 3.7, 3.9, 2.9, 'One pack per business', 'A JSON "office pack" holds the roster, pipelines, prompts, documents and wording. Standards is one pack; real estate, recruiting and support are others.')
  s.addNotes('Keep this short. The audience cares about the result, not the stack. Mention that the key is never shown in the browser.')
}

// ---------------------------------------------------------------- module slides
const moduleSlide = (m) => {
  const s = base(m.title, 'Demo module')
  s.addImage({ path: img(m.shot), x: 0.4, y: 1.25, w: 7.6, h: 4.56, line: { color: EDGE, width: 1 } })
  s.addText(m.pitch, { x: 8.25, y: 1.2, w: 4.6, h: 1.35, fontSize: 14, bold: true, color: NAVY, valign: 'top', ...H })
  bullets(s, m.show.slice(0, 3), { x: 8.25, y: 2.65, w: 4.6, h: 2.2, fontSize: 11.5 })
  s.addShape('rect', { x: 8.25, y: 4.9, w: 4.6, h: 0.9, fill: { color: PAPER }, line: { color: GOLD, width: 1 } })
  s.addText([{ text: 'Why it matters: ', options: { bold: true } }, { text: m.why }], { x: 8.35, y: 4.92, w: 4.4, h: 0.86, fontSize: 10.5, color: NAVY, valign: 'middle', ...B })
  if (m.prompts.length && !m.prompts[0].startsWith('(')) {
    s.addShape('rect', { x: 0.4, y: 5.95, w: 12.45, h: 0.9, fill: { color: NAVY } })
    s.addText([{ text: 'Try it:  ', options: { bold: true, color: GOLD } }, { text: m.prompts.slice(0, 2).join('     ·     '), options: { color: 'FFFFFF' } }], { x: 0.55, y: 5.97, w: 12.2, h: 0.86, fontSize: 11, valign: 'middle', ...B })
  } else if (m.notes[0]) {
    s.addText('Note: ' + m.notes[0], { x: 0.4, y: 6.05, w: 12.4, h: 0.7, fontSize: 11, italic: true, color: GREY, valign: 'top', ...B })
  }
  s.addNotes(`SAY: ${m.pitch}\n\nSHOW:\n${m.show.map((x, i) => `${i + 1}. ${x}`).join('\n')}\n\n${m.prompts.length ? 'PROMPTS:\n' + m.prompts.join('\n') + '\n\n' : ''}WHY: ${m.why}`)
}
const order = ['office', 'ceo', 'pipeline', 'map', 'card', 'workforce', 'cabinet']
order.forEach((id) => moduleSlide(MODULES.find((m) => m.id === id)))

// proposal from brief: text slide
{
  const m = MODULES.find((x) => x.id === 'brief')
  const s = base(m.title, 'Demo module')
  const steps = [
    ['Plan', 'The CEO reads the brief and opens a card'],
    ['Delegate', 'Each task goes to the rep whose skills fit'],
    ['Research', 'Analyst researches the client; sources listed'],
    ['Topics', 'Catalogue first: real outlines for the 127 courses'],
    ['Trainers', 'From the trainer library, marked "please confirm"'],
    ['Fees', 'From the brief, or the job waits for you'],
    ['The deck', 'Written in the order the brief asked for'],
    ['Check', 'The CEO checks it against the brief, then you approve'],
  ]
  steps.forEach(([a, b], i) => {
    const x = 0.5 + (i % 4) * 3.1
    const y = 1.4 + Math.floor(i / 4) * 2.0
    card(s, x, y, 2.9, 1.8, `${i + 1}. ${a}`, b, i === 7 ? '2E8B57' : GOLD)
  })
  s.addShape('rect', { x: 0.5, y: 5.5, w: 12.3, h: 1.2, fill: { color: NAVY } })
  s.addText([{ text: 'Try it: ', options: { bold: true, color: GOLD } }, { text: PIPELINE_DEMO.accounts.brief, options: { color: 'FFFFFF' } }], { x: 0.65, y: 5.52, w: 12, h: 1.16, fontSize: 10.5, valign: 'middle', ...B })
  s.addNotes(`SAY: ${m.pitch}\n\nWHY: ${m.why}\n\n${m.notes.join('\n')}`)
}

;['calendar', 'chart', 'briefing', 'compass', 'team', 'reports', 'contacts', 'settings'].forEach((id) => moduleSlide(MODULES.find((m) => m.id === id)))

// day screen + job team (extra screenshots)
{
  const s = base('Day screen and job cards: when, who and how jobs relate', 'Calendar and cards')
  s.addImage({ path: img('04-day'), x: 0.4, y: 1.25, w: 6.1, h: 3.66, line: { color: EDGE, width: 1 } })
  s.addImage({ path: img('14-card-team'), x: 6.8, y: 1.25, w: 6.1, h: 3.66, line: { color: EDGE, width: 1 } })
  card(s, 0.4, 5.1, 6.1, 1.7, 'Click a day on the wall calendar', 'Every job on that day: kind (training date, expected close, milestone, post), card id, company, pipeline, stage, relations and the avatars of who worked on it.')
  card(s, 6.8, 5.1, 6.1, 1.7, 'Open a card', '"Who worked on this job" lists the owner and every collaborator with what they did. "Related jobs" shows the cards it came from and the cards it opened in other pipelines.')
  s.addNotes('Collaboration across pipelines used to be invisible. Now the card says who did what and what it is tied to.')
}

// ---------------------------------------------------------------- Standards pipelines overview
const PIPES = [{ id: 'accounts', ...pack.pipeline, stages: pack.stages }, ...pack.pipelines]
{
  const s = base('Eleven pipelines run Standards', 'Standards pipelines')
  const pos = {
    leads: [0.5, 1.4], accounts: [3.6, 1.4], 'consultancy-sales': [6.7, 1.4], enrollments: [9.8, 1.4],
    proposals: [3.6, 3.2], consultancy: [6.7, 3.2], events: [9.8, 3.2],
    finance: [3.6, 5.0], content: [9.8, 5.0], trainers: [0.5, 3.2], rnd: [0.5, 5.0],
  }
  for (const p of PIPES) {
    const [x, y] = pos[p.id]
    s.addShape('roundRect', { x, y, w: 2.8, h: 1.35, fill: { color: PAPER }, line: { color: GOLD, width: 1.25 }, rectRadius: 0.08 })
    s.addText(p.name, { x: x + 0.1, y: y + 0.05, w: 2.6, h: 0.45, fontSize: 12.5, bold: true, color: NAVY, ...H })
    s.addText(`${p.stages.filter((st) => st.kind === 'open').length} steps · ${(p.team ?? []).slice(0, 3).join(', ')}`, { x: x + 0.1, y: y + 0.5, w: 2.6, h: 0.8, fontSize: 10, color: GREY, valign: 'top', ...B })
  }
  s.addText('Handoffs: Leads → Sales / Enrollments · Sales → Proposals / Consultancy → back to Sales · Signed → Finance · Public cohort → Content · Routed to public → Enrollments · Not ready → Leads', { x: 0.5, y: 6.5, w: 12.3, h: 0.45, fontSize: 11, italic: true, color: NAVY, ...B })
  s.addNotes('One card can start in one pipeline and open linked cards in others. The arrows are the "opens" rules in the pack. See docs/PIPELINE-MAP.md.')
}

// one slide per pipeline
for (const p of PIPES) {
  const d = PIPELINE_DEMO[p.id]
  const s = base(`${p.name}: sample data, prompts, steps`, 'Standards pipelines')
  s.addText(d.goal, { x: 0.5, y: 1.15, w: 12.3, h: 0.55, fontSize: 13, italic: true, color: NAVY, ...B })
  const open = p.stages.filter((st) => st.kind === 'open' || st.kind === 'won')
  const w = 12.3 / open.length
  open.forEach((st, i) => {
    const x = 0.5 + i * w
    s.addShape('chevron', { x, y: 1.8, w: w + 0.12, h: 0.95, fill: { color: st.kind === 'won' ? '2E8B57' : i % 2 ? NAVY : '2A2A57' } })
    s.addText((st.label ?? st.id).replace(/ \(.*\)/, ''), { x: x + 0.18, y: 1.8, w: w - 0.25, h: 0.95, fontSize: open.length > 7 ? 8 : 9.5, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle', ...B })
  })
  const rows = d.cards.slice(0, 6).map((c) => [{ text: c.field, options: { bold: true, color: NAVY } }, { text: c.value, options: { color: NAVY } }])
  s.addText('Sample data', { x: 0.5, y: 2.95, w: 4, h: 0.3, fontSize: 12, bold: true, color: GOLD, ...H })
  s.addTable(rows, { x: 0.5, y: 3.3, w: 5.6, colW: [1.7, 3.9], fontSize: 10, fontFace: 'Open Sans', border: { type: 'solid', color: EDGE, pt: 0.75 }, rowH: 0.3, valign: 'middle' })
  s.addText('Prompts to type to the CEO', { x: 6.4, y: 2.95, w: 6, h: 0.3, fontSize: 12, bold: true, color: GOLD, ...H })
  s.addShape('rect', { x: 6.4, y: 3.3, w: 6.4, h: 1.75, fill: { color: NAVY } })
  s.addText(
    d.prompts.slice(0, 3).map((t) => ({ text: t, options: { breakLine: true, paraSpaceAfter: 4 } })),
    { x: 6.5, y: 3.32, w: 6.2, h: 1.7, fontSize: 10, color: 'FFFFFF', valign: 'top', ...B },
  )
  s.addText('What the audience sees', { x: 0.5, y: 5.2, w: 4, h: 0.3, fontSize: 12, bold: true, color: GOLD, ...H })
  s.addText(d.outcome, { x: 0.5, y: 5.5, w: 12.3, h: 0.8, fontSize: 12, color: NAVY, valign: 'top', ...B })
  s.addText(`Lead: ${p.lead}  ·  Team: ${(p.team ?? []).join(', ')}`, { x: 0.5, y: 6.45, w: 12.3, h: 0.4, fontSize: 10.5, color: GREY, ...B })
  s.addNotes(`GOAL: ${d.goal}\n\nSTEPS:\n${d.steps.map(([t, x], i) => `${i + 1}. ${t}: ${x}`).join('\n')}\n\nPROMPTS:\n${d.prompts.join('\n')}\n\nFull file: docs/demo/pipelines/${d.file}.md`)
}

// ---------------------------------------------------------------- sample data
{
  const s = base('The sample data behind the demo', 'Invented for the demo')
  const rows = [['Company', 'Programme', 'Fee (USD)', 'Country', 'Owner', 'Used for'].map((t) => ({ text: t, options: { bold: true, color: 'FFFFFF', fill: { color: NAVY } } }))]
  for (const c of SAMPLE_CARDS) rows.push([c.company, c.title, c.value.toLocaleString('en-US'), c.country, c.owner, c.note].map((t) => ({ text: String(t), options: { color: NAVY } })))
  s.addTable(rows, { x: 0.5, y: 1.3, w: 12.3, colW: [1.8, 2.9, 1.1, 1, 1, 4.5], fontSize: 10.5, fontFace: 'Open Sans', border: { type: 'solid', color: EDGE, pt: 0.75 }, valign: 'middle', rowH: 0.62 })
  s.addText('Country routing: KSA → Nour · UAE, Bahrain, Oman → Meshal · Lebanon, Iraq, Jordan, Egypt → Karim. Names such as Riyadh or Dubai are understood as countries.', { x: 0.5, y: 6.2, w: 12.3, h: 0.6, fontSize: 12, color: NAVY, ...B })
  s.addNotes('All names are invented. See docs/demo/01-sample-data.md.')
}

// ---------------------------------------------------------------- control and security
{
  const s = base('Control, security and cost', 'Trust')
  card(s, 0.5, 1.4, 3.9, 2.4, 'Approval gate', 'Auto, Approve or Off per agent. With real data keep Approve: nothing changes stage or leaves the building without a person.', '2E8B57')
  card(s, 4.7, 1.4, 3.9, 2.4, 'Keys and data', 'AI keys live on the server and are never shown after saving. Data is stored on the client\'s server (Docker volume), backed up with one folder.')
  card(s, 8.9, 1.4, 3.9, 2.4, 'Cost under control', 'Every AI call is counted. Set a budget in Settings; the usage card shows calls, tokens and an estimate. Web search is counted separately.')
  card(s, 0.5, 4.1, 3.9, 2.4, 'Quality check', 'Compass checks every document for placeholders, broken values and empty sections before it reaches you, and against company rules when the AI is on.', 'C0392B')
  card(s, 4.7, 4.1, 3.9, 2.4, 'Users and access', 'Optional login with admin and member roles, so a team shares one live office. A single-user install needs none.')
  card(s, 8.9, 4.1, 3.9, 2.4, 'What is not connected', 'No email is sent, no social post is published and no online payment is taken. Drafts are ready to copy or open in the client\'s mail.', GREY)
  s.addNotes('Be honest about what is not connected yet. Sending email and posting need the client to choose a provider; the approval gate stays in force.')
}

// ---------------------------------------------------------------- rollout
{
  const s = base('Making it Standards\' own, and rolling out', 'Customising')
  const steps = [['Pick a pack', 'HR consultancy and training'], ['Brand', 'Logo, colours, fonts, wall tagline'], ['Team', 'Roster, skills, characters'], ['Process', 'Pipelines, documents, templates'], ['Connect', 'CRM, mail, HubSpot (adapters)'], ['Go live', 'One Docker image on the VPS']]
  steps.forEach(([a, b], i) => {
    const x = 0.5 + i * 2.08
    s.addShape('roundRect', { x, y: 1.5, w: 1.9, h: 1.5, fill: { color: i % 2 ? NAVY : '2A2A57' }, rectRadius: 0.1 })
    s.addText(`${i + 1}. ${a}`, { x, y: 1.55, w: 1.9, h: 0.5, fontSize: 12.5, bold: true, color: GOLD, align: 'center', ...H })
    s.addText(b, { x: x + 0.1, y: 2.05, w: 1.7, h: 0.9, fontSize: 10.5, color: 'FFFFFF', align: 'center', valign: 'top', ...B })
  })
  bullets(
    s,
    [
      'Everything the client sees is editable without code: pipelines in the editor, documents as their own PPTX / DOCX / XLSX templates, skills, characters, colours.',
      'Config changes (name, accent, currency, pack) apply on page reload; no rebuild.',
      'A new client is one command: the script creates the folder, config, port and data volume.',
      'Updates: pull and rebuild the one container; the client\'s data stays in its volume.',
    ],
    { x: 0.7, y: 3.4, w: 12, h: 3.2 },
  )
  s.addNotes('This is the commercial point for Meridian: one template, one pack per client.')
}

// ---------------------------------------------------------------- roadmap
{
  const s = base('What comes next', 'Roadmap')
  card(s, 0.5, 1.4, 6.0, 2.4, 'Ready today', 'The 3D office, CEO orders, 11 pipelines, approvals, documents, calendar, chart, coaching, reports, partner commissions, attendees and payments, pipeline editor, templates.', '2E8B57')
  card(s, 6.8, 1.4, 6.0, 2.4, 'Next, with the client\'s choice of provider', 'Sending emails and invitations, publishing approved posts to social accounts, online payment links, certificates in one click from the Attendees tab.')
  card(s, 0.5, 4.1, 6.0, 2.4, 'Next, process', 'Separate approval steps owned by the CEO or the Director, an intake step for consultancy, more characters and office looks.', GREY)
  card(s, 6.8, 4.1, 6.0, 2.4, 'Your decisions today', 'Which pipeline to put live first? Which mail system? Who approves what? Which three reports matter most?')
  s.addNotes('Close with the questions: it turns the demo into a pilot plan.')
}

// ---------------------------------------------------------------- close
{
  const s = pptx.addSlide()
  n++
  s.background = { color: NAVY }
  s.addShape('rect', { x: 0, y: 5.2, w: 13.33, h: 0.08, fill: { color: GOLD } })
  s.addImage({ data: logo, x: 0.7, y: 0.6, w: 3.2, h: 3.2 / (908 / 168) })
  s.addText('Pick one process. We put it live first.', { x: 0.7, y: 2.0, w: 11.5, h: 1.2, fontSize: 36, bold: true, color: 'FFFFFF', ...H })
  s.addText('Questions, and the next step: a two-week pilot on your own data', { x: 0.7, y: 3.4, w: 11, h: 0.6, fontSize: 20, color: GOLD, ...B })
  s.addText('Meridian Intelligence AI Agency', { x: 0.7, y: 5.5, w: 11, h: 0.4, fontSize: 14, color: 'FFFFFF', ...B })
}

const file = path.join(root, 'docs/demo/Meridian-3D-AI-Office-Demo.pptx')
await pptx.writeFile({ fileName: file })
console.log('wrote', file, n, 'slides')
