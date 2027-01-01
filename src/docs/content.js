import { llm, online, persona } from '../ai/nova'
import { agentStyle } from '../ai/skills'
import { PIPELINES, companyOf, emailOf, isWonStage, pipelineOfStage, stageOf } from '../data/crm'
import { meddpiccLines } from '../meddpicc'
import { ratesLines } from '../rates'
import { fill } from '../pack'
import { attendeeStats, attendeesCsv, dueOf, paidOf, payState, RSVP_LABEL } from '../lib/attendees'
import { fmtMetric } from '../lib/stats'
import { PACK } from '../pack'
import { briefSpec } from '../projects'
import { courseFor, courseSection } from '../library'
import { toMarkdown } from './markdown'
import { isSignatureSpec, signatureSpec, taglineInRemarks } from '../lib/signature'
import { docTheme } from './theme'
import { periodOf, periodText, proposeDates } from './calendarDates'
import { getState, toast } from '../store'

// A document is a plain spec, independent of the file format:
//   { client?, kind?, title, subtitle, meta: [[label, value]], sections: [{ heading, paragraphs?, bullets?, table?: { head, rows, money? } }] }
// The renderers (render.js) turn the same spec into PDF, PPTX, DOCX or XLSX.

export const FORMATS = { md: 'Markdown', pdf: 'PDF', pptx: 'PowerPoint', xlsx: 'Excel', docx: 'Word' }
export const EXT = { md: 'md', pdf: 'pdf', pptx: 'pptx', xlsx: 'xlsx', docx: 'docx' }
export const MIME = {
  md: 'text/markdown',
  pdf: 'application/pdf',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
}

// What can be made, and in which formats (first is the default).
export const KINDS = {
  proposal: { label: 'Proposal', formats: ['pptx', 'docx', 'pdf'], pipelines: ['accounts', 'proposals', 'consultancy', 'consultancy-sales'] },
  invitation: { label: 'Invitation', formats: ['pdf', 'docx'], pipelines: ['events'] },
  attendees: { label: 'Attendee list', formats: ['xlsx', 'pdf'], pipelines: ['events', 'enrollments'] },
  statement: { label: 'Fee statement', formats: ['pdf', 'xlsx'], pipelines: ['accounts', 'consultancy-sales', 'events', 'finance', 'enrollments'] },
  summary: { label: 'Status report', formats: ['docx', 'pdf'] },
  // Made by the head agent's team from a brief (see src/ai/projects.js); not offered in the new-document menu.
  // A job the head agent gave to one rep outside any card (src/ai/neon.js startDelegation).
  deliverable: { label: 'Delegated job', formats: ['docx', 'pdf', 'pptx', 'xlsx'], hidden: true },
  briefProposal: { label: 'Proposal from brief', formats: ['pptx', 'docx', 'pdf'], hidden: true },
}

// Document templates from the pack (pack.docTemplates): { id: { label, title, formats, pipelines?, sections: [{ heading, hint?, fallback?, bullets?, table? }] } }.
// A template becomes a document kind, so a pipeline can ask for its own documents (a lead brief, a RAID log, a content pack...).
export const TEMPLATES = PACK.docTemplates ?? {}
for (const [id, t] of Object.entries(TEMPLATES)) KINDS[id] = { label: t.label, formats: t.formats ?? ['docx', 'pdf'], pipelines: t.pipelines, template: true }

// Whether a document kind is offered on a card (kinds that name pipelines only show there).
// A pipeline made in the app can use every document type; the shipped ones keep the lists above.
export const kindFitsPipeline = (kind, pid) => !KINDS[kind]?.pipelines || KINDS[kind].pipelines.includes(pid) || Boolean(PIPELINES.find((p) => p.id === pid)?.created)
export const kindFits = (kind, deal) => PIPELINES.length === 1 || kindFitsPipeline(kind, pipelineOfStage(deal.stage).id)

const day = (d) => (d ? new Date(`${d}T12:00`).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'To be confirmed')
const stamp = () => new Date().toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' })

function facts(deal, owner) {
  const co = companyOf(deal.company)
  return {
    company: deal.company,
    contact: deal.contact || co.contact || '',
    email: deal.email || emailOf(deal.company),
    phone: deal.phone || co.phone || '',
    owner: owner?.name ?? 'Our team',
    ownerRole: owner?.role ?? '',
  }
}

