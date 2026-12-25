// Call logging and availability, as plain functions. A call is logged on a card: who made it, how long,
// what came of it and a note. A rep who is "on the call now" shows as busy until the time runs out.
// Nothing here dials anyone.
export const OUTCOMES = [
  ['connected', 'Spoke to them'],
  ['meeting', 'Meeting or proposal agreed'],
  ['follow-up', 'Call me back / follow up'],
  ['voicemail', 'Left a voicemail'],
  ['no-answer', 'No answer'],
  ['not-interested', 'Not interested'],
]
export const OUTCOME_LABEL = Object.fromEntries(OUTCOMES)
// These outcomes mean a person actually answered.
const ANSWERED = new Set(['connected', 'meeting', 'follow-up', 'not-interested'])
export const wasAnswered = (outcome) => ANSWERED.has(outcome)

const MAX_MINUTES = 120

export function makeCall({ id, at, by, minutes, outcome, note }) {
  const m = Math.round(Number(minutes))
  return {
    id,
    at,
    by,
    minutes: Math.min(MAX_MINUTES, Math.max(1, Number.isFinite(m) ? m : 5)),
    outcome: OUTCOME_LABEL[outcome] ? outcome : 'connected',
    note: String(note ?? '').trim(),
  }
}

// Busy until this time (0 when free).
export const busyUntil = (member) => Number(member?.callUntil) || 0
export const isOnCall = (member, now = Date.now()) => busyUntil(member) > now
export const minutesLeft = (member, now = Date.now()) => Math.max(0, Math.ceil((busyUntil(member) - now) / 60000))

// { on: [members on a call], free: [members at their desk] } for active members.
export function availability(members, now = Date.now()) {
  const active = members.filter((m) => m.active !== false)
  return { on: active.filter((m) => isOnCall(m, now)), free: active.filter((m) => !isOnCall(m, now)) }
}

// Every logged call in the window, newest first, with the card it belongs to.
export function callsSince(deals, since = 0) {
  return deals.flatMap((d) => (d.calls ?? []).filter((c) => c.at >= since).map((c) => ({ ...c, dealId: d.id, company: d.company }))).sort((a, b) => b.at - a.at)
}

// One row per member: calls made, answered, meetings agreed, minutes talked and the share that were answered.
export function callStats(deals, members, since = 0) {
  const all = callsSince(deals, since)
  return members
    .map((m) => {
      const mine = all.filter((c) => c.by === m.id)
      const answered = mine.filter((c) => wasAnswered(c.outcome)).length
      return { member: m, made: mine.length, answered, meetings: mine.filter((c) => c.outcome === 'meeting').length, minutes: mine.reduce((n, c) => n + c.minutes, 0), rate: mine.length ? Math.round((answered / mine.length) * 100) : 0 }
    })
    .filter((r) => r.made)
    .sort((a, b) => b.made - a.made)
}
