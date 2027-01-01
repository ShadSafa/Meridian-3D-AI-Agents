import { FLOOR_SEATS } from '../config'
import { playSfx } from '../audio/sfx'
import { canActOn } from '../lib/canAct'
import { moveDeal } from '../crm'
import { ALL_OPEN, PIPELINES, companyOf, pipelineOf, isLostStage, pipelineOfStage, stageOf } from '../data/crm'
import { focusOf } from '../agentCfg'
import { agentStyle } from './skills'
import { resumeProjects } from './projects'
import { watchTick } from './watch'
import { resumeJobs } from './jobs'
import { bumpKpis } from '../kpis'
import { ratesLines } from '../rates'
import { docContext } from './docContext'
import { reviewApproval } from './headAdvice'
import { isOnCall } from '../calls'
import { workLine } from '../pipelineGuide'
import { isWorkable, paceGapMs, reviewLine } from '../coach'
import { PACK, fill } from '../pack'
import { fmtMetric } from '../lib/stats'
import { walking } from '../scene/nav'
import { findMember, getState, nextId, setState, toast, updateMember } from '../store'
import { attendeeSummary } from '../lib/attendees'
import { approveFile, autoDocuments, heldFiles } from '../docs/documents'
import { draftEmail } from './email'
import { reasonForClosing } from './closeReason'
import { llm, online, persona, readTime, sleep } from './nova'

const contactOf = (deal) => companyOf(deal.company).contact?.split(' ')[0] || 'there'

// What a rep does with a deal at each stage comes from the office pack
// (stages[].job). The last open stage ends in a win or a loss; the others
// move the deal to the next open stage.
const jobOf = (stage) => stageOf(stage)?.job
const dealVars = (d, extra = {}) => ({
  company: d.company,
  title: d.title,
  titleLower: d.title.toLowerCase(),
  value: fmtMetric(d.value),
  first: contactOf(d),
  stage: d.stage,
  attendees: attendeeSummary(d, fmtMetric) || 'No attendees recorded yet.',
  rates: ratesLines(d).join('; ') || 'none entered yet',
  ...extra,
})

function pickDeal(rep, deals) {
  // A card the head agent is running as a project is worked through its tasks, not picked up at random.
  const { approvals } = getState()
  const now = Date.now()
  // Only cards worth a turn: nothing already waiting for your approval, nothing the AI worked on in the last hour.
  const mine = deals.filter((d) => d.ownerId === rep.id && !d.project && d.job?.status !== 'running' && !heldFiles(d).length && isWorkable(d, { openStages: ALL_OPEN, waitStages: [PIPELINES[0].open.at(-1)], holds: holdsForChild, approvals, now, gapMs: paceGapMs(getState().settings) }))
  // The KPI the agent is furthest behind on decides which deal it picks up first.
  const depth = (d) => pipelineOfStage(d.stage).open.indexOf(d.stage)
  const byStage = (a, b) => depth(b) - depth(a) || a.updatedAt - b.updatedAt
  const focus = focusOf(rep)
  mine.sort(focus === 'revenue' ? (a, b) => b.value - a.value || byStage(a, b) : focus === 'worked' ? (a, b) => a.updatedAt - b.updatedAt : byStage)
  return mine[Math.floor(Math.random() * Math.min(2, mine.length))]
}