// One short paragraph, written by the AI when it is online.
// `job` says what the document is, so the owner's matching skills are included.
async function write(prompt, fallback, owner, job = '', deal = null, activity = 'Writing a paragraph for a document') {
  if (!online()) return fallback
  try {
    const text = await llm(prompt, { temperature: owner?.temperature ?? 0.6, num_predict: 140 }, owner ? `${persona()}\nYou are ${owner.name}, ${owner.role}. ${agentStyle(owner, `document ${job}`)}` : undefined, { context: false, priority: 2, model: owner?.model || undefined, meta: { agent: 'rep', who: owner?.name, job: 'document', task: deal ? `${deal.company}: ${deal.title}` : '', activity } })
    const clean = String(text ?? '').replace(/\*+/g, '').trim()
    return clean.length > 40 ? clean : fallback
  } catch {
    return fallback
  }
}

function builders(deal, owner) {
  const f = facts(deal, owner)
  const s = attendeeStats(deal)
  const brand = getState().settings.brand
  const item = PACK.terms.item
  const sign = [`${f.owner}${f.ownerRole ? `, ${f.ownerRole}` : ''}`, brand]
  const details = [
    ['Client', f.company],
    ['Programme', deal.title],
    ['Date', day(deal.eventDate)],
    ['Venue', deal.venue || 'To be confirmed'],
    ['Seats', s.seats ? String(s.seats) : 'To be agreed'],
  ]
  return {
    async briefProposal() {
      if (!deal.project) throw new Error('This card has no brief to build a proposal from.')
      return briefSpec(deal, { brand, owner: f.owner, ownerRole: f.ownerRole, date: stamp() })
    },
    async proposal() {
      const course = await courseFor(deal)
      const intro = await write(
        `Write ONE warm, direct paragraph (max 70 words, no markdown) introducing a proposal from ${brand} to ${f.company} for "${deal.title}". Plain language, no jargon.`,
        `Thank you for the opportunity to support ${f.company}. This proposal sets out how ${brand} would deliver "${deal.title}": a practical, tailored programme built around your people, your goals and your local context.`,
        owner,
        `proposal pptx ${deal.stage} ${deal.title}`,
        deal,
        'Writing the introduction of the proposal document',
      )
      return {
        client: f.company,
        kind: 'Proposal',
        title: deal.title,
        subtitle: `Proposal for ${f.company}`,
        meta: [['Prepared for', f.contact ? `${f.contact}, ${f.company}` : f.company], ['Prepared by', sign.join(', ')], ['Date', stamp()], ['Reference', deal.id]],
        sections: [
          { heading: 'Introduction', paragraphs: [intro] },
          // The real course content from the company catalogue when the programme is in it.
          course ? courseSection(course) : { heading: 'Objectives', bullets: ['Build the skills your team needs to apply immediately at work', 'Use real examples and exercises from your own context', 'Leave participants with tools, templates and a clear action plan', 'Measure results with feedback and follow-up'] },
          { heading: 'Programme and format', table: { head: ['Item', 'Detail'], rows: [...details, ...(course?.days ? [['Duration', `${course.days} day${course.days === 1 ? '' : 's'}${course.hours ? ` · ${course.hours} hours` : ''}`]] : [])] } },
          // Trainer bios and the timeline come from the card (Details tab); they are left out when empty.
          ...[trainerSection(deal), timelineSection(deal)].filter(Boolean),
          { heading: 'Investment', table: { head: ['Item', 'Amount'], rows: [[deal.title, deal.value], ...(deal.seatFee ? [['Fee per attendee', Number(deal.seatFee)]] : [])], money: [1] }, paragraphs: ['Fees are quoted before tax. Payment terms: as agreed on acceptance.'] },
          { heading: 'Next steps', bullets: ['Confirm the proposal and preferred dates', `Share the attendee list and any objectives you want emphasised`, `${brand} confirms the trainer, venue and materials`, 'Invitations go out and replies are tracked'] },
        ],
      }
    },

    async invitation() {
      return {
        client: f.company,
        title: `You're invited: ${deal.title}`,
        subtitle: brand,
        meta: [['Reference', deal.id], ['Date issued', stamp()]],
        sections: [
          { heading: 'Event details', table: { head: ['Item', 'Detail'], rows: [...details.filter((r) => r[0] !== 'Client'), ['Reply by', day(deal.rsvpBy)], ['Fee per attendee', deal.seatFee ? fmtMetric(Number(deal.seatFee)) : 'On request']] } },
          { heading: 'What to expect', bullets: ['A practical, interactive programme', 'Materials and a certificate of attendance', 'Time to ask questions and share your own cases'] },
          { heading: 'How to reply', paragraphs: [`Please reply to confirm your seat${deal.rsvpBy ? ` by ${day(deal.rsvpBy)}` : ''}. Seats are limited and confirmed in the order replies arrive.`, `Contact: ${f.owner}${f.email ? `, ${f.email}` : ''}`] },
        ],
      }
    },

    async attendees() {
      const rows = (deal.attendees ?? []).map((a) => [a.name, a.email || '', a.phone || '', RSVP_LABEL[a.rsvp], dueOf(a), paidOf(a), Math.max(0, dueOf(a) - paidOf(a)), payState(a)])
      return {
        client: f.company,
        title: `Attendees: ${deal.title}`,
        subtitle: f.company,
        meta: [['Reference', deal.id], ['Date', day(deal.eventDate)], ['Venue', deal.venue || 'To be confirmed'], ['Updated', stamp()]],
        sections: [
          { heading: 'Summary', table: { head: ['Measure', 'Value'], rows: [['Invited', s.total], ['Confirmed', s.yes + (s.seats ? ` of ${s.seats} seats` : '')], ['Maybe', s.maybe], ['Declined', s.no], ['No reply', s.pending]] } },
          { heading: 'Attendees', table: { head: ['Name', 'Email', 'Phone', 'RSVP', 'Fee', 'Paid', 'Balance', 'Payment'], rows: rows.length ? rows : [['No attendees recorded yet', '', '', '', 0, 0, 0, '']], money: [4, 5, 6] } },
        ],
        csv: attendeesCsv(deal),
      }
    },

    async statement() {
      const rows = (deal.attendees ?? []).filter((a) => dueOf(a) > 0 || paidOf(a) > 0).map((a) => [a.name, dueOf(a), paidOf(a), Math.max(0, dueOf(a) - paidOf(a)), payState(a)])
      // A card billed as one amount (a corporate or consultancy invoice) has no attendee fees: the card's value is the fee.
      const flat = !rows.length && Number(deal.value) > 0
      const paid = flat && isWonStage(deal.stage) ? Number(deal.value) : 0
      const sum = flat ? { expected: Number(deal.value), collected: paid, outstanding: Number(deal.value) - paid } : s
      return {
        client: f.company,
        title: `Fee statement: ${deal.title}`,
        subtitle: f.company,
        meta: [['Reference', deal.id], ['Statement date', stamp()], ['Issued by', brand]],
        sections: [
          { heading: 'Summary', table: { head: ['Measure', 'Amount'], rows: [['Fees due', sum.expected], ['Received', sum.collected], ['Outstanding', sum.outstanding]], money: [1] } },
          flat
            ? { heading: 'Invoice', table: { head: ['Description', 'Amount'], rows: [[deal.title, Number(deal.value)]], money: [1] } }
            : { heading: 'By attendee', table: { head: ['Attendee', 'Fee', 'Paid', 'Balance', 'Status'], rows: rows.length ? rows : [['No fees recorded yet', 0, 0, 0, '']], money: [1, 2, 3] } },
          ...(!flat && !rows.length ? [{ heading: 'To confirm', paragraphs: ['There is no amount on this card and no attendee fees yet, so this statement shows zero. Add the fee before it is sent.'] }] : []),
          { heading: 'Payment', paragraphs: ['Please pay the outstanding balance by bank transfer or card, quoting the reference above. Contact us if your finance team needs a purchase order or tax details.'] },
        ],
      }
    },

    async summary() {
      const history = (deal.history ?? []).slice(-8).reverse().map((h) => [new Date(h.at).toLocaleDateString(), h.kind === 'stage' ? `Moved to ${h.to}` : h.text || h.title || 'Update', h.by ?? ''])
      return {
        client: f.company,
        title: `${deal.company}: status report`,
        subtitle: deal.title,
        meta: [['Reference', deal.id], ['Stage', stageOf(deal.stage)?.label ?? deal.stage], ['Date', stamp()]],
        sections: [
          { heading: 'Overview', table: { head: ['Item', 'Detail'], rows: [['Client', f.company], [`${PACK.terms.item[0].toUpperCase()}${PACK.terms.item.slice(1)}`, deal.title], ['Value', fmtMetric(deal.value)], ['Owner', f.owner], ['Stage', stageOf(deal.stage)?.label ?? deal.stage]] } },
          ...(s.total ? [{ heading: 'Attendees and fees', paragraphs: [`${s.total} invited, ${s.yes} confirmed, ${s.pending} yet to reply. ${fmtMetric(s.collected)} collected of ${fmtMetric(s.expected)}; ${fmtMetric(s.outstanding)} outstanding.`] }] : []),
          ...(history.length ? [{ heading: 'Recent activity', table: { head: ['Date', 'What happened', 'By'], rows: history } }] : []),
          ...((deal.notes ?? []).length ? [{ heading: `Notes on this ${item}`, bullets: deal.notes.slice(0, 6).map((n) => n.text) }] : []),
        ],
      }
    },
  }
}

