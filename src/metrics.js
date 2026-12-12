import { PACK } from './pack'

// What the office measures. Sales packs count money (revenue against a monthly
// target); a support pack can count tickets instead. The pack's "metrics" block
// overrides any of these:
//   unit        "money" or "number"
//   label       the main figure, e.g. "Revenue" or "Tickets resolved"
//   short       the same on a person's card, e.g. "Sales" or "Resolved"
//   targetLabel the goal, e.g. "Monthly target"
//   valueLabel  what each item's value means, e.g. "Value" or "Effort points"
//   avgLabel    average item, {item} is replaced by the pack's word for an item
//   wonWord, lostWord, winRateLabel   words for a finished item, e.g. "resolved", "unresolved", "Resolution rate"
//   callsLabel  the activity count on a person's card, e.g. "Calls" or "Replies"
//   suffix      after a number-unit figure, e.g. " tickets"
//   valueRange  [min, max] for generated demo items; valueStep rounds them
//   defaultValue what a new item gets when none is given
//   history     { main: [11 numbers], target: [11 numbers] } for the past months
const DEFAULTS = {
  unit: 'money',
  label: 'Revenue',
  short: 'Sales',
  targetLabel: 'Monthly target',
  valueLabel: 'Value',
  avgLabel: 'Avg {item} size',
  callsLabel: 'Calls',
  wonWord: 'won',
  lostWord: 'lost',
  winRateLabel: 'Win rate',
  suffix: '',
  valueRange: [1200, 9000],
  valueStep: 10,
  defaultValue: 5000,
}

// Read on every call so it follows the pack loaded at startup.
export const metric = () => {
  const m = { ...DEFAULTS, ...PACK?.metrics }
  return { ...m, lower: m.label.toLowerCase(), callsLower: m.callsLabel.toLowerCase(), targetLower: m.targetLabel.toLowerCase(), avg: m.avgLabel.replace('{item}', PACK?.terms?.item ?? 'item') }
}

export const isMoney = () => metric().unit !== 'number'

// A demo value in the pack's range.
export function randomValue(rnd = Math.random) {
  const { valueRange, valueStep } = metric()
  const [lo, hi] = valueRange
  return Math.max(valueStep, Math.round((lo + rnd() * (hi - lo)) / valueStep) * valueStep)
}

// Defaults for the 11 months before this one, scaled to the office's own target
// unless the pack supplies its own history.
const BASE_MAIN = [168400, 174900, 181200, 177300, 192800, 205100, 199400, 214600, 226300, 219800, 238500]
const BASE_TARGET = [200000, 205000, 210000, 215000, 225000, 235000, 240000, 250000, 262000, 272000, 290000]
export function pastMonths(rosterTarget) {
  const own = metric().history
  if (own?.main?.length === 11 && own?.target?.length === 11) return { main: own.main, target: own.target }
  if (isMoney()) return { main: BASE_MAIN, target: BASE_TARGET }
  const scale = Math.max(rosterTarget, 1) / 290000
  const round = (n) => Math.max(1, Math.round(n * scale))
  return { main: BASE_MAIN.map(round), target: BASE_TARGET.map(round) }
}
