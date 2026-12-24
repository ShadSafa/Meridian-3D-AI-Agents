// Partner commissions (off unless Settings turns it on). A card can name the partner who referred it and a
// commission rate; the commission is due once the client has paid. Pure: no store.
import { DAY } from './ceoWatch.js'

export const rateOf = (deal) => {
  const r = Number(String(deal.commissionRate ?? '').replace('%', '').trim())
  return r > 0 && r <= 100 ? r : 0
}
export const amountOf = (deal) => Math.round((Number(deal.value) || 0) * rateOf(deal)) / 100
export const partnerOf = (deal) => String(deal.partner ?? '').trim()

// One row per card that came through a partner. status:
//   missing  no rate yet (flagged before the sale is won)
//   open     the sale is still in progress; the amount is what it would be
//   hold     won, client has not paid yet
//   due      client paid, commission not paid (late once it is older than `days`)
//   paid     commission paid
export function commissionRows({ deals, isOpen, isSalesWon, collectedAt, now, days = 14 }) {
  return deals
    .filter((d) => partnerOf(d))
    .map((d) => {
      const amount = amountOf(d)
      const collected = isSalesWon(d.stage) ? collectedAt(d) : 0
      const status = d.commissionPaidAt ? 'paid' : !rateOf(d) ? (isOpen(d.stage) || isSalesWon(d.stage) ? 'missing' : 'none') : isOpen(d.stage) ? 'open' : isSalesWon(d.stage) ? (collected ? 'due' : 'hold') : 'none'
      return { deal: d, partner: partnerOf(d), amount, status, since: collected || 0, late: status === 'due' && now - collected > days * DAY }
    })
    .filter((r) => r.status !== 'none')
}

export function partnerTotals(rows) {
  const by = new Map()
  for (const r of rows) {
    const t = by.get(r.partner) ?? { partner: r.partner, cards: 0, open: 0, hold: 0, due: 0, paid: 0, missing: 0 }
    t.cards++
    if (r.status === 'missing') t.missing++
    else t[r.status] += r.amount
    by.set(r.partner, t)
  }
  return [...by.values()].sort((a, b) => b.due - a.due || b.hold - a.hold || a.partner.localeCompare(b.partner))
}