// A template document: the AI writes one short text per section from the card's facts (one call), and a plain
// fallback is used when it is offline or its answer is unusable. Nothing is invented: unknowns read "To be confirmed".
// The rows of a template table. An attendance sheet gets the attendees' names (and the company) in its first rows.
function tableRows(s, t, v, people, f) {
  const rows = (s.table.rows ?? []).map((r) => r.map((c) => fill(c, v)))
  if (t.fillNames === undefined || !people.length || s.table.head.length <= t.fillNames) return rows
  const blank = () => s.table.head.map(() => '')
  while (rows.length < people.length) rows.push(blank())
  return rows.map((r, i) => (people[i] ? r.map((c, j) => (j === 0 ? String(i + 1) : j === t.fillNames ? people[i] : j === t.fillNames + 1 ? f.company : c)) : r))
}

// The text of the documents already on the card (and the card it came from): what the table is written from.
function cardDocs(deal, chars = 1800) {
  const all = getState().deals
  const parent = deal.linkedFrom ? all.find((d) => d.id === deal.linkedFrom) : null
  return [deal, parent]
    .filter(Boolean)
    .flatMap((d) => (d.files ?? []).filter((x) => x.spec && !/calendar/i.test(x.kind)).map((x) => ({ ...x, card: d.id })))
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 3)
    .map((x) => `--- ${x.title} ---\n${toMarkdown(x.spec).replace(/\n{2,}/g, '\n').trim().slice(0, chars)}`)
    .join('\n')
}

