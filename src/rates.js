// Commercial rates on a consultancy card, checked at the margin review. Kept as deal.rates = { dayRate, days, expenses, tax, commission }.
export const RATES = [
  { key: 'dayRate', label: 'Consultant day rate', hint: 'For example USD 1,200 per day', needed: true },
  { key: 'days', label: 'Number of days', hint: 'Total consulting days in the proposal' },
  { key: 'expenses', label: 'Travel and expense terms', hint: 'For example billed at cost, capped at 10% of fees', needed: true },
  { key: 'tax', label: 'Tax or VAT', hint: 'For example 11% VAT added, or exempt', needed: true },
  { key: 'commission', label: 'Partner commission buffer', hint: 'For example 10% of fees, or none' },
]

const filled = (deal, key) => String(deal?.rates?.[key] ?? '').trim().length > 0
export const ratesCount = (deal) => RATES.filter((f) => filled(deal, f.key)).length
export const ratesMissing = (deal) => RATES.filter((f) => f.needed && !filled(deal, f.key)).map((f) => f.label)
export const ratesLines = (deal) => RATES.filter((f) => filled(deal, f.key)).map((f) => `${f.label}: ${String(deal.rates[f.key]).trim()}`)
