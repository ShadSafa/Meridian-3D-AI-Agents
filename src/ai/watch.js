// The head agent's watch: cards that sit too long get a nudge, and the morning briefing is built from live data.
// Nothing here is sent outside. A nudge is a note on the card, a line in the activity feed and a hint the
// owner's next AI turn reads.
import { addDealNote, addHistory, fixChildCredits, recountSales } from '../crm'
import { SALES_OPEN, SALES_PIPELINES, SALES_WON, STAGE_LABEL, isOpen, stageOf } from '../data/crm'
import { availability, isOnCall, minutesLeft } from '../calls'
import { briefing, duplicateSales, stalledCards } from '../ceoWatch'
import { commissionsOn, liveCommissionRows } from '../commissionsLive'
import { fmtMetricShort, holdersOf } from '../lib/stats'
import { PACK } from '../pack'
import { findMember, getState, pushActivity, setState } from '../store'

const EVERY = 10 * 60_000
const MAX_PER_SWEEP = 3
let lastSweep = 0

export const stalledNow = (s = getState(), now = Date.now()) => stalledCards({ deals: s.deals, isOpen, slaOf: (stage) => stageOf(stage)?.sla ?? '', now })

// Called on the agent timer: every ten minutes, nudge the worst few stuck cards (each card at most once every three days).
export function watchTick(force = false) {
  const now = Date.now()
  if (!force && now - lastSweep < EVERY) return
  lastSweep = now
  fixChildCredits()
  // Once, in a real (not demo) office: bring each rep's total back in line with the cards that exist.
  if (!getState().settings.demo && !getState().settings.salesRecounted) recountSales()
  if (commissionsOn()) commissionSweep(now)
  // Someone on a call is not interrupted: their cards wait for the next sweep.
  const free = stalledNow(getState(), now).filter((x) => !isOnCall(findMember(x.deal.ownerId), now))
  for (const { deal, idle } of free.slice(0, MAX_PER_SWEEP)) {
    const label = STAGE_LABEL[deal.stage] ?? deal.stage
    const sla = stageOf(deal.stage)?.sla
    const text = `This card has sat ${idle} days at "${label}"${sla && !/ongoing/i.test(sla) ? ` (usual: ${sla})` : ''}. What is stopping it? Move it on, or say what you need.`
    setState((s) => ({ deals: s.deals.map((d) => (d.id === deal.id ? addHistory({ ...d, ceoNudge: { at: now, idle, text } }, { kind: 'edit', text: `${PACK.head.name} flagged it: ${idle} days at ${label}`, by: PACK.head.name }) : d)) }))
    addDealNote(deal.id, `${PACK.head.name}: ${text}`)
    const owner = findMember(deal.ownerId)
    pushActivity({ type: 'new', dealId: deal.id, memberId: deal.ownerId, color: owner?.color, text: `${PACK.head.name} flagged ${deal.company} to ${owner?.name ?? 'its owner'}: ${idle} days at ${label}` })
  }
}

// Partner commissions (only when turned on in Settings): a sale from a partner with no rate, or a commission still unpaid
// after the client paid. Each card is flagged at most once every three days, with a note and an activity line.
const commissionIssues = (s, now) => liveCommissionRows(s, now).filter((r) => r.status === 'missing' || r.late)

function commissionSweep(now) {
  for (const r of commissionIssues(getState(), now).filter((x) => !x.deal.commissionNudge || now - x.deal.commissionNudge.at > 3 * 86400_000).slice(0, 2)) {
    const text = r.status === 'missing' ? `${r.partner} referred this sale but no commission rate is set. Add the rate before it is won.` : `The client paid ${Math.floor((now - r.since) / 86400_000)} days ago and ${r.partner}'s commission (${fmtMetricShort(r.amount)}) is still unpaid.`
    setState((s) => ({ deals: s.deals.map((d) => (d.id === r.deal.id ? { ...d, commissionNudge: { at: now, text } } : d)) }))
    addDealNote(r.deal.id, `${PACK.head.name}: ${text}`)
    const owner = findMember(r.deal.ownerId)
    pushActivity({ type: 'new', dealId: r.deal.id, memberId: r.deal.ownerId, color: owner?.color, text: `${PACK.head.name} flagged ${r.deal.company}: ${text}` })
  }
}

// Who is on a call right now, for the briefing and the head's answers. Empty when nobody is.
export function whoIsOnCall(s = getState(), now = Date.now()) {
  const { on, free } = availability(s.members, now)
  if (!on.length) return []
  return [{ tone: 'blue', info: true, text: `On a call now: ${on.map((m) => `${m.name} (${minutesLeft(m, now)} min left)`).join(', ')}. ${free.length} free.` }]
}

// Two or more sale cards for the same client and amount: probably one order entered twice, and the totals count both.
const duplicateItems = (s) =>
  duplicateSales(s.deals, [...SALES_OPEN, ...SALES_WON]).slice(0, 3).map((g) => ({ tone: 'amber', dealId: g[0].id, text: `${g[0].company} has ${g.length} sale cards for ${fmtMetricShort(g[0].value)} (${g.map((d) => d.id).join(', ')}). If it is one deal, delete the extras: the totals count each card.` }))

export function morningBriefing(s = getState(), now = Date.now()) {
  return briefing({
    deals: s.deals,
    approvals: s.approvals,
    now,
    stalled: stalledNow(s, now),
    extra: [...whoIsOnCall(s, now), ...duplicateItems(s), ...commissionIssues(s, now).slice(0, 3).map((r) => ({ tone: 'amber', dealId: r.deal.id, text: r.status === 'missing' ? `${r.deal.company}: partner ${r.partner} has no commission rate yet.` : `${r.deal.company}: ${r.partner}'s commission (${fmtMetricShort(r.amount)}) is still unpaid.` }))],
    lastSteps: SALES_PIPELINES.map((p) => p.open.at(-1)),
    wonStages: SALES_WON,
    counts: (d) => holdersOf(s.deals).holders.has(d.id),
    label: (d) => d.company,
    money: fmtMetricShort,
  })
}

// The briefing as chat text.
export function briefingText(s = getState()) {
  const b = morningBriefing(s)
  return `${b.headline}\n${b.items.map((i) => `• ${i.text}`).join('\n')}`.trim()
}