// With no AI answer: one provisional row per channel and week, so the table is a plan to fill in rather than empty.
function skeletonRows(sec, deal, owner) {
  const text = [deal.title, deal.note, cardDocs(deal, 600)].join(' ')
  const channels = ['LinkedIn', 'Instagram', 'Facebook', 'TikTok', 'YouTube', 'X'].filter((c) => new RegExp(`\\b${c}\\b`, 'i').test(text))
  if (!channels.length) return []
  const format = { LinkedIn: 'Text post', Instagram: 'Carousel', Facebook: 'Text post with image', TikTok: 'Short video', YouTube: 'Video', X: 'Short text post' }
  const weeks = Math.max(1, Math.floor((sec.aiRows.max ?? 12) / channels.length))
  const rows = []
  for (let w = 1; w <= weeks; w++) for (const c of channels) rows.push([`Week ${w} (date to be confirmed)`, c, 'To be agreed from the content pack', format[c], owner?.name ?? '', 'Planned'])
  return rows.map((r) => Array.from({ length: sec.table.head.length }, (_, k) => r[k] ?? ''))
}

async function postingRows(sec, deal, owner, f, stage) {
  const cols = sec.table.head.length
  let failure = online() ? '' : 'The AI is not connected.'
  if (!failure) {
    const facts = [`Company: ${f.company}`, `Subject: ${deal.title}`, owner ? `Owner of the work: ${owner.name}, ${owner.role}` : '', `Stage: ${stage}`, deal.note ? `Latest update: ${deal.note}` : '', ...(deal.notes ?? []).slice(0, 3).map((n) => `Note: ${n.text}`)].filter(Boolean).join('\n')
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const raw = await llm(
          `Write the rows of the "${sec.heading}" table of a content calendar for ${getState().settings.brand}.\nFacts you may use:\n${facts}\n\nDocuments already on the card:\n${cardDocs(deal) || '(none)'}\n\nColumns: ${sec.table.head.join(' | ')}\nRows: ${sec.aiRows.hint}. At most ${sec.aiRows.max ?? 12} rows.\n\nReply with ONLY JSON: {"rows": [[${sec.table.head.map(() => '"text"').join(', ')}], ...]} with exactly ${cols} strings per row${attempt ? ' (raw JSON, no markdown, no double quotes inside the texts)' : ''}. Use only the facts and documents above. Never invent figures, client names or statistics. No emojis.`,
          { temperature: 0.3, num_predict: 140 * (sec.aiRows.max ?? 12) },
          `${persona()}${owner ? `\nYou are ${owner.name}, ${owner.role}. ${agentStyle(owner, 'content calendar')}` : ''}`,
          { context: false, priority: 2, model: owner?.model || undefined, meta: { agent: 'rep', who: owner?.name, job: 'document', task: `${deal.company}: ${deal.title}`, activity: `Planning the posts for the ${sec.heading.toLowerCase()}` } },
        )
        const rows = JSON.parse(String(raw).replace(/```(?:json)?/gi, '').match(/\{[\s\S]*\}/)?.[0] ?? '')?.rows
        const good = (Array.isArray(rows) ? rows : [])
          .filter((r) => Array.isArray(r) && r.some((c) => String(c ?? '').trim()))
          .slice(0, sec.aiRows.max ?? 12)
          .map((r) => Array.from({ length: cols }, (_, k) => String(r[k] ?? '').replace(/\*+/g, '').trim()))
        if (good.length) return good
        failure = 'The AI gave no rows.'
      } catch (err) {
        failure = err?.message ?? 'The AI answer could not be read.'
      }
    }
  }
  const rows = skeletonRows(sec, deal, owner)
  toast({ tone: 'info', title: `${owner?.name ?? 'The rep'} could not write the ${sec.heading.toLowerCase()} with the AI`, body: `${failure} ${rows.length ? 'The table holds one provisional row per channel and week.' : 'The table is left empty.'} Send the document back with a remark to try again.` })
  return rows
}

async function fromTemplate(id, deal, owner) {
  const t = TEMPLATES[id]
  const f = facts(deal, owner)
  const brand = getState().settings.brand
  const stage = stageOf(deal.stage)?.label ?? deal.stage
  const vars = { company: f.company, title: deal.title, titleLower: deal.title.toLowerCase(), value: fmtMetric(deal.value), owner: f.owner, brand, country: deal.country || 'the client country', contact: f.contact || 'the client contact', stage, date: stamp(), reference: deal.id }
  const sections = t.sections ?? []
  // Attendees on the list who have not declined. A document with `perAttendee` is made once for each of them.
  const people = (deal.attendees ?? []).filter((a) => a.name?.trim() && a.rsvp !== 'no').map((a) => a.name.trim())
  vars.participant = people[0] ?? t.perAttendee?.empty ?? ''
  vars.period = periodText(periodOf([deal.title, deal.note, cardDocs(deal, 1500)].join(' '))) || 'to be confirmed'
  let texts = sections.map((s) => fill(s.fallback ?? 'To be confirmed with the client.', vars))
  // Sections marked "fixed" (legal wording, invoice lines) are never rewritten by the AI.
  const open = sections.map((s, i) => ({ s, i })).filter(({ s }) => !s.fixed)
  if (open.length && online()) {
    try {
      const known = [`Company: ${f.company}`, `Subject: ${deal.title}`, deal.value ? `Value: ${fmtMetric(deal.value)}` : '', deal.country ? `Country: ${deal.country}` : '', deal.pillar && PACK.pillars?.[deal.pillar] ? `Service: ${PACK.pillars[deal.pillar]}` : '', f.contact ? `Contact: ${f.contact}` : '', `Stage: ${stage}`, deal.note ? `Latest update: ${deal.note}` : '', ...meddpiccLines(deal).map((l) => `MEDDPICC ${l}`), ...ratesLines(deal).map((l) => `Rates ${l}`), ...(deal.notes ?? []).slice(0, 3).map((n) => `Note: ${n.text}`)].filter(Boolean).join('\n')
      const ask = open.map(({ s }, i) => `${i + 1}. ${s.heading}${s.hint ? ` (${s.hint})` : ''}${s.propose ? ' [PROPOSE]' : ''}`).join('\n')
      const proposing = open.some(({ s }) => s.propose)
      const meta = { agent: 'rep', who: owner?.name, job: 'document', task: `${deal.company}: ${deal.title}`, activity: `Writing the ${t.label.toLowerCase()}` }
      const system = `${persona()}${owner ? `\nYou are ${owner.name}, ${owner.role}. ${agentStyle(owner, `document ${t.title}`)}` : ''}`
      const rules = `Use only the facts above. Where a fact is missing write "To be confirmed".${proposing ? ' EXCEPTION: for a section marked [PROPOSE] (strategy: audience, funnel step, formats and cadence, key messages) do not write "To be confirmed": write a sensible proposal for this client from what the company does and the offer, starting with "Proposed:" so the reader knows it is a suggestion to approve or change. Proposals for these sections may be 2 to 4 short sentences.' : ''} Never invent figures, fees, dates, client names or statistics. No placeholders in brackets, no emojis.`
      let applied = 0
      let failure = ''
      // One answer for all sections (JSON), tried twice; then one plain-text answer per section, which survives quotes and odd formatting.
      for (let attempt = 0; attempt < 2 && !applied; attempt++) {
        try {
          const raw = await llm(
            `Write the sections of a "${t.title}" for ${brand}.\nFacts you may use:\n${known}\n\nSections:\n${ask}\n\nReply with ONLY JSON: {"sections": [${open.map(() => '"text"').join(', ')}]} with exactly ${open.length} strings, in order${attempt ? ' (raw JSON, no markdown, no double quotes inside the texts)' : ''}. Each is 1 to 3 short sentences in plain business English. ${rules}`,
            { temperature: 0.3, num_predict: 200 * open.length },
            system,
            { context: false, priority: 2, model: owner?.model || undefined, meta },
          )
          const got = JSON.parse(String(raw).replace(/```(?:json)?/gi, '').match(/\{[\s\S]*\}/)?.[0] ?? '')?.sections
          if (!Array.isArray(got) || got.length !== open.length) throw new Error('The AI gave the wrong number of sections.')
          got.forEach((x, k) => {
            if (typeof x === 'string' && x.trim().length > 3) {
              texts[open[k].i] = x.replace(/\*+/g, '').trim()
              applied++
            }
          })
        } catch (err) {
          failure = err?.message ?? 'The AI answer could not be read.'
        }
      }
      if (!applied) {
        for (const { s, i } of open) {
          try {
            const one = await llm(
              `Write the "${s.heading}" section of a "${t.title}" for ${brand}.${s.hint ? ` (${s.hint})` : ''}\nFacts you may use:\n${known}\n\nReply with ONLY the text of this section: 1 to 3 short sentences${s.propose ? ' (2 to 4 for a proposal)' : ''}, no heading, no quotes. ${rules}`,
              { temperature: 0.3, num_predict: 220 },
              system,
              { context: false, priority: 2, model: owner?.model || undefined, meta },
            )
            if (one && one.length > 3) {
              texts[i] = `${s.propose && !/^proposed:/i.test(one) ? 'Proposed: ' : ''}${one.replace(/\*+/g, '').trim()}`
              applied++
            }
          } catch (err) {
            failure = err?.message ?? failure
          }
        }
      }
      if (!applied) toast({ tone: 'info', title: `${owner?.name ?? 'The rep'} could not use the AI for the ${t.label.toLowerCase()}`, body: `${failure || 'The AI gave no usable answer.'} The sections hold placeholder text: send the document back with a remark to try again.` })
    } catch {
      // keep the fallback texts
    }
  }
  // Tables the AI fills from the card and its documents (a content calendar's posting plan): rows it cannot write stay blank.
  const aiRows = {}
  for (const { s, i } of sections.map((s, i) => ({ s, i })).filter(({ s }) => s.aiRows && s.table)) {
    let rows = await postingRows(s, deal, owner, f, stage)
    if (rows.length && s.aiRows.dates) rows = proposeDates(rows, { ...s.aiRows.dates, text: [deal.title, deal.note, cardDocs(deal, 1500)].join(' ') })
    if (rows.length) aiRows[i] = rows
  }
  return {
    client: f.company,
    kind: t.label,
    facts: vars,
    title: `${t.title}: ${deal.company}`,
    subtitle: deal.title,
    meta: [['Reference', deal.id], ['Prepared by', [f.owner, f.ownerRole].filter(Boolean).join(', ')], ['Stage', stage], ['Date', stamp()]],
    attendees: people,
    sections: (t.perAttendee ? (people.length ? people : [t.perAttendee.empty ?? '']) : [null]).flatMap((person, pi) => {
      const v = person === null ? vars : { ...vars, participant: person || t.perAttendee?.empty || '' }
      return sections.map((s, i) => ({
        heading: s.heading,
        ...(pi > 0 && i === 0 ? { pageBreak: true } : {}),
        paragraphs: [s.fixed ? fill(s.fallback ?? 'To be confirmed with the client.', v) : texts[i]],
        ...(s.bullets?.length ? { bullets: s.bullets.map((b) => fill(b, v)) } : {}),
        ...(s.table ? { table: { head: s.table.head, rows: aiRows[i] ?? tableRows(s, t, v, people, f) } } : {}),
      }))
    }),
  }
}

