// MEDDPICC: eight things to find out about a consultancy opportunity before spending effort on a proposal.
// The answers are kept on the card as deal.meddpicc = { metrics, economicBuyer, ... }.
export const MEDDPICC = [
  { key: 'metrics', letter: 'M', label: 'Metrics', hint: 'The measurable result the client wants, for example cut turnover by 10%.' },
  { key: 'economicBuyer', letter: 'E', label: 'Economic buyer', hint: 'Who can approve the budget.', needed: true },
  { key: 'decisionCriteria', letter: 'D', label: 'Decision criteria', hint: 'What they will judge the options on.' },
  { key: 'decisionProcess', letter: 'D', label: 'Decision process', hint: 'The steps, people and dates from interested to signed.' },
  { key: 'paperProcess', letter: 'P', label: 'Paper process', hint: 'Contract, legal and procurement steps needed to sign.' },
  { key: 'pain', letter: 'I', label: 'Identified pain', hint: 'The problem that makes them act now.', needed: true },
  { key: 'champion', letter: 'C', label: 'Champion', hint: 'Someone inside the client who wants us to win.', needed: true },
  { key: 'competition', letter: 'C', label: 'Competition', hint: 'Who else they consider, including doing nothing.' },
]

const filled = (deal, key) => String(deal?.meddpicc?.[key] ?? '').trim().length > 0
export const meddpiccCount = (deal) => MEDDPICC.filter((f) => filled(deal, f.key)).length
// The questions that must be answered before moving on (economic buyer, pain, champion) and are still empty.
export const meddpiccMissing = (deal) => MEDDPICC.filter((f) => f.needed && !filled(deal, f.key)).map((f) => f.label)
// The answers as lines of text, for documents and AI prompts.
export const meddpiccLines = (deal) => MEDDPICC.filter((f) => filled(deal, f.key)).map((f) => `${f.label}: ${String(deal.meddpicc[f.key]).trim()}`)
