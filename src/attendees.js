import { addHistory, creditOwner } from './crm'
import { fmtMetric } from './lib/stats'
import { parseAttendees } from './lib/attendees'
import { getState, setState, toast } from './store'

const uid = () => Math.random().toString(36).slice(2, 10)

// Per-attendee RSVP and payment tracking for a deal (a training, event or
// speech). Attendees live on the deal, so they save and sync with it.

const edit = (id, fn, text) =>
  setState((s) => ({
    deals: s.deals.map((d) => (d.id === id ? addHistory({ ...fn(d), updatedAt: Date.now() }, { kind: 'edit', text, by: 'You' }) : d)),
  }))

// Event details: seats, fee per seat, date, venue, RSVP deadline.
export function updateEvent(id, patch) {
  const next = { ...patch }
  for (const k of ['seats', 'seatFee']) if (k in next) next[k] = Math.max(0, Number(next[k]) || 0)
  edit(id, (d) => ({ ...d, ...next }), 'You updated the event details')
}

export function addAttendees(id, text) {
  const deal = getState().deals.find((d) => d.id === id)
  if (!deal) return 0
  const found = parseAttendees(text, deal.attendees)
  if (!found.length) return 0
  const now = Date.now()
  const added = found.map((p) => ({ id: uid(), ...p, rsvp: 'invited', fee: Number(deal.seatFee) || 0, waived: false, payments: [], invitedAt: now }))
  edit(id, (d) => ({ ...d, attendees: [...(d.attendees ?? []), ...added] }), `You added ${added.length} attendee${added.length === 1 ? '' : 's'}`)
  return added.length
}

const patchAttendee = (id, attId, fn, text) =>
  edit(id, (d) => ({ ...d, attendees: (d.attendees ?? []).map((a) => (a.id === attId ? fn(a) : a)) }), text)

const nameOf = (id, attId) => getState().deals.find((d) => d.id === id)?.attendees?.find((a) => a.id === attId)?.name ?? 'attendee'

export function setRsvp(id, attId, rsvp) {
  patchAttendee(id, attId, (a) => ({ ...a, rsvp, repliedAt: rsvp === 'invited' ? undefined : Date.now() }), `${nameOf(id, attId)} RSVP set to ${rsvp}`)
}

export function updateAttendee(id, attId, patch) {
  const next = { ...patch }
  if ('fee' in next) next.fee = Math.max(0, Number(next.fee) || 0)
  patchAttendee(id, attId, (a) => ({ ...a, ...next }), `You edited ${nameOf(id, attId)}`)
}

// A payment credits the proposal owner's "fees collected" figure, unless the
// proposal was already won and credited its full value (then it would count twice).
export function recordPayment(id, attId, amount, method = 'transfer') {
  const value = Number(amount)
  if (!(value > 0)) return
  const deal = getState().deals.find((d) => d.id === id)
  const name = nameOf(id, attId)
  const credited = !(deal?.winCredit > 0)
  patchAttendee(id, attId, (a) => ({ ...a, payments: [...(a.payments ?? []), { id: uid(), at: Date.now(), amount: value, method, credited }] }), `Payment of ${fmtMetric(value)} from ${name}`)
  if (credited && deal) creditOwner(deal.ownerId, value)
  toast({ tone: 'win', title: `Payment received`, body: `${name} · ${fmtMetric(value)}` })
}

export function removePayment(id, attId, payId) {
  const deal = getState().deals.find((d) => d.id === id)
  const pay = deal?.attendees?.find((a) => a.id === attId)?.payments?.find((p) => p.id === payId)
  if (pay && pay.credited !== false) creditOwner(deal.ownerId, -pay.amount)
  patchAttendee(id, attId, (a) => ({ ...a, payments: (a.payments ?? []).filter((p) => p.id !== payId) }), `Payment removed for ${nameOf(id, attId)}`)
}

export function removeAttendee(id, attId) {
  const deal = getState().deals.find((d) => d.id === id)
  const paid = (deal?.attendees?.find((a) => a.id === attId)?.payments ?? []).reduce((t, p) => (p.credited === false ? t : t + p.amount), 0)
  if (paid) creditOwner(deal.ownerId, -paid)
  const name = nameOf(id, attId)
  edit(id, (d) => ({ ...d, attendees: (d.attendees ?? []).filter((a) => a.id !== attId) }), `You removed ${name}`)
}

// Sets every attendee's fee to the per-seat fee (e.g. after changing it).
export function applySeatFee(id) {
  edit(id, (d) => ({ ...d, attendees: (d.attendees ?? []).map((a) => ({ ...a, fee: Number(d.seatFee) || 0 })) }), 'You applied the seat fee to all attendees')
}
