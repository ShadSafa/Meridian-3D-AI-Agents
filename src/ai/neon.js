import { addDeal, addDealNote, moveDeal, updateDeal } from '../crm'
import { KINDS, FORMATS } from '../docs/content'
import { addRemark, createDocument, sendBack } from '../docs/documents'
import { bestColleague, coverage, documentHelper, formatFromText, gapReport, kindFromText, kindsFromText } from '../handoff'
import { startJob } from './jobs'
import { metric } from '../metrics'
import { ALL_STAGES as STAGES, DEAL_TITLES, PIPELINES, isOpen } from '../data/crm'
import { fmtMetric, ranked } from '../lib/stats'
import { walking } from '../scene/nav'
import { findMember, getState, nextId, pushChat, setHead, setState, updateMember } from '../store'
import { runAgentTask } from './agents'
import { startBriefProject, startOrder } from './projects'
import { intakeFor, startIntake } from './intake'
import { guideOf } from '../pipelineGuide'
import { briefingText } from './watch'
import { looksLikeOrder } from '../orders'
import { draftEmail } from './email'
import { coach, online, persona, pipelineLine, readTime, sleep, teamSnapshot, tidy } from './nova'
import { agentExtra } from '../agentCfg'
import { agentStyle, dealJob } from './skills'
import { PACK, cap, fill, packVars } from '../pack'
import { llmChat } from './provider'
import { keyOf, parseDate } from '../lib/calendarEvents'
import { canActOn } from '../lib/canAct'
import { parseNewProposal } from '../lib/newProposal'
import { fitOfSkill, parseDelegation, pickBySkill } from '../lib/delegateTask'
import { formatFor, specFromText, titleFor } from '../lib/deliverable'
import { isSignatureJob, signatureSpec } from '../lib/signature'
import { docTheme } from '../docs/theme'
import { PANELS, PANEL_WORDS } from '../ui/panels'

// The head agent's name and role come from the office pack (and the Agent Config popup).
const { item, items, worker } = PACK.terms
const headSystem = (job = '') => `${persona()}\n${fill(PACK.headPrompt, packVars())}\nThe pipelines you run, and what work each does (give every request to the one that does that work, not only sales):\n${guideOf(PIPELINES)}\n${agentStyle('head', job)}`

const TOOLS = [
  ['coach_member', `Send ${PACK.coach.name} to coach one ${worker}.`, { name: `First name of the ${worker}` }],
  ['follow_up', `Call a ${worker} into your office and have them work on a ${PACK.terms.client} ${item} right away.`, { name: `First name of the ${worker}`, company: `${cap(PACK.terms.client)} company (optional)` }],
  ['assign_lead', `Create a new ${item} and assign it to a ${worker}.`, { name: `First name of the ${worker}`, company: `${cap(PACK.terms.client)} company`, value: `${cap(item)} value as a number`, event_date: 'Date of the training or event as YYYY-MM-DD (optional)', expected_close: 'Date the deal should close as YYYY-MM-DD (optional)', title: `${cap(item)} title, for example the course name (optional)` }],
  ['move_deal', `Move a ${item} to another pipeline stage.`, { deal_id: `${cap(item)} id like ${PACK.terms.idPrefix}1042`, stage: STAGES.join(' | ') }],
  ['show_panel', 'Open a dashboard panel over the office so the user can see it.', { panel: PANELS.map((p) => p.id).join(' | ') }],
  ['run_brief', 'The user gave you a brief for a deliverable such as a proposal deck with several parts. You plan it and hand the tasks to your team: you never do the work yourself. Pass the whole brief exactly as the user wrote it.', { brief: 'The full brief, word for word' }],
  ['reassign_deal', `Give a ${item} to another ${worker}. Leave the name out to pick the ${worker} whose skills fit best.`, { company: `${cap(PACK.terms.client)} company or ${item} id`, name: `First name of the new owner (optional)` }],
  ['request_document', `Have a ${worker} write a document (proposal, invitation, attendee list, fee statement, status report) for a ${item}. If the ${worker} cannot file that file type, a colleague who can does it.`, { company: `${cap(PACK.terms.client)} company or ${item} id`, kind: Object.keys(KINDS).filter((k) => !KINDS[k].hidden).join(' | '), format: 'pdf | pptx | xlsx | docx (optional)' }],
  ['run_job', `The user wants two or more different documents for one ${item} (for example an invitation, an attendee list and a fee statement). You split it by skill and hand each part to the ${worker} who can do it; they work side by side and you merge the result for approval. Never do it yourself.`, { company: `${cap(PACK.terms.client)} company or ${item} id`, request: 'The documents wanted, in the user\'s words' }],
  ['check_job', `The user reports a problem with a document or the work on a ${item} (an empty table, wrong figures, a missing section) and wants a ${worker} to look into it and fix it. The ${worker} revises the document and files a new version. Pass the ${item} id, the ${worker}'s name when the user gives one, and the problem in the user's own words.`, { company: `${cap(PACK.terms.client)} company or ${item} id`, name: `First name of the ${worker} (optional)`, problem: "The problem, in the user's words" }],
  ['delegate_task', `A job that is not about one ${item}: write something, design something, prepare something (an email signature, a banner, a welcome note). You give it to the ${worker} whose skills fit it best, or to the one the user names. Use this whenever the user asks you to delegate or give a job to whoever has the skill.`, { task: 'The job, in the user\'s words (for example: create the email signature)', name: `First name of the ${worker} (optional; leave out to pick by skills)` }],
  ['skill_gaps', `Report where the team's skills are thin: missing document types, ${items} nobody's skills match, skills only one ${worker} has.`, {}],
  ['write_email', `Have a ${worker} write a full email to a ${PACK.terms.client} about one of their ${items}.`, { name: `First name of the ${worker}`, company: `${cap(PACK.terms.client)} company (optional)` }],
].map(([name, description, props]) => ({
  type: 'function',
  function: {
    name,
    description,
    parameters: {
      type: 'object',
      properties: Object.fromEntries(Object.entries(props).map(([k, d]) => [k, { type: 'string', description: d }])),
      required: Object.keys(props).filter((k) => !/optional/.test(props[k])),
    },
  },
}))

