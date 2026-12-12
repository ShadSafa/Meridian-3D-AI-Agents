import { companyOf, emailOf } from '../data/crm'
import { fmtMoney } from '../lib/stats'
import { findMember, getState, nextId, pushActivity, setState, updateMember } from '../store'
import { online } from './nova'
import { ollamaChat } from './ollama'

// What the email should achieve at each pipeline stage.
const GOALS = {
  Lead: 'a friendly first-touch email introducing yourself and asking for a 15-minute discovery call',
  Qualified: 'an email sharing a short proposal summary with the price and a timeline, asking for their feedback',
  Proposal: 'a follow-up email checking whether they reviewed the proposal and offering a quick walkthrough call',
  Negotiation: 'a closing email aiming to get the contract signed this week, with one clear next step (a 15-minute call or sending the contract)',
  Won: 'a thank-you email welcoming them as a customer and outlining the onboarding next steps',
  Lost: 'a gracious email thanking them for their time and leaving the door open for the future',
}

function fallback(rep, deal, first) {
  const value = fmtMoney(deal.value)
  const sign = `Best,\n${rep?.name ?? 'The team'}`
  const bodies = {
    Lead: `Hi ${first},\n\nI noticed ${deal.company} is exploring ${deal.title.toLowerCase()}. We help teams like yours get it live quickly and without disruption.\n\nWould you be open to a 15-minute call this week to see if it's a fit?\n\n${sign}`,
    Qualified: `Hi ${first},\n\nThanks for the great conversation. Here's a quick summary: ${deal.title} for ${deal.company} at ${value}, live within two weeks, onboarding included.\n\nI'd love your thoughts before I send the full proposal.\n\n${sign}`,
    Proposal: `Hi ${first},\n\nJust checking in on the ${deal.title} proposal. Did you get a chance to review it? I'm happy to walk you through it in a quick 15-minute call.\n\n${sign}`,
    Negotiation: `Hi ${first},\n\nWe're very close on ${deal.title}. If we sign this week we can lock in ${value} and start right away.\n\nShall I send the contract over, or would a 15-minute call help first?\n\n${sign}`,
    Won: `Hi ${first},\n\nWelcome aboard! Thank you for choosing us for ${deal.title}. I'll send the onboarding plan and set up our kickoff call this week.\n\n${sign}`,
    Lost: `Hi ${first},\n\nThank you for considering us for ${deal.title}. If anything changes, I'd be glad to help in the future.\n\n${sign}`,
  }
  const subjects = {
    Lead: `Quick idea for ${deal.company}`,
    Qualified: `${deal.title}: proposal summary`,
    Proposal: `Following up on the ${deal.title} proposal`,
    Negotiation: `Next steps for ${deal.title}`,
    Won: `Welcome aboard, ${deal.company}!`,
    Lost: `Thank you, ${first}`,
  }
  return { subject: subjects[deal.stage], body: bodies[deal.stage] }
}

function parse(text) {
  const clean = text.replace(/\r/g, '').trim()
  const match = clean.match(/^\**\s*subject\s*:\**\s*(.+)$/im)
  const subject = match ? match[1].replace(/\*+/g, '').trim() : ''
  const body = (match ? clean.slice(clean.indexOf(match[0]) + match[0].length) : clean).trim()
  return { subject, body }
}

async function generate(deal, rep) {
  const first = companyOf(deal.company).contact?.split(' ')[0] || 'there'
  if (online()) {
    try {
      const msg = await ollamaChat({
        model: getState().ai.model,
        priority: 2,
        options: { temperature: 0.7, num_predict: 360 },
        messages: [
          {
            role: 'system',
            content: `You are ${rep?.name ?? 'a sales rep'}, ${rep?.role ?? 'Sales Rep'} at ${getState().settings.brand}. You write short, warm, professional sales emails. Output only the email: a 'Subject:' line, a blank line, then the body with greeting and sign-off. Under 140 words. No placeholders in square brackets.`,
          },
          {
            role: 'user',
            content: `Write ${GOALS[deal.stage]} to ${first} at ${deal.company}. Deal: ${deal.title}, ${fmtMoney(deal.value)}, stage ${deal.stage}. Mention one concrete benefit for ${deal.company}. Sign off as ${rep?.name ?? 'the team'}.`,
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
    contact: company.contact || '',
    to: emailOf(deal.company),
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
  if (rep && !quiet) {
    updateMember(rep.id, { working: null, bubble: `✉ ${subject}` })
    setTimeout(() => updateMember(rep.id, { bubble: null }), 5000)
  }
  return { id, subject, body }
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
