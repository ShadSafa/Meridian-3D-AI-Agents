import { FLOOR_SEATS } from '../config'
import { moveDeal } from '../crm'
import { OPEN_STAGES, companyOf } from '../data/crm'
import { fmtMoney } from '../lib/stats'
import { walking } from '../scene/nav'
import { findMember, getState, nextId, setState, toast, updateMember } from '../store'
import { draftEmail } from './email'
import { PERSONA, llm, online, readTime, sleep } from './nova'

const contactOf = (deal) => companyOf(deal.company).contact?.split(' ')[0] || 'there'

// What a rep does with a deal at each stage, and where a success moves it.
const JOBS = {
  Lead: {
    title: 'Qualifying lead',
    next: 'Qualified',
    prompt: (d) => `A new lead: ${d.company} is interested in "${d.title}" worth ${fmtMoney(d.value)}. In ONE short sentence (max 22 words) say if it's worth pursuing and your next step.`,
    fallback: (d) => `${d.company} fits our ideal customer for ${d.title}. Booking a discovery call this week.`,
  },
  Qualified: {
    title: 'Writing proposal',
    next: 'Proposal',
    prompt: (d) => `Write the ONE-sentence summary of your proposal to ${d.company} for "${d.title}" at ${fmtMoney(d.value)} (max 25 words).`,
    fallback: (d) => `Proposal for ${d.company}: ${d.title} at ${fmtMoney(d.value)}, live in two weeks with onboarding included.`,
  },
  Proposal: {
    title: 'Following up',
    next: 'Negotiation',
    prompt: (d) => `Write a short, friendly follow-up email line to ${contactOf(d)} at ${d.company} about the "${d.title}" proposal (max 25 words).`,
    fallback: (d) => `Hi ${contactOf(d)}, did you get a chance to review the ${d.title} proposal? Happy to walk you through it this week.`,
  },
  Negotiation: {
    title: 'Closing deal',
    next: 'Won',
    prompt: (d) => `Write ONE confident closing line to ${d.company} to sign the "${d.title}" deal today (max 22 words).`,
    fallback: (d) => `We can lock in ${fmtMoney(d.value)} for ${d.title} if we sign this week. Shall I send the contract over?`,
  },
}

function pickDeal(rep, deals) {
  const mine = deals.filter((d) => d.ownerId === rep.id && OPEN_STAGES.includes(d.stage))
  mine.sort((a, b) => OPEN_STAGES.indexOf(b.stage) - OPEN_STAGES.indexOf(a.stage) || a.updatedAt - b.updatedAt)
  return mine[Math.floor(Math.random() * Math.min(2, mine.length))]
}

// One unit of real work: the rep reads a deal, the local model writes the
// message, and the CRM is updated (or the change waits for approval).
export async function runAgentTask(repId, dealId) {
  const rep = findMember(repId)
  if (!rep || rep.working) return false
  const deal = dealId ? getState().deals.find((d) => d.id === dealId) : pickDeal(rep, getState().deals)
  if (!deal || !OPEN_STAGES.includes(deal.stage)) return false
  const job = JOBS[deal.stage]
  updateMember(repId, { working: { label: `${job.title}…`, dealId: deal.id } })

  let text = null
  if (deal.stage === 'Proposal') {
    // A follow-up is a real email: draft it in full so it can be reviewed and sent.
    const email = await draftEmail(deal.id, { open: false, quiet: true })
    if (email) text = `✉ ${email.subject}: ${email.body.split('\n').find((l) => l.length > 30 && !/^(hi|hello|dear)\b/i.test(l)) ?? ''}`.trim()
  }
  if (!text && online()) {
    try {
      text = await llm(job.prompt(deal), { temperature: 0.8, num_predict: 70 }, `${PERSONA}\nYou are ${rep.name}, ${rep.role}. Reply with just the sentence, no quotes.`, { context: false, priority: 0 })
    } catch {
      text = null
    }
  }
  if (!text) {
    await sleep(2200)
    text = job.fallback(deal)
  }

  let to = job.next
  if (deal.stage === 'Negotiation') {
    const boost = Date.now() < rep.guidedUntil ? 0.15 : 0
    to = Math.random() < 0.5 + rep.skill * 0.15 + boost ? 'Won' : 'Lost'
  }
  if (deal.stage === 'Lead' && /\b(not worth|skip|unlikely|nurture|pass)\b/i.test(text)) to = null

  const entry = { id: nextId(), at: Date.now(), repId, dealId: deal.id, company: deal.company, title: job.title, text, from: deal.stage, to }
  updateMember(repId, { working: null, bubble: text.length > 170 ? `${text.slice(0, 167)}…` : text })
  setState((s) => ({
    agentLog: [entry, ...s.agentLog].slice(0, 40),
    deals: s.deals.map((d) => (d.id === deal.id ? { ...d, note: text } : d)),
  }))
  if (to) {
    if (getState().settings.agentMode === 'approve') {
      setState((s) => ({ approvals: [entry, ...s.approvals].slice(0, 20) }))
      toast({ tone: 'info', title: `${rep.name} needs your approval`, body: `${deal.company}: ${deal.stage} → ${to}` })
    } else moveDeal(deal.id, to, rep.name)
  }
  await sleep(readTime(text))
  updateMember(repId, { bubble: null })
  return true
}

export function approve(id, accept) {
  const item = getState().approvals.find((a) => a.id === id)
  if (!item) return
  setState((s) => ({ approvals: s.approvals.filter((a) => a.id !== id) }))
  if (accept) moveDeal(item.dealId, item.to, findMember(item.repId)?.name ?? 'rep')
}

const MAX_WORKING = 2

// Called on a timer: an idle rep picks up their next deal, with at most two
// reps working at once so the local model always has the next job ready.
export function agentTick() {
  const s = getState()
  if (s.settings.agentMode === 'off' || s.meeting) return
  if (s.members.filter((m) => m.working).length >= MAX_WORKING) return
  const idle = s.members
    .slice(0, FLOOR_SEATS)
    .filter((m) => !m.working && !m.bubble && !m.visiting && !m.coffee && !walking.has(m.id))
    .filter((m) => s.deals.some((d) => d.ownerId === m.id && OPEN_STAGES.includes(d.stage)))
  if (!idle.length) return
  runAgentTask(idle[Math.floor(Math.random() * idle.length)].id)
}