export async function say(text, ms = readTime(text)) {
  setHead({ bubble: text })
  await sleep(ms)
  if (getState().head.bubble === text) setHead({ bubble: null })
}

const findRep = (name = '') => {
  const q = String(name).toLowerCase().trim()
  if (!q) return undefined
  const members = getState().members
  // An exact name first, then the longest name found as a whole word ("Nourhane" is not "Nour"), then a name that starts with it.
  const word = (n) => new RegExp(`(^|[^a-z])${n.replace(/[^a-z0-9]/g, '.')}([^a-z]|$)`).test(q)
  return (
    members.find((m) => m.name.toLowerCase() === q) ??
    [...members].sort((a, b) => b.name.length - a.name.length).find((m) => word(m.name.toLowerCase())) ??
    members.find((m) => m.name.toLowerCase().startsWith(q))
  )
}

async function waitUntil(check, timeout = 15000) {
  const start = Date.now()
  while (!check() && Date.now() - start < timeout) await sleep(250)
}

// The rep walks into the head agent's office, gets the brief, walks back and does the work.
export async function delegate(repId, brief, work) {
  const rep = findMember(repId)
  if (!rep || rep.visiting) return
  updateMember(repId, { visiting: true })
  await sleep(400)
  await waitUntil(() => !walking.has(repId))
  await say(brief, 3500)
  updateMember(repId, { bubble: 'On it!' })
  await sleep(1400)
  updateMember(repId, { bubble: null, visiting: false })
  await sleep(400)
  await waitUntil(() => !walking.has(repId))
  await work?.()
}

