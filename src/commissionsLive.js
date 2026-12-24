// Partner commission rows from the live workspace. Everything here is inert unless Settings turns it on.
import { ALL_OPEN, isSalesWon, isWonStage, pipelineOf } from './data/crm'
import { commissionRows } from './commissions'
import { getState } from './store'

export const commissionsOn = (s = getState()) => Boolean(s.settings.partnerCommissions)
export const commissionDays = (s = getState()) => Number(s.settings.commissionDays) || 14

// When the client's payment was collected: the Finance card opened from the sale reaching its finished step.
const collectedAt = (deals) => (sale) => {
  const paid = deals.find((c) => c.linkedFrom === sale.id && pipelineOf(c).id === 'finance' && isWonStage(c.stage))
  return paid ? ([...(paid.history ?? [])].reverse().find((h) => h.kind === 'stage' && h.to === paid.stage)?.at ?? paid.updatedAt ?? 0) : 0
}

export const liveCommissionRows = (s = getState(), now = Date.now()) =>
  commissionsOn(s) ? commissionRows({ deals: s.deals, isOpen: (st) => ALL_OPEN.includes(st), isSalesWon, collectedAt: collectedAt(s.deals), now, days: commissionDays(s) }) : []
