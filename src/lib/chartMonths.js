// Money by month for the wall chart: what was proposed and what was collected. Plain data code, so it can be tested.
// Months are counted back from now: 0 is this month, 11 is eleven months ago.

export const monthsBack = (at, now = new Date()) => {
  const d = new Date(at)
  return Math.max(0, (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth()))
}

// When a card reached its current step.
export const reachedAt = (d) => [...(d.history ?? [])].reverse().find((h) => h.kind === 'stage' && h.to === d.stage)?.at ?? d.updatedAt

const add = (out, at, amount, now) => {
  if (!(amount > 0) || !at) return
  const d = new Date(at)
  const back = (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth())
  if (back >= 0 && back <= 11) out[back] = (out[back] ?? 0) + amount
}

// Fees on invoices (or other cards) that reached their pipeline's paid step, in the month they got there.
// `isCollected(deal)` says whether a card counts.
export function collectedByMonth(deals, isCollected, now = new Date()) {
  const out = {}
  for (const d of deals) if (isCollected(d)) add(out, reachedAt(d), Number(d.value), now)
  return out
}

// Fees quoted on proposals, in the month the card was opened. A card opened from another counted card is the same
// fee, so it is not counted twice. `isProposal(deal)` says whether a card is a proposal that counts.
export function proposedByMonth(deals, isProposal, now = new Date()) {
  const counted = new Set(deals.filter(isProposal).map((d) => d.id))
  const out = {}
  for (const d of deals) if (counted.has(d.id) && !counted.has(d.linkedFrom)) add(out, d.createdAt, Number(d.value), now)
  return out
}

// {0: n, 3: m} to twelve values, oldest first.
export const toSeries = (byBack) => Array.from({ length: 12 }, (_, i) => byBack[11 - i] ?? 0)

// Money recorded against attendees (fees paid in), in the month it was paid. Only credited payments.
export function paymentsByMonth(deals, now = new Date()) {
  const out = {}
  for (const d of deals) for (const a of d.attendees ?? []) for (const p of a.payments ?? []) if (p.credited !== false) add(out, p.at, Number(p.amount), now)
  return out
}
