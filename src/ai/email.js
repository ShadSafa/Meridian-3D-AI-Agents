import { companyOf, emailOf, stageOf } from '../data/crm'
import { PACK, cap, fill } from '../pack'
import { fmtMetric } from '../lib/stats'
import { findMember, getState, nextId, pushActivity, setState, updateMember } from '../store'
import { attendeeSummary } from '../lib/attendees'
import { online } from './nova'
import { agentStyle } from './skills'
import { llmChat } from './provider'
import { bumpKpis } from '../kpis'

// Email goals, subjects and offline fallbacks come from the office pack
// (stages[].email), so each vertical writes in its own voice.
function fallback(rep, deal, first) {
  const email = stageOf(deal.stage)?.email
  const vars = { company: deal.company, title: deal.title, titleLower: deal.title.toLowerCase(), value: fmtMetric(deal.value), first, sign: `Best,\n${rep?.name ?? 'The team'}` }
  return { subject: fill(email?.subject ?? 'Following up', vars), body: fill(email?.body ?? 'Hi {first},\n\nJust following up.\n\n{sign}', vars) }
}

function parse(text) {
  const clean = text.replace(/\r/g, '').trim()
  const match = clean.match(/^\**\s*subject\s*:\**\s*(.+)$/im)
  const subject = match ? match[1].replace(/\*+/g, '').trim() : ''
  const body = (match ? clean.slice(clean.indexOf(match[0]) + match[0].length) : clean).trim()
  return { subject, body }
}

async function generate(deal, rep) {
  const first = (deal.contact || companyOf(deal.company).contact)?.split(' ')[0] || 'there'
  if (online()) {
    try {
      const msg = await llmChat({
        priority: 2,
        options: { temperature: rep?.temperature ?? 0.7, num_predict: 360 },
        model: rep?.model || undefined,
        meta: { agent: 'rep', who: rep?.name, job: 'email', task: `${deal.company}: ${deal.title}`, activity: `Drafting an email (${stageOf(deal.stage)?.label ?? deal.stage})` },
        messages: [
          {
            role: 'system',
            content: `You are ${rep?.name ?? `a ${PACK.terms.worker}`}, ${rep?.role ?? PACK.defaultRole} at ${getState().settings.brand}. You write short, warm, professional emails to ${PACK.terms.client}s. Output only the email: a 'Subject:' line, a blank line, then the body with greeting and sign-off. Under 140 words. No placeholders in square brackets. ${rep ? agentStyle(rep, `email ${deal.stage} ${stageOf(deal.stage)?.email?.goal ?? ''} ${deal.title}`) : ''}`,
          },
          {
            role: 'user',
            content: `Write ${stageOf(deal.stage)?.email?.goal ?? 'a short follow-up email'} to ${first} at ${deal.company}. ${cap(PACK.terms.item)}: ${deal.title}, ${fmtMetric(deal.value)}, stage ${deal.stage}. ${PACK.attendees && deal.attendees?.length ? `Attendees: ${attendeeSummary(deal, fmtMetric)} ` : ''}Mention one concrete benefit for ${deal.company}. Sign off as ${rep?.signature?.trim() || rep?.name || 'the team'}.`,
          },
        ],
      })
      const email = parse(msg.content ?? '')
      if (email.subject && email.body.length > 40) return email
    } catch {
      // fall back to the template below
    }
  }
  return fallback(rep, deal, first)
}

// Has the deal owner write a full email for a deal. With `open` the email
// window shows it straight away; `quiet` leaves the rep's 3D status alone.
export async function draftEmail(dealId, { open = true, quiet = false } = {}) {
  const deal = getState().deals.find((d) => d.id === dealId)
  if (!deal) return null
  const rep = findMember(deal.ownerId)
  const company = companyOf(deal.company)
  const id = nextId()
  const entry = {
    id,
    dealId,
    repId: rep?.id,
    company: deal.company,
    contact: deal.contact || company.contact || '',
    to: deal.email || emailOf(deal.company),
    stage: deal.stage,
    subject: '',
    body: '',
    status: 'writing',
    at: Date.now(),
  }
  setState((s) => ({ emails: [entry, ...s.emails].slice(0, 100), ...(open ? { emailOpen: id } : {}) }))
  if (rep && !quiet) updateMember(rep.id, { working: { label: 'Writing email…', dealId } })

  const { subject, body } = await generate(deal, rep)
  setState((s) => ({ emails: s.emails.map((e) => (e.id === id ? { ...e, subject, body, status: 'draft' } : e)) }))
  pushActivity({ type: 'email', dealId, memberId: rep?.id, color: rep?.color, text: `${rep?.name ?? 'A rep'} drafted an email to ${deal.company}`, detail: subject })
  if (rep) bumpKpis(rep.id, 'emails', 1)
  if (rep && !quiet) {
    updateMember(rep.id, { working: null, bubble: `✉ ${subject}` })
    setTimeout(() => updateMember(rep.id, { bubble: null }), 5000)
  }
  return { id, subject, body }
}

// The mail buttons open the latest email for a card, and only write one (an AI call) when there is none yet.
// Writing another is a deliberate choice: "Write another" on the card, or "Rewrite" inside the email.
export function openEmail(dealId) {
  const latest = getState().emails.find((e) => e.dealId === dealId)
  if (latest) {
    setState({ emailOpen: latest.id })
    return Promise.resolve({ id: latest.id, subject: latest.subject, body: latest.body })
  }
  return draftEmail(dealId)
}

export async function regenerateEmail(id) {
  const email = getState().emails.find((e) => e.id === id)
  const deal = email && getState().deals.find((d) => d.id === email.dealId)
  if (!deal) return
  updateEmail(id, { status: 'writing' })
  const { subject, body } = await generate(deal, findMember(deal.ownerId))
  updateEmail(id, { subject, body, status: 'draft' })
}

export function updateEmail(id, patch) {
  setState((s) => ({ emails: s.emails.map((e) => (e.id === id ? { ...e, ...patch } : e)) }))
}

const enc = encodeURIComponent

export const composeLinks = (e) => ({
  gmail: `https://mail.google.com/mail/?view=cm&fs=1&to=${enc(e.to)}&su=${enc(e.subject)}&body=${enc(e.body)}`,
  outlook: `https://outlook.office.com/mail/deeplink/compose?to=${enc(e.to)}&subject=${enc(e.subject)}&body=${enc(e.body)}`,
  mailto: `mailto:${e.to}?subject=${enc(e.subject)}&body=${enc(e.body)}`,
})
