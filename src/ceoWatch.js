// What the head agent keeps an eye on: cards that sit too long, and the morning briefing.
// Pure: no store, no AI. The nudges and the panel are in src/ai/watch.js and the Overview.
export const DAY = 86400000

// "3 to 7 business days" -> 7, "24 to 48 hours" -> 2, "Ongoing" -> 0 (no limit written down).
export function slaDays(text) {
  const m = String(text ?? '').toLowerCase().match(/(\d+)(?:\s*(?:to|-|–)\s*(\d+))?\s*(hours?|business days?|days?|weeks?)/)
  if (!m) return 0
  const n = Number(m[2] ?? m[1])
  return /hour/.test(m[3]) ? Math.max(1, Math.ceil(n / 24)) : /week/.test(m[3]) ? n * 7 : n
}

// Open cards that have not moved for longer than their step allows (one day of grace), the worst first.
// A card was nudged lately (`ceoNudge`) is left alone, and so is a card whose plan is being worked on.
export function stalledCards({ deals, isOpen, slaOf, now, fallbackDays = 7, quietDays = 3 }) {
  return deals
    .filter((d) => isOpen(d.stage) && !(d.project && d.project.status === 'running') && !(d.ceoNudge && now - d.ceoNudge.at < quietDays * DAY))
    .map((d) => {
      const limit = (slaDays(slaOf(d.stage)) || fallbackDays) + 1
      const idle = Math.floor((now - (d.updatedAt ?? d.createdAt ?? now)) / DAY)
      return { deal: d, idle, limit, over: idle - limit }
    })
    .filter((x) => x.over >= 0)
    .sort((a, b) => b.over - a.over || b.deal.value - a.deal.value)
}

// The morning briefing as plain facts: { headline, items: [{ tone, text, dealId? }] }.
export function briefing({ deals, approvals, now, stalled, lastSteps, wonStages, extra = [], counts = () => true, label = (d) => d.company, money = (n) => `$${n}` }) {
  const since = now - DAY
  const items = []
  if (approvals.length) items.push({ tone: 'amber', text: `${approvals.length} thing${approvals.length === 1 ? '' : 's'} waiting for your approval.`, panel: 'workforce' })
  const waiting = deals.filter((d) => d.project && (d.project.status === 'waiting' || d.project.tasks?.some((t) => t.status === 'needs-input')))
  for (const d of waiting.slice(0, 3)) items.push({ tone: 'amber', text: `${label(d)} needs an answer from you before the plan can go on.`, dealId: d.id })
  const top = stalled.slice(0, 3)
  if (stalled.length) items.push({ tone: 'red', text: `${stalled.length} card${stalled.length === 1 ? ' is' : 's are'} stuck past ${stalled.length === 1 ? 'its' : 'their'} step's time.` })
  for (const x of top) items.push({ tone: 'red', text: `${label(x.deal)}: ${x.idle} days with no movement (${x.over + 1 > 1 ? `${x.over} over` : 'at the limit'}).`, dealId: x.deal.id })
  items.push(...extra)
  const closing = deals.filter((d) => lastSteps.includes(d.stage) && counts(d))
  if (closing.length) items.push({ tone: 'green', text: `${closing.length} sale${closing.length === 1 ? '' : 's'} at the last step, worth ${money(closing.reduce((n, d) => n + d.value, 0))}.` })
  const won = deals.filter((d) => counts(d) && (d.history ?? []).some((h) => h.kind === 'stage' && h.at > since && wonStages.includes(h.to)))
  if (won.length) items.push({ tone: 'green', text: `Won in the last day: ${won.map(label).join(', ')}.` })
  const fresh = deals.filter((d) => d.createdAt > since)
  if (fresh.length) items.push({ tone: 'blue', text: `${fresh.length} new card${fresh.length === 1 ? '' : 's'} in the last day.` })
  const urgent = approvals.length + waiting.length + stalled.length + extra.filter((x) => !x.info).length
  const headline = urgent ? `${urgent} thing${urgent === 1 ? '' : 's'} need${urgent === 1 ? 's' : ''} you today.` : 'Nothing is stuck and nothing is waiting for you.'
  return { headline, items }
}

// ---- the same sale entered twice ----
// A client name compared loosely: case, punctuation and a trailing "group/ltd/llc..." do not matter.
export const clientKey = (name) =>
  String(name ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !['group', 'co', 'company', 'ltd', 'llc', 'inc', 'the'].includes(w))
    .join('')

// The existing sale card (not a card another card opened, not lost) for this client at this amount, if any.
export function sameSale(deals, { client, budget, stages }) {
  const key = clientKey(client)
  if (!key) return undefined
  return deals.find((d) => !d.linkedFrom && stages.includes(d.stage) && clientKey(d.company) === key && Number(d.value) === Number(budget || 0))
}

// Groups of two or more sale cards for the same client and amount, e.g. an order given twice: [[card, card], ...].
export function duplicateSales(deals, stages) {
  const groups = new Map()
  for (const d of deals) {
    if (d.linkedFrom || !stages.includes(d.stage) || !(Number(d.value) > 0)) continue
    const k = `${clientKey(d.company)}|${Number(d.value)}`
    groups.set(k, [...(groups.get(k) ?? []), d])
  }
  return [...groups.values()].filter((g) => g.length > 1 && clientKey(g[0].company))
}