export async function buildSpec(kind, deal, owner) {
  if (TEMPLATES[kind]) return fromTemplate(kind, deal, owner)
  const make = builders(deal, owner)[kind]
  if (!make) throw new Error(`Unknown document type: ${kind}`)
  return make()
}

const trainerSection = (deal) => {
  const list = (deal?.trainers ?? []).filter((t) => t.name?.trim())
  return list.length ? { heading: 'Trainer Bios', trainers: list } : null
}
const timelineSection = (deal) => {
  const list = (deal?.milestones ?? []).filter((m) => m.label?.trim())
  return list.length ? { heading: 'Timeline & Milestones', milestones: list } : null
}
// Puts a section in place of one of the same kind, or before Investment / Next steps, or at the end.
function putSection(spec, section, same) {
  if (spec.sections.some(same)) return { ...spec, sections: spec.sections.map((x) => (same(x) ? section : x)) }
  let at = spec.sections.findIndex((x) => /^investment$/i.test(x.heading))
  if (at < 0) at = spec.sections.findIndex((x) => /^next steps$/i.test(x.heading))
  const sections = [...spec.sections]
  sections.splice(at < 0 ? sections.length : at, 0, section)
  return { ...spec, sections }
}

// The rep revises a document after the boss's remarks. Returns { spec, handled, reason, detail }
// where handled lists the indexes of the remarks that were applied. What the card already holds
// (the course outline, trainers, timeline) is applied directly; the rest goes to the AI when it
// is online, and stays open when it is not.
export async function reviseSpec(spec, remarks, owner, deal) {
  // An email signature is laid out from the company theme, so a revision rebuilds it that way (an older plain-text version
  // becomes the designed one) instead of asking the AI to rewrite text.
  if (isSignatureSpec(spec)) {
    const everyone = spec.sections.some((x) => /^one for each person$/i.test(x.heading))
    const old = spec.sections.find((x) => x.signatures)?.signatures?.[0]?.tagline
    const next = signatureSpec({ task: `${spec.title}${everyone ? ' for all staff' : ''}`, title: spec.title, by: owner?.name ?? spec.meta?.find(([k]) => /prepared by/i.test(k))?.[1], theme: docTheme(), members: getState().members, tagline: taglineInRemarks(remarks) ?? old })
    return { spec: { ...next, client: spec.client || next.client }, handled: remarks.map((_, i) => i) }
  }
  const wantsOutline = (r) => /outline|syllabus|curriculum|agenda|objectives?|course (content|catalog)|catalog(ue)?/i.test(r)
  const wantsTrainers = (r) => /trainers?|bios?\b|biograph|presenters?|facilitators?|speakers?/i.test(r)
  const wantsTimeline = (r) => /timeline|milestones?|schedule|roadmap/i.test(r)
  const course = deal ? await courseFor(deal) : null
  let next = spec
  const handled = []
  const missing = []
  const verb = /add|include|show|put|missing|lack|need|bio|where|forgot|without/i
  remarks.forEach((r, i) => {
    let did = false
    if (wantsOutline(r)) {
      if (!course) missing.push('no-course')
      else {
        const section = courseSection(course)
        if (next.sections.some((x) => x.course)) next = { ...next, sections: next.sections.map((x) => (x.course ? section : x)) }
        else {
          // replace the generic objectives, or go in after the introduction
          const at = next.sections.findIndex((x) => /^objectives$/i.test(x.heading))
          next = { ...next, sections: at >= 0 ? next.sections.map((x, j) => (j === at ? section : x)) : [...next.sections.slice(0, 1), section, ...next.sections.slice(1)] }
        }
        did = true
      }
    }
    if (wantsTrainers(r) && verb.test(r)) {
      const sec = trainerSection(deal)
      if (!sec) missing.push('no-trainers')
      else {
        next = putSection(next, sec, (x) => x.trainers)
        did = true
      }
    }
    if (wantsTimeline(r) && verb.test(r)) {
      const sec = timelineSection(deal)
      if (!sec) missing.push('no-timeline')
      else {
        next = putSection(next, sec, (x) => x.milestones)
        did = true
      }
    }
    if (/logo/i.test(r)) did = true // the logo is part of every document's design
    if (did) handled.push(i)
  })
  const rest = remarks.map((_, i) => i).filter((i) => !handled.includes(i))
  if (!rest.length) return { spec: next, handled }
  if (!online()) return { spec: next, handled, reason: missing[0] ?? 'ai-offline' }
  let detail
  try {
    // A short version of the document: big parts the AI should not rewrite are replaced by placeholders.
    const keep = {}
    const plain = {
      title: next.title,
      subtitle: next.subtitle,
      meta: next.meta,
      sections: next.sections.map((x, n) => {
        if (x.course || x.trainers || x.milestones) {
          keep[`@${n}`] = x
          return { heading: x.heading, keep: `@${n}` }
        }
        return x
      }),
    }
    const text = await llm(
      `Here is a document as JSON:\n${JSON.stringify(plain)}\n\nThe boss asks for these corrections:\n${rest.map((i, k) => `${k + 1}. ${remarks[i]}`).join('\n')}\n\nReturn ONLY the full corrected document as JSON in exactly the same shape. Keep everything the boss did not mention, and keep every section that has a "keep" value exactly as it is.`,
      { temperature: 0.2, num_predict: 3500 },
      owner ? `${persona()}\nYou are ${owner.name}, ${owner.role}. ${agentStyle(owner, `document revise ${spec.kind ?? ''}`)}` : undefined,
      { context: false, priority: 2, model: owner?.model || undefined, meta: { agent: 'rep', who: owner?.name, job: 'document', task: deal ? `${deal.company}: ${deal.title}` : '', activity: `Revising the ${spec.kind ?? ''} document after the boss's corrections`.replace('  ', ' ') } },
    )
    const json = JSON.parse(String(text).match(/\{[\s\S]*\}/)?.[0] ?? '')
    if (json && typeof json.title === 'string' && Array.isArray(json.sections) && json.sections.length) {
      const sections = json.sections.map((x) => (x.keep && keep[x.keep] ? keep[x.keep] : x))
      return { spec: { ...next, ...json, sections, csv: spec.csv }, handled: remarks.map((_, i) => i) }
    }
    detail = 'The AI answered in a form I could not read.'
  } catch (err) {
    detail = err?.message ?? ''
  }
  return { spec: next, handled, reason: missing[0] ?? 'ai-failed', detail }
}
