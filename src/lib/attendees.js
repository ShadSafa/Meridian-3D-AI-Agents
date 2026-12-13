// Pure helpers for per-attendee RSVP and payment tracking (no store access, so
// they are easy to test). An attendee looks like:
//   { id, name, email, phone, rsvp: 'invited'|'yes'|'maybe'|'no', fee, waived,
//     payments: [{ at, amount, method }], invitedAt, repliedAt }

export const RSVPS = ['invited', 'yes', 'maybe', 'no']
export const RSVP_LABEL = { invited: 'No reply', yes: 'Confirmed', maybe: 'Maybe', no: 'Declined' }

export const paidOf = (a) => (a.payments ?? []).reduce((s, p) => s + (Number(p.amount) || 0), 0)
export const dueOf = (a) => (a.waived || a.rsvp === 'no' ? 0 : Math.max(0, Number(a.fee) || 0))

// 'none' = nothing owed, 'unpaid' | 'partial' | 'paid'
export function payState(a) {
  const due = dueOf(a)
  const paid = paidOf(a)
  if (due === 0 && paid === 0) return 'none'
  if (paid >= due) return 'paid'
  return paid > 0 ? 'partial' : 'unpaid'
}

export function attendeeStats(deal) {
  const list = deal.attendees ?? []
  const count = (r) => list.filter((a) => a.rsvp === r).length
  const expected = list.reduce((s, a) => s + dueOf(a), 0)
  const collected = list.reduce((s, a) => s + Math.min(paidOf(a), Math.max(dueOf(a), paidOf(a))), 0)
  const states = list.map(payState)
  return {
    total: list.length,
    yes: count('yes'),
    maybe: count('maybe'),
    no: count('no'),
    pending: count('invited'),
    expected,
    collected,
    outstanding: Math.max(0, expected - collected),
    paidCount: states.filter((s) => s === 'paid').length,
    unpaidCount: states.filter((s) => s === 'unpaid' || s === 'partial').length,
    seats: Number(deal.seats) || 0,
    full: Number(deal.seats) > 0 && count('yes') >= Number(deal.seats),
  }
}

// One short line for agent prompts and emails; '' when nobody is registered yet.
export function attendeeSummary(deal, fmt = String) {
  const s = attendeeStats(deal)
  if (!s.total) return ''
  const seats = s.seats ? ` of ${s.seats} seats` : ''
  return `${s.total} invited: ${s.yes} confirmed${seats}, ${s.maybe} maybe, ${s.no} declined, ${s.pending} no reply. Fees: ${fmt(s.collected)} collected of ${fmt(s.expected)} (${fmt(s.outstanding)} outstanding, ${s.unpaidCount} attendee${s.unpaidCount === 1 ? '' : 's'} to chase).`
}

// Turns pasted lines into attendees. Accepts "Name, email, phone", "Name <email>",
// or just an email address (the name is taken from it). Duplicate emails are skipped.
export function parseAttendees(text, existing = []) {
  const seen = new Set(existing.map((a) => (a.email ?? '').toLowerCase()).filter(Boolean))
  const out = []
  for (const raw of String(text).split(/\n|;/)) {
    const line = raw.trim()
    if (!line) continue
    const email = line.match(/[^\s<>,;]+@[^\s<>,;]+\.[^\s<>,;]+/)?.[0] ?? ''
    const rest = line.replace(email, '').replace(/[<>]/g, '')
    const parts = rest.split(/[,\t]/).map((p) => p.trim()).filter(Boolean)
    const phone = parts.find((p) => /^[+\d][\d\s()-]{6,}$/.test(p)) ?? ''
    let name = parts.find((p) => p !== phone) ?? ''
    if (!name && email) name = email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
    if (!name) continue
    const key = email.toLowerCase()
    if (key && seen.has(key)) continue
    if (key) seen.add(key)
    out.push({ name, email, phone })
  }
  return out
}

const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
export function attendeesCsv(deal) {
  const rows = [['Name', 'Email', 'Phone', 'RSVP', 'Fee', 'Paid', 'Balance', 'Payment status']]
  for (const a of deal.attendees ?? []) rows.push([a.name, a.email, a.phone, RSVP_LABEL[a.rsvp], dueOf(a), paidOf(a), Math.max(0, dueOf(a) - paidOf(a)), payState(a)])
  return rows.map((r) => r.map(q).join(',')).join('\n')
}

// Money actually received on a deal: attendee payments.
export const collectedOf = (deal) => (deal.attendees ?? []).reduce((sum, a) => sum + paidOf(a), 0)

// What a deal has really brought in. Offices that track attendees
// (`byAttendees`) count payments on deals that have attendees, whatever the stage;
// everything else counts its value once won.
export function realizedOf(deal, wonStage, byAttendees) {
  if (byAttendees && (deal.attendees?.length ?? 0) > 0) return collectedOf(deal)
  return deal.stage === wonStage ? deal.value : 0
}

// Still to collect on a deal that tracks attendees (0 for other deals).
export const owedOf = (deal) => ((deal.attendees?.length ?? 0) > 0 ? attendeeStats(deal).outstanding : 0)
