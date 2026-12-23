import { moveDeal } from './crm'
import { isLostStage } from './data/crm'
import { PACK } from './pack'
import { getState, setState } from './store'

// The reasons offered when a card is closed (pack.closeReasons can replace them).
export const closeReasons = () => PACK.closeReasons ?? ['Price too high', 'Chose a competitor', 'No budget', 'No response', 'Timing not right', 'Not a fit', 'Scope changed', 'Cancelled by the client', 'Other']

// A person moves a card: closing it first asks why. Everything else moves straight away.
export function requestMove(id, stage, opts = {}) {
  const deal = getState().deals.find((d) => d.id === id)
  if (deal && isLostStage(stage) && !isLostStage(deal.stage) && deal.stage !== stage) return setState({ closing: { id, stage, opts } })
  return moveDeal(id, stage, 'You', opts)
}