// One unit of real work: the rep reads a deal, the AI model writes the
// message, and the CRM is updated (or the change waits for approval).
export async function runAgentTask(repId, dealId) {
  const rep = findMember(repId)
  if (!rep || rep.working || rep.active === false) return false
  const deal = dealId ? getState().deals.find((d) => d.id === dealId) : pickDeal(rep, getState().deals)
  if (!deal || !ALL_OPEN.includes(deal.stage)) return false
  const job = jobOf(deal.stage)
  if (!job) return false
  // A stage document is waiting in the cabinet for the owner's approval: the rep does not carry on.
  if (heldFiles(deal).length) {
    if (dealId) toast({ tone: 'info', title: `${rep.name} is waiting for your approval`, body: `${deal.company}: review the document in the cabinet first.` })
    return false
  }
  // The same step is already waiting for your approval: asking again (by hand) must not stack a second one.
  if (getState().approvals.some((a) => a.dealId === deal.id && a.from === deal.stage)) {
    if (dealId) toast({ tone: 'info', title: `${rep.name} is waiting for your approval`, body: `${deal.company}: the step ${deal.stage} is already waiting in the AI workforce list.` })
    return false
  }
  const vars = dealVars(deal)
  updateMember(repId, { working: { label: `${job.title}…`, dealId: deal.id } })

  let text = null
  if (job.email || focusOf(rep) === 'emails') {
    // A follow-up is a real email: draft it in full so it can be reviewed and sent.
    const email = await draftEmail(deal.id, { open: false, quiet: true })
    if (email) text = `✉ ${email.subject}: ${email.body.split('\n').find((l) => l.length > 30 && !/^(hi|hello|dear)\b/i.test(l)) ?? ''}`.trim()
  }
  if (!text && online()) {
    try {
      text = await llm(
        fill(job.prompt, vars) + (deal.coachTip && Date.now() - deal.coachTip.at < 24 * 3600_000 ? `\n\nThe coach's advice for this card: ${deal.coachTip.text}` : '') + (deal.ceoNudge && Date.now() - deal.ceoNudge.at < 3 * 86400_000 ? `\n\n${PACK.head.name} flagged this card as stuck: ${deal.ceoNudge.text}` : '') + (docContext(deal) ? `\n\nDocuments already on this card, to use as facts (do not invent anything they do not say):\n${docContext(deal)}` : ''),
        { temperature: rep.temperature ?? 0.8, num_predict: 70 },
        `${persona()}\nYou are ${rep.name}, ${rep.role}. ${workLine(pipelineOf(deal))}\n${agentStyle(rep, `${job.title} ${deal.stage} ${deal.title}`)}\n\nReply with just the sentence, no quotes.`,
        { context: false, priority: 0, model: rep.model || undefined, meta: { agent: 'rep', who: rep.name, job: 'deal', task: `${deal.company}: ${deal.title}`, activity: job.title } },
      )
    } catch {
      text = null
    }
  }
  if (!text) {
    await sleep(2200)
    text = fill(job.fallback, vars)
  }

  // Reps with a document skill file the documents this stage calls for (pack.docs.auto).
  await autoDocuments(rep, deal)
  const held = heldFiles(getState().deals.find((d) => d.id === deal.id) ?? deal)

  const line = pipelineOfStage(deal.stage)
  const idx = line.open.indexOf(deal.stage)
  let to = line.open[idx + 1] ?? line.won
  // The last step of the selling pipeline is the client's answer, so a rep never decides it: the card waits
  // there until a person moves it to Signed or Declined (the other pipelines simply finish).
  if (idx === line.open.length - 1 && line.id === PIPELINES[0].id) to = null
  if (to && holdsForChild(deal)) to = null // the cards this one opened are not finished yet
  if (idx === 0 && job.dropIf && new RegExp(`\\b(${job.dropIf})\\b`, 'i').test(text)) to = null

  // Closing without a win: the rep says why (from what is on the card), so Reports can count the reasons.
  const why = to && isLostStage(to) ? await reasonForClosing(deal, rep, text) : null
  const entry = { id: nextId(), at: Date.now(), repId, dealId: deal.id, company: deal.company, title: job.title, text, from: deal.stage, to, ...(why?.reason ? { reason: why.reason, note: why.note } : {}) }
  bumpKpis(repId, 'worked', 1)
  updateMember(repId, { working: null, bubble: text.length > 170 ? `${text.slice(0, 167)}…` : text })
  setState((s) => ({
    agentLog: [entry, ...s.agentLog].slice(0, 40),
    deals: s.deals.map((d) =>
      d.id === deal.id ? { ...d, note: text, history: [...(d.history ?? []), { at: Date.now(), kind: 'agent', by: rep.name, text, title: job.title }].slice(-80) } : d,
    ),
  }))
  if (to && held.length) {
    // Whatever the autonomy setting: the rep presents the document in the cabinet and waits.
    const f = held[held.length - 1]
    setState((s) => ({ approvals: [{ ...entry, fileId: f.id, text: `Filed “${f.title}” in the cabinet for your review.${f.coachReview ? ` ${reviewLine(f.coachReview)}` : ''}` }, ...s.approvals].slice(0, 20) }))
    reviewApproval(entry.id)
    toast({ tone: 'info', title: `${rep.name} needs your approval`, body: `${deal.company}: review “${f.title}” in the cabinet.` })
  } else if (to) {
    const mode = rep.autonomy && rep.autonomy !== 'inherit' ? rep.autonomy : getState().settings.agentMode
    if (mode === 'approve') {
      setState((s) => ({ approvals: [entry, ...s.approvals].slice(0, 20) }))
      reviewApproval(entry.id)
      toast({ tone: 'info', title: `${rep.name} needs your approval`, body: `${deal.company}: ${deal.stage} → ${to}` })
    } else moveDeal(deal.id, to, rep.name, why?.reason ? { reason: why.reason, note: why.note } : {})
  }
  await sleep(readTime(text))
  updateMember(repId, { bubble: null })
  return true
}

