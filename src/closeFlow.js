import { moveDeal } from './crm'
import { isLostStage, pipelineOfStage, stageOf } from './data/crm'
import { meddpiccMissing } from './meddpicc'
import { PACK } from './pack'
import { ratesMissing } from './rates'
import { getState, setState } from './store'

// The reasons offered when a card is closed (pack.closeReasons can replace them).
export const closeReasons = () => PACK.closeReasons ?? ['Price too high', 'Chose a competitor', 'No budget', 'No response', 'Timing not right', 'Not a fit', 'Scope changed', 'Cancelled by the client', 'Other']

// A person moves a card: closing it first asks why. Everything else moves straight away.
export function requestMove(id, stage, opts = {}) {
  const deal = getState().deals.find((d) => d.id === id)
  if (deal && isLostStage(stage) && !isLostStage(deal.stage) && deal.stage !== stage) return setState({ closing: { id, stage, opts } })
  // Leaving the discovery step with key MEDDPICC answers empty: say so first (the person can still go ahead).
  if (deal && !isLostStage(stage)) {
    const from = stageOf(deal.stage)
    const line = pipelineOfStage(deal.stage)
    const forward = line.open.indexOf(stage) > line.open.indexOf(deal.stage) || stage === line.won
    const gaps = []
    if (from?.needsMeddpicc && forward) gaps.push(['MEDDPICC answers', meddpiccMissing(deal)])
    if (from?.needsRates && forward) gaps.push(['rates', ratesMissing(deal)])
    const text = gaps.filter(([, m]) => m.length).map(([what, m]) => `These ${what} are still empty: ${m.join(', ')}.`).join('\n')
    if (text && typeof window !== 'undefined' && !window.confirm(`${text}\n\nMove "${deal.company}" on anyway?`)) return null
  }
  return moveDeal(id, stage, 'You', opts)
}
