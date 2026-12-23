// The head agent's advice on a card or an approval: reading the AI's answer safely, and the built-in answer used when the AI is offline.
// Plain data code (no browser or React) so it can be tested.

const VERDICTS = ['approve', 'hold', 'info']
const clean = (x, n) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, n)

// raw: the model's reply. allowed: { 'rates.dayRate': 'Consultant day rate', ... } the empty fields the head agent may suggest a value for.
// Anything else in the reply is dropped, so a suggestion can only fill an empty field the card actually has.
export function parseAdvice(raw, allowed = {}) {
  let data
  try {
    data = JSON.parse(String(raw).match(/\{[\s\S]*\}/)?.[0] ?? '')
  } catch {
    return null
  }
  const summary = clean(data?.summary, 320)
  if (!summary) return null
  const seen = new Set()
  const suggest = (Array.isArray(data.suggest) ? data.suggest : [])
    .map((s) => ({ field: String(s?.field ?? ''), value: clean(s?.value, 200), why: clean(s?.why, 140) }))
    .filter((s) => allowed[s.field] && s.value.length > 1 && !/[[\]{}]/.test(s.value) && !seen.has(s.field) && seen.add(s.field))
    .slice(0, 8)
    .map((s) => ({ ...s, label: allowed[s.field] }))
  return {
    verdict: VERDICTS.includes(data.verdict) ? data.verdict : 'info',
    summary,
    next: (Array.isArray(data.next) ? data.next : []).map((n) => clean(n, 140)).filter(Boolean).slice(0, 3),
    suggest,
  }
}

// The answer without AI: what is missing, what the step expects, and what comes next.
// facts: { step, next, expects: [doc labels], missing: [labels needed before moving on], overdue, approval: bool }
export function ruleAdvice(facts) {
  const lines = []
  if (facts.missing?.length) lines.push(`Still empty: ${facts.missing.join(', ')}. Fill these in before the card moves on.`)
  if (facts.overdue) lines.push(`It has been at "${facts.step}" longer than its target (${facts.overdue}). Find out what it is waiting for.`)
  if (!lines.length) lines.push(facts.approval ? `Nothing is missing from the card for "${facts.step}".` : `Nothing is missing at "${facts.step}".`)
  const next = []
  if (facts.expects?.length) next.push(`Check the ${facts.expects.join(' and ')} made at this step.`)
  if (facts.next) next.push(`Then move it to "${facts.next}".`)
  return { verdict: facts.approval ? (facts.missing?.length ? 'hold' : 'approve') : 'info', summary: lines.join(' '), next: next.slice(0, 3), suggest: [], builtIn: true }
}
