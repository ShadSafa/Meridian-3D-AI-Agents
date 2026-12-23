// The head agent's watch: cards that sit too long get a nudge, and the morning briefing is built from live data.
// Nothing here is sent outside. A nudge is a note on the card, a line in the activity feed and a hint the
// owner's next AI turn reads.
import { addDealNote, addHistory } from '../crm'
import { SALES_PIPELINES, SALES_WON, STAGE_LABEL, isOpen, stageOf } from '../data/crm'
import { briefing, stalledCards } from '../ceoWatch'
import { fmtMetricShort } from '../lib/stats'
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
  for (const { deal, idle } of stalledNow(getState(), now).slice(0, MAX_PER_SWEEP)) {
    const label = STAGE_LABEL[deal.stage] ?? deal.stage
    const sla = stageOf(deal.stage)?.sla
    const text = `This card has sat ${idle} days at "${label}"${sla && !/ongoing/i.test(sla) ? ` (usual: ${sla})` : ''}. What is stopping it? Move it on, or say what you need.`
    setState((s) => ({ deals: s.deals.map((d) => (d.id === deal.id ? addHistory({ ...d, ceoNudge: { at: now, idle, text } }, { kind: 'edit', text: `${PACK.head.name} flagged it: ${idle} days at ${label}`, by: PACK.head.name }) : d)) }))
    addDealNote(deal.id, `${PACK.head.name}: ${text}`)
    const owner = findMember(deal.ownerId)
    pushActivity({ type: 'new', dealId: deal.id, memberId: deal.ownerId, color: owner?.color, text: `${PACK.head.name} flagged ${deal.company} to ${owner?.name ?? 'its owner'}: ${idle} days at ${label}` })
  }
}

export function morningBriefing(s = getState(), now = Date.now()) {
  return briefing({
    deals: s.deals,
    approvals: s.approvals,
    now,
    stalled: stalledNow(s, now),
    lastSteps: SALES_PIPELINES.map((p) => p.open.at(-1)),
    wonStages: SALES_WON,
    label: (d) => d.company,
    money: fmtMetricShort,
  })
}

// The briefing as chat text.
export function briefingText(s = getState()) {
  const b = morningBriefing(s)
  return `${b.headline}\n${b.items.map((i) => `• ${i.text}`).join('\n')}`.trim()
}