export function approve(id, accept) {
  const item = getState().approvals.find((a) => a.id === id)
  if (!item) return
  if (!canActOn(getState().members, item.repId)) {
    toast({ tone: 'error', title: 'Not yours to approve', body: 'This belongs to a rep who does not report to you.' })
    return
  }
  playSfx(accept ? 'approved' : 'rejected')
  const deal = getState().deals.find((d) => d.id === item.dealId)
  const held = item.fileId && deal ? heldFiles(deal) : []
  if (item.fileId && deal && deal.stage !== item.from) {
    setState((s) => ({ approvals: s.approvals.filter((a) => a.id !== id) })) // the card has moved on since
    return
  }
  if (held.length) {
    // The rep is waiting on a document in the cabinet. Approving releases them;
    // rejecting opens the folder so you can add remarks and send it back.
    if (accept) held.forEach((f) => approveFile(item.dealId, f.id))
    else setState({ libraryOpen: true, libraryFolder: item.dealId })
    return
  }
  setState((s) => ({ approvals: s.approvals.filter((a) => a.id !== id) }))
  if (accept) moveDeal(item.dealId, item.to, findMember(item.repId)?.name ?? 'rep', item.reason ? { reason: item.reason, note: item.note } : {})
}

// A step flagged "holdsForChild" keeps AI reps from moving the card on while a card it opened (the proposal, the scoping) is
// still being worked. A person can still move it by hand.
function holdsForChild(deal) {
  if (!stageOf(deal.stage)?.holdsForChild) return false
  return getState().deals.some((c) => c.linkedFrom === deal.id && ALL_OPEN.includes(c.stage) && !stageOf(c.stage)?.reports)
}

const MAX_WORKING = 2

// Called on a timer: an idle rep picks up their next deal, with at most two
// reps working at once so the local model always has the next job ready.
export function agentTick() {
  watchTick()
  resumeProjects()
  resumeJobs()
  const s = getState()
  if (s.settings.agentMode === 'off') return
  if (s.members.filter((m) => m.working).length >= MAX_WORKING) return
  const now = Date.now()
  const idle = s.members
    .slice(0, FLOOR_SEATS)
    .filter((m) => m.active !== false && !m.working && !m.bubble && !m.visiting && !m.coffee && !m.lounge && !m.filing && !walking.has(m.id) && !isOnCall(m, now))
    .filter((m) => s.deals.some((d) => d.ownerId === m.id && !d.project && d.job?.status !== 'running' && isWorkable(d, { openStages: ALL_OPEN, waitStages: [PIPELINES[0].open.at(-1)], holds: holdsForChild, approvals: s.approvals, now, gapMs: paceGapMs(s.settings) })))
  if (!idle.length) return
  runAgentTask(idle[Math.floor(Math.random() * idle.length)].id)
}
