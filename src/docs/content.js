import { llm, online } from '../ai/nova'
import { companyOf, emailOf, stageOf } from '../data/crm'
import { attendeeStats, attendeesCsv, dueOf, paidOf, payState, RSVP_LABEL } from '../lib/attendees'
import { fmtMetric } from '../lib/stats'
import { PACK } from '../pack'
import { getState } from '../store'

// A document is a plain spec, independent of the file format:
//   { title, subtitle, meta: [[label, value]], sections: [{ heading, paragraphs?, bullets?, table?: { head, rows, money? } }] }
// The renderers (render.js) turn the same spec into PDF, PPTX, DOCX or XLSX.

export const FORMATS = { pdf: 'PDF', pptx: 'PowerPoint', xlsx: 'Excel', docx: 'Word' }
export const EXT = { pdf: 'pdf', pptx: 'pptx', xlsx: 'xlsx', docx: 'docx' }
export const MIME = {
  pdf: 'application/pdf',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
}

// What can be made, and in which formats (first is the default).
export const KINDS = {
  proposal: { label: 'Proposal', formats: ['pptx', 'docx', 'pdf'] },
  invitation: { label: 'Invitation', formats: ['pdf', 'docx'] },
  attendees: { label: 'Attendee list', formats: ['xlsx', 'pdf'] },
  statement: { label: 'Fee statement', formats: ['pdf', 'xlsx'] },
  summary: { label: 'Status report', formats: ['docx', 'pdf'] },
}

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
async function write(prompt, fallback, owner) {
  if (!online()) return fallback
  try {
    const text = await llm(prompt, { temperature: owner?.temperature ?? 0.6, num_predict: 140 }, undefined, { context: false, priority: 2, model: owner?.model || undefined })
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
    async proposal() {
      const intro = await write(
        `Write ONE warm, direct paragraph (max 70 words, no markdown) introducing a proposal from ${brand} to ${f.company} for "${deal.title}". Plain language, no jargon.`,
        `Thank you for the opportunity to support ${f.company}. This proposal sets out how ${brand} would deliver "${deal.title}": a practical, tailored programme built around your people, your goals and your local context.`,
        owner,
      )
      return {
        title: deal.title,
        subtitle: `Proposal for ${f.company}`,
        meta: [['Prepared for', f.contact ? `${f.contact}, ${f.company}` : f.company], ['Prepared by', sign.join(', ')], ['Date', stamp()], ['Reference', deal.id]],
        sections: [
          { heading: 'Introduction', paragraphs: [intro] },
          { heading: 'Objectives', bullets: ['Build the skills your team needs to apply immediately at work', 'Use real examples and exercises from your own context', 'Leave participants with tools, templates and a clear action plan', 'Measure results with feedback and follow-up'] },
          { heading: 'Programme and format', table: { head: ['Item', 'Detail'], rows: details } },
          { heading: 'Investment', table: { head: ['Item', 'Amount'], rows: [[deal.title, deal.value], ...(deal.seatFee ? [['Fee per attendee', Number(deal.seatFee)]] : [])], money: [1] }, paragraphs: ['Fees are quoted before tax. Payment terms: as agreed on acceptance.'] },
          { heading: 'Next steps', bullets: ['Confirm the proposal and preferred dates', `Share the attendee list and any objectives you want emphasised`, `${brand} confirms the trainer, venue and materials`, 'Invitations go out and replies are tracked'] },
        ],
      }
    },

    async invitation() {
      return {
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
      return {
        title: `Fee statement: ${deal.title}`,
        subtitle: f.company,
        meta: [['Reference', deal.id], ['Statement date', stamp()], ['Issued by', brand]],
        sections: [
          { heading: 'Summary', table: { head: ['Measure', 'Amount'], rows: [['Fees due', s.expected], ['Received', s.collected], ['Outstanding', s.outstanding]], money: [1] } },
          { heading: 'By attendee', table: { head: ['Attendee', 'Fee', 'Paid', 'Balance', 'Status'], rows: rows.length ? rows : [['No fees recorded yet', 0, 0, 0, '']], money: [1, 2, 3] } },
          { heading: 'Payment', paragraphs: ['Please pay the outstanding balance by bank transfer or card, quoting the reference above. Contact us if your finance team needs a purchase order or tax details.'] },
        ],
      }
    },

    async summary() {
      const history = (deal.history ?? []).slice(-8).reverse().map((h) => [new Date(h.at).toLocaleDateString(), h.kind === 'stage' ? `Moved to ${h.to}` : h.text || h.title || 'Update', h.by ?? ''])
      return {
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

export async function buildSpec(kind, deal, owner) {
  const make = builders(deal, owner)[kind]
  if (!make) throw new Error(`Unknown document type: ${kind}`)
  return make()
}

// The rep revises a document after the boss's remarks. With the AI online it
// rewrites the spec; otherwise the remarks are added as a clearly marked section.
export async function reviseSpec(spec, remarks, owner) {
  if (online()) {
    try {
      const plain = { ...spec }
      delete plain.csv
      const text = await llm(
        `Here is a document as JSON:\n${JSON.stringify(plain).slice(0, 6000)}\n\nThe boss asks for these corrections:\n${remarks.map((r, i) => `${i + 1}. ${r}`).join('\n')}\n\nReturn ONLY the full corrected document as JSON in exactly the same shape. Keep everything the boss did not mention.`,
        { temperature: 0.2, num_predict: 1800 },
        undefined,
        { context: false, priority: 2, model: owner?.model || undefined },
      )
      const json = JSON.parse(String(text).match(/\{[\s\S]*\}/)?.[0] ?? '')
      if (json && typeof json.title === 'string' && Array.isArray(json.sections) && json.sections.length) return { ...spec, ...json, csv: spec.csv }
    } catch {
      // use the fallback below
    }
  }
  return { ...spec, sections: [...spec.sections, { heading: 'Revisions requested', bullets: remarks }] }
}
