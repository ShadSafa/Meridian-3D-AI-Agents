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
export function briefing({ deals, approvals, now, stalled, lastSteps, wonStages, extra = [], label = (d) => d.company, money = (n) => `$${n}` }) {
  const since = now - DAY
  const items = []
  if (approvals.length) items.push({ tone: 'amber', text: `${approvals.length} thing${approvals.length === 1 ? '' : 's'} waiting for your approval.`, panel: 'workforce' })
  const waiting = deals.filter((d) => d.project && (d.project.status === 'waiting' || d.project.tasks?.some((t) => t.status === 'needs-input')))
  for (const d of waiting.slice(0, 3)) items.push({ tone: 'amber', text: `${label(d)} needs an answer from you before the plan can go on.`, dealId: d.id })
  const top = stalled.slice(0, 3)
  if (stalled.length) items.push({ tone: 'red', text: `${stalled.length} card${stalled.length === 1 ? ' is' : 's are'} stuck past ${stalled.length === 1 ? 'its' : 'their'} step's time.` })
  for (const x of top) items.push({ tone: 'red', text: `${label(x.deal)}: ${x.idle} days with no movement (${x.over + 1 > 1 ? `${x.over} over` : 'at the limit'}).`, dealId: x.deal.id })
  items.push(...extra)
  const closing = deals.filter((d) => lastSteps.includes(d.stage))
  if (closing.length) items.push({ tone: 'green', text: `${closing.length} sale${closing.length === 1 ? '' : 's'} at the last step, worth ${money(closing.reduce((n, d) => n + d.value, 0))}.` })
  const won = deals.filter((d) => (d.history ?? []).some((h) => h.kind === 'stage' && h.at > since && wonStages.includes(h.to)))
  if (won.length) items.push({ tone: 'green', text: `Won in the last day: ${won.map(label).join(', ')}.` })
  const fresh = deals.filter((d) => d.createdAt > since)
  if (fresh.length) items.push({ tone: 'blue', text: `${fresh.length} new card${fresh.length === 1 ? '' : 's'} in the last day.` })
  const urgent = approvals.length + waiting.length + stalled.length + extra.filter((x) => !x.info).length
  const headline = urgent ? `${urgent} thing${urgent === 1 ? '' : 's'} need${urgent === 1 ? 's' : ''} you today.` : 'Nothing is stuck and nothing is waiting for you.'
  return { headline, items }
}