// A job that is not about one card ("create the email signature"): the rep whose skill files fit it does it, and the result comes back in the chat.
function startDelegation(task, repName, onlyAsk = false) {
  const text = String(task ?? '').trim()
  if (!text) return null
  const s = getState()
  const named = repName ? findRep(repName) : null
  const fitSkill = (m) => (m.skills ?? []).filter((k) => !k.builtin).sort((x, y) => fitOfSkill(y, text) - fitOfSkill(x, text))[0]
  const { best, others } = named
    ? { best: { member: named, skill: fitSkill(named) }, others: [] }
    : pickBySkill({ members: s.members, task: text, load: (m) => s.deals.filter((d) => d.ownerId === m.id && isOpen(d.stage)).length })
  if (!best) {
    const names = s.members.flatMap((m) => (m.skills ?? []).filter((k) => !k.builtin).map((k) => k.name))
    return `Nobody's skill files cover “${text}”. Add the skill to the ${worker} who should do it in Configure > Skills, or name one and I'll give it to them anyway.${names.length ? ` Skills on the team now: ${[...new Set(names)].slice(0, 12).join(', ')}.` : ''}`
  }
  const rep = best.member
  const why = best.skill ? `“${best.skill.name}” skill` : 'their skills'
  const alt = others.length ? ` Also a fit: ${others.map((o) => o.member.name).join(', ')}.` : ''
  if (onlyAsk) return `${rep.name} has the ${why}, the best fit for “${text}”.${alt}`
  if (!online() && !isSignatureJob(text)) return `${rep.name} has the ${why} and is the right ${worker} for “${text}”, but the AI service is offline, so nothing can be written now. Ask again when it is back.`
  // The job gets its own card (in the content pipeline when there is one) so it can be followed, and ends as a document in the cabinet.
  const line = PIPELINES.find((p) => p.id === 'content') ?? PIPELINES[0]
  const title = titleFor(text)
  const format = formatFor(text)
  const card = addDeal({ title, company: s.settings.brand || 'Internal', value: 0, ownerId: rep.id, stage: line.open[0], delegated: true }, PACK.head.name)
  delegate(rep.id, `${rep.name}, new job for you: ${text}. It fits your ${why}.`, async () => {
    updateMember(rep.id, { working: { label: `${title.slice(0, 40)}…`, dealId: card.id }, bubble: `Working on: ${title}` })
    try {
      // A signature is laid out from the company's logo, fonts and colours, so it needs no AI and is the same every time.
      const signature = isSignatureJob(text)
      const msg = signature ? { content: 'laid out' } : await llmChat({
        messages: [
          { role: 'system', content: `${persona()}\nYou are ${rep.name}, ${rep.role}. ${PACK.head.name} has given you a job that is not tied to one ${item}. Do the job: write the finished piece the way your skills describe it, using only real details you were given (fill any gaps with clearly marked [placeholders], never invent contact details). It will be filed as a document, so start with the deliverable itself, no preamble. Put a heading on its own line in **bold** before each part (the piece itself, then any usage notes), use "- " for lists, keep each line of a layout (such as a signature) on its own line, and stay under 350 words.\n${agentStyle(rep, text)}` },
          { role: 'user', content: text },
        ],
        options: { temperature: 0.5, num_predict: 800 },
        priority: 2,
        meta: { agent: rep.id, who: rep.name, job: 'delegated', task: text, activity: `Doing the job: ${text.slice(0, 90)}` },
      })
      const out = String(msg.content ?? '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim()
      if (!out) throw new Error('empty')
      const file = await createDocument(card.id, { kind: 'deliverable', format: signature ? 'docx' : format, by: rep.id, gate: true, spec: signature ? signatureSpec({ task: text, title, by: rep.name, theme: docTheme(), members: getState().members }) : specFromText(out, { title, client: card.company, by: rep.name }) })
      if (!file) throw new Error('not filed')
      addDealNote(card.id, `${rep.name} did the job from ${PACK.head.name}'s order: ${text}`)
      // It waits in the approvals list with the other jobs; approving just releases it (nothing moves, there is no next step).
      setState((st) => ({ approvals: [{ id: nextId(), at: Date.now(), repId: rep.id, dealId: card.id, company: card.company, title, text: `Filed “${file.title}” in the cabinet for your review.`, from: card.stage, to: null, fileId: file.id }, ...st.approvals].slice(0, 50) }))
      pushChat({ role: 'assistant', content: `${rep.name} finished “${title}” (${why}). It is filed as a ${FORMATS[format]} document on ${card.id}, in the filing cabinet, and is in your approvals list. Open the card to read, download or send it back with remarks.` })
      setState((st) => ({ agentLog: [{ id: nextId(), at: Date.now(), repId: rep.id, dealId: card.id, company: card.company, title, text: out.slice(0, 300), from: null, to: null }, ...st.agentLog].slice(0, 40) }))
    } catch {
      pushChat({ role: 'assistant', content: `${rep.name} could not finish “${title}” just now. The card ${card.id} is still open: ask again in a moment.` })
    } finally {
      updateMember(rep.id, { working: null, bubble: null })
    }
  })
  return `${rep.name} has the ${why}, the best fit for “${text}”. Calling them in. I opened ${card.id} for it; the result will be filed there as a ${FORMATS[format]} document.${alt}`
}

// ---------- commands ----------

// Dates the user gave for a new card: they show on the wall calendar. Anything that is not a real date is left out.
const datesOf = (args) => {
  const out = {}
  const event = parseDate(args.event_date ?? '', new Date())
  const close = parseDate(args.expected_close ?? '', new Date())
  if (event) out.eventDate = keyOf(event)
  if (close) out.expectedClose = keyOf(close)
  return out
}

function runTool(name, args) {
  const rep = findRep(args.name)
  if (rep && !canActOn(getState().members, rep.id)) return `${rep.name} does not report to you, so I can't take orders for ${rep.name} from this account.`
  switch (name) {
    case 'coach_member':
      if (!rep) return null
      coach(rep.id)
      return `Sending ${PACK.coach.name} to coach ${rep.name}.`
    case 'follow_up': {
      if (!rep) return null
      const deal = getState()
        .deals.filter((d) => d.ownerId === rep.id && isOpen(d.stage))
        .find((d) => !args.company || d.company.toLowerCase().includes(String(args.company).toLowerCase()))
      if (!deal) return `${rep.name} has no open ${item}${args.company ? ` with ${args.company}` : ''}.`
      delegate(rep.id, `${rep.name}, please push ${deal.company} forward today.`, () => runAgentTask(rep.id, deal.id))
      return `Calling ${rep.name} in to work on ${deal.company}.`
    }
    case 'assign_lead': {
      if (!rep || !args.company) return null
      const deal = addDeal({ title: String(args.title ?? '').trim() || DEAL_TITLES[Math.floor(Math.random() * DEAL_TITLES.length)], company: String(args.company), value: Number(args.value) || metric().defaultValue, ownerId: rep.id, ...datesOf(args) }, PACK.head.name)
      delegate(rep.id, `${rep.name}, new ${item} for you: ${deal.company}. Qualify it.`, () => runAgentTask(rep.id, deal.id))
      return `New ${item} ${deal.company} assigned to ${rep.name}.`
    }
    case 'write_email': {
      if (!rep) return null
      const mine = getState().deals.filter((d) => d.ownerId === rep.id)
      const deal =
        mine.find((d) => args.company && d.company.toLowerCase().includes(String(args.company).toLowerCase())) ??
        [...mine].filter((d) => isOpen(d.stage)).sort((a, b) => b.value - a.value)[0] ??
        mine[0]
      if (!deal) return `${rep.name} has no ${items} to email about yet.`
      draftEmail(deal.id)
      return `${rep.name} is writing an email to ${deal.company}.`
    }
    case 'reassign_deal': {
      const q = String(args.company ?? args.deal_id ?? '').toLowerCase()
      const deal = q && getState().deals.find((d) => d.id.toLowerCase() === q || d.company.toLowerCase().includes(q))
      if (!deal) return null
      const s = getState()
      const target = rep ?? bestColleague({ members: s.members, job: dealJob(deal), exclude: [deal.ownerId], load: (m) => s.deals.filter((d) => d.ownerId === m.id && isOpen(d.stage)).length })
      if (!target) return `There is nobody else to give ${deal.company} to.`
      if (target.id === deal.ownerId) return `${target.name} already has ${deal.company}.`
      const from = findMember(deal.ownerId)?.name ?? 'the previous owner'
      updateDeal(deal.id, { ownerId: target.id }, PACK.head.name)
      delegate(target.id, `${target.name}, ${deal.company} is yours now (it was ${from}'s). Pick it up.`)
      return `${deal.company} moved from ${from} to ${target.name}${rep ? '' : ', the best fit for it'}.`
    }
    case 'request_document': {
      const q = String(args.company ?? '').toLowerCase()
      const s = getState()
      const deal = q && s.deals.find((d) => d.id.toLowerCase() === q || d.company.toLowerCase().includes(q))
      const kind = Object.keys(KINDS).find((k) => k === String(args.kind).toLowerCase() && !KINDS[k].hidden)
      if (!deal || !kind) return null
      const owner = findMember(deal.ownerId)
      const wanted = String(args.format ?? '').toLowerCase()
      const formats = KINDS[kind].formats.filter((f) => !wanted || f === wanted)
      const pick = formats.map((format) => ({ format, maker: documentHelper(s.members, owner, format) })).find((x) => x.maker)
      if (!pick) return `Nobody on the team can file ${formats.map((f) => f.toUpperCase()).join(' or ')} documents yet. Add the document skill to someone in Configure > Skills.`
      const { format, maker } = pick
      delegate(maker.id, `${maker.name}, please write the ${KINDS[kind].label.toLowerCase()} for ${deal.company} as a ${FORMATS[format]}.`, () => createDocument(deal.id, { kind, format, by: maker.id }))
      return maker.id === owner?.id ? `${maker.name} is writing the ${KINDS[kind].label.toLowerCase()} for ${deal.company}.` : `${owner?.name ?? 'The owner'} cannot file ${format.toUpperCase()}, so ${maker.name} is writing the ${KINDS[kind].label.toLowerCase()} for ${deal.company}.`
    }
    case 'check_job': {
      const q = String(args.company ?? args.deal_id ?? '').toLowerCase()
      const deal = q && getState().deals.find((d) => d.id.toLowerCase() === q || d.company.toLowerCase().includes(q))
      return deal ? checkJob(deal, rep, String(args.problem ?? '')) : null
    }
    case 'run_job': {
      const q = String(args.company ?? '').toLowerCase()
      const deal = q && getState().deals.find((d) => d.id.toLowerCase() === q || d.company.toLowerCase().includes(q))
      return deal ? startJob(deal, String(args.request ?? '')) : null
    }
    case 'delegate_task':
      return startDelegation(String(args.task ?? ''), args.name)
    case 'skill_gaps': {
      const s = getState()
      return gapReport(coverage({ members: s.members, deals: s.deals.filter((d) => isOpen(d.stage)), jobText: dealJob }))
    }
    case 'run_brief': {
      const last = [...getState().chat].reverse().find((m) => m.role === 'user')?.content ?? ''
      return startBriefProject(String(args.brief ?? '').length > 60 ? String(args.brief) : last)
    }
    case 'show_panel': {
      const panel = PANELS.find((p) => p.id === String(args.panel).toLowerCase())
      if (!panel) return null
      setState({ panel: panel.id })
      return `Here's the ${panel.label.toLowerCase()}.`
    }
    case 'move_deal': {
      const deal = getState().deals.find((d) => d.id.toLowerCase() === String(args.deal_id).toLowerCase())
      const stage = STAGES.find((st) => st.toLowerCase() === String(args.stage).toLowerCase())
      if (!deal || !stage) return null
      moveDeal(deal.id, stage, PACK.head.name)
      return `${deal.id} moved to ${stage}.`
    }
    default:
      return null
  }
}

// A reported problem with a card's document: the rep it names (or the one who filed it) gets the remark and files a new version.
function checkJob(deal, named, problem) {
  const files = [...(deal.files ?? [])].sort((a, b) => b.updatedAt - a.updatedAt)
  const low = problem.toLowerCase()
  // The document the problem is about: its name or a heading of it is in the words ("the content calendar", "the posting plan").
  const score = (f) => {
    const label = (KINDS[f.kind]?.label ?? f.kind).toLowerCase()
    return (low.includes(label) || low.includes(String(f.kind).replace(/-/g, ' ')) ? 3 : 0) + (f.spec?.sections ?? []).filter((x) => x.heading && low.includes(String(x.heading).toLowerCase())).length * 2 + (kindFromText(low) === f.kind ? 2 : 0)
  }
  const best = [...files].sort((a, b) => score(b) - score(a))[0]
  const file = (best && score(best) > 0 ? best : null) ?? (named && files.find((f) => f.byId === named.id)) ?? files[0]
  const rep = named ?? findMember(file?.byId) ?? findMember(deal.ownerId)
  if (!rep) return `Nobody is working on ${deal.id} yet.`
  const text = problem.trim() || 'Please check this document and fix what is wrong.'
  if (!file) {
    delegate(rep.id, `${rep.name}, ${deal.id} (${deal.company}) has a problem: ${text}`, () => runAgentTask(rep.id, deal.id))
    return `${deal.id} has no document yet, so I asked ${rep.name} to look into it: "${text}"`
  }
  if (file.status === 'revising') return `${rep.name} is already revising the ${KINDS[file.kind]?.label.toLowerCase() ?? 'document'} for ${deal.id}.`
  addRemark(deal.id, file.id, text)
  delegate(rep.id, `${rep.name}, there is a problem with the ${KINDS[file.kind]?.label.toLowerCase() ?? 'document'} for ${deal.id}: ${text}`, () => sendBack(deal.id, file.id))
  return `I asked ${rep.name} to fix the ${KINDS[file.kind]?.label.toLowerCase() ?? 'document'} for ${deal.id} (${deal.company}): "${text}" You will get a new version in the card's Documents tab.`
}

// "Check with Rana on PR-1081: the document has an empty table": a job id plus a complaint about its document.
const COMPLAINT = /\b(empty|blank|missing|wrong|incorrect|broken|not (filled|right|correct|showing|good)|fix|redo|again|problem|issue|mistake|check with|look into|review|re-?check|revise|to be confirmed|tbc|placeholders?|fill(ed)?( in)?|update|improve|rewrite|complete|redraft|ask \w+ to|tell \w+ to)\b/i
const ABOUT_DOC = /\b(document|docx|doc|pdf|xlsx|pptx|table|plan|file|sheet|deck|report|calendar|section|sections|brief|pack|proposal|letter|agreement|invoice|summary|text|copy|outline|schedule)\b/i
export function jobComplaint(text) {
  const s = getState()
  const deal = s.deals.find((d) => new RegExp(`\\b${d.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text))
  const names = Object.values(KINDS).map((k) => String(k.label ?? '').toLowerCase()).filter(Boolean)
  if (!deal || !COMPLAINT.test(text) || !(ABOUT_DOC.test(text) || names.some((n) => text.toLowerCase().includes(n)))) return null
  return { deal, rep: s.members.find((m) => new RegExp(`\\b${m.name}\\b`, 'i').test(text) && m.name !== PACK.head.name) }
}

function offline(text) {
  const q = text.toLowerCase()
  const rep = getState().members.find((m) => q.includes(m.name.toLowerCase()))
  const company = getState().deals.find((d) => q.includes(d.company.toLowerCase()))?.company
  const deal = getState().deals.find((d) => q.includes(d.id.toLowerCase()))
  const stage = STAGES.find((st) => q.includes(st.toLowerCase()))
  if (/(skill gaps?|missing skills?|who (has|can|knows)|skills? coverage|team skills)/.test(q)) return runTool('skill_gaps', {})
  if ((deal || company) && /(reassign|hand (it )?over|give .* to|move .* to)/.test(q) && !stage) return runTool('reassign_deal', { company: deal?.id ?? company, name: rep?.name })
  if ((deal || company) && /(make|create|write|prepare|generate|need|draft)/.test(q) && kindsFromText(q).length > 1) return runTool('run_job', { company: deal?.id ?? company, request: text })
  if ((deal || company) && /(make|create|write|prepare|generate|need|draft)/.test(q) && (kindFromText(q) || formatFromText(q))) {
    const format = formatFromText(q)
    const kind = kindFromText(q) ?? (format === 'xlsx' ? 'attendees' : format === 'pptx' ? 'proposal' : 'summary')
    return runTool('request_document', { company: deal?.id ?? company, kind, format })
  }
  if (/(show|open|display|see|dikha|dekh|khol)/.test(q)) {
    const hit = PANEL_WORDS.find(([, re]) => re.test(q))
    if (hit) return runTool('show_panel', { panel: hit[0] })
  }
  if (rep && /(e-?mail|mail likh|email likh)/.test(q)) return runTool('write_email', { name: rep.name, company })
  if (deal && stage) return runTool('move_deal', { deal_id: deal.id, stage })
  if (rep && /(lead|assign|naya|new)/.test(q) && company) return runTool('assign_lead', { name: rep.name, company })
  if (rep && /(follow|push|work|kaam|call)/.test(q)) return runTool('follow_up', { name: rep.name, company })
  if (rep && /(coach|help|madad|tip|guide)/.test(q)) return runTool('coach_member', { name: rep.name })
  if (/(pipeline|deals|summar|report)/.test(q)) return pipelineLine(getState().deals)
  const list = ranked(getState().members)
  return `${list[0].name} leads with ${fmtMetric(list[0].sales)}. ${pipelineLine(getState().deals)} (The AI service is offline, so I'm using my built-in brain.)`
}

// A long message asking for a deliverable (a proposal, a deck) and spelling out topics, a sequence or requirements.
export const looksLikeBrief = (t) => t.length > 160 && /\b(proposal|deck|pptx|presentation|document)\b/i.test(t) && /\b(topics?|sequence|requirements?|outline|sections?)\b/i.test(t)

export async function askNeon(text) {
  if (getState().chatBusy || !text.trim()) return
  pushChat({ role: 'user', content: text.trim() })
  // Requests to see a widget open it straight away, whatever the model says.
  const q = text.toLowerCase()
  const asked = /(show|open|display|see|dikha|dekh|khol)/.test(q) && PANEL_WORDS.find(([, re]) => re.test(q))
  if (asked) setState({ panel: asked[0] })
  setState({ chatBusy: true })
  setHead({ busy: true })
  let reply
  let order
  let isOffline = !online()
  try {
    if (/^\s*(good morning|morning briefing|brief me|catch me up|what needs me|what should i know)/i.test(text)) {
      reply = briefingText()
      isOffline = false
    } else if (jobComplaint(text)) {
      const { deal, rep } = jobComplaint(text)
      reply = checkJob(deal, rep, text.replace(/^\s*\w+[.,:]\s*/, '').trim())
      isOffline = false
    } else if ((order = parseDelegation(text, (n) => Boolean(findRep(n)))) && (reply = startDelegation(order.task, order.rep, order.onlyAsk))) {
      isOffline = false
    } else if ((order = parseNewProposal(text)) && findRep(order.name)) {
      // "Create a new proposal for X, assign it to Y, ..." needs no AI: the card is made with its dates and the consultant is called in.
      reply = runTool('assign_lead', order)
      isOffline = false
    } else if (looksLikeOrder(text, { countries: PACK.countries, aliases: PACK.countryAliases })) {
      // An order is planned and handed out by the head agent whether or not the AI is on.
      reply = await startOrder(text)
      isOffline = false
    } else if (!/\b(proposal|deck|pptx)\b/i.test(text) && intakeFor(text)) {
      // A campaign, an R&D request, a trainer to recruit: opened as a card in the pipeline that does that work.
      reply = startIntake(text)
      isOffline = false
    } else if (looksLikeBrief(text)) {
      // A brief is planned and handed out, whether or not the AI is on: parsing it needs no model.
      reply = startBriefProject(text)
      isOffline = false
    } else if (isOffline) reply = offline(text)
    else {
      const s = getState()
      const msg = await llmChat({
        messages: [{ role: 'system', content: `${headSystem(text)}\n\nLive data:\n${teamSnapshot(s)}` }, ...s.chat.slice(-8).map(({ role, content }) => ({ role, content }))],
        tools: TOOLS,
        options: { temperature: agentExtra('head').temperature ?? 0.5, num_predict: 220 },
        priority: 2,
        model: agentExtra('head').model || undefined,
        meta: { agent: 'hady', who: PACK.head.name, job: 'chat', task: 'Chat with the boss', activity: `Answering: “${text.trim().replace(/\s+/g, ' ').slice(0, 90)}”` },
      })
      const notes = (msg.tool_calls ?? []).map((call) => {
        let args = call.function?.arguments ?? {}
        if (typeof args === 'string') {
          try {
            args = JSON.parse(args)
          } catch {
            args = {}
          }
        }
        return runTool(call.function?.name, args)
      })
      reply = tidy(msg.content) || notes.filter(Boolean).join(' ') || `I couldn't work out what you meant. Try a ${worker}'s name, or give me the ${item} number, for example “${PACK.terms.idPrefix}1042”.`
    }
  } catch {
    isOffline = true
    reply = offline(text)
  }
  // The words the user typed decide which panel shows, not the model's guess.
  if (asked) setState({ panel: asked[0] })
  pushChat({ role: 'assistant', content: reply, offline: isOffline })
  setState({ chatBusy: false })
  setHead({ busy: false })
  say(reply.length > 180 ? `${reply.slice(0, 177)}…` : reply)
}
