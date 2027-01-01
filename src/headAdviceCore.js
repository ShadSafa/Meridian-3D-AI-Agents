// The head agent's advice on a card or an approval: reading the AI's answer safely, and the built-in answer used when the AI is offline.
// Plain data code (no browser or React) so it can be tested.

const VERDICTS = ['approve', 'hold', 'info']
// Steps that say nothing: "review the draft", "confirm the scope" with no field, person or document named.
const GENERIC = /^(please )?(review|confirm|check|ensure|make sure|monitor|follow up|continue|proceed|keep)\b[^,;]{0,40}$/i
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
  const you = (Array.isArray(data.you) ? data.you : Array.isArray(data.next) ? data.next : []).map((n) => clean(n, 110)).filter((n) => n && !GENERIC.test(n)).slice(0, 3)
  return {
    verdict: VERDICTS.includes(data.verdict) ? data.verdict : 'info',
    summary,
    you,
    next: you,
    rep: clean(data.rep, 130),
    detail: clean(data.detail, 500),
    suggest,
  }
}

// The answer without AI, and the fixed part of every answer: a one-line status, what the boss has to do, what the rep does next.
// facts: { step, next, expects: [doc labels], missing: [labels needed before moving on], overdue, approval: bool,
//          closed, dwell: "2 hours", sla: "3 to 5 business days", owner: "Mohammed", hasFiles }
const short = (label) => String(label).replace(/ \(.*$/, '')
export function ruleAdvice(facts) {
  const you = []
  if (!facts.owner && !facts.closed) you.push('Give the card an owner.')
  if (facts.missing?.length) you.push(`Fill in: ${facts.missing.map(short).join(', ')}.`)
  if (facts.overdue) you.push(`Find out what it is waiting for at "${facts.step}".`)
  if (facts.expects?.length && facts.hasFiles && !facts.approval) you.push(`Read the ${facts.expects.join(' and ')} filed at this step.`)
  const who = facts.owner || 'The owner'
  const rep = facts.closed ? '' : facts.next ? `${who} ${facts.expects?.length ? `files the ${facts.expects.join(' and ')}, then ` : ''}moves it to "${facts.next}" when this step is done.` : `${who} finishes this step.`
  const where = `${facts.step}${facts.dwell ? `, ${facts.dwell}${facts.sla ? ` of ${facts.sla}` : ''}` : ''}`
  const tone = facts.closed ? 'ok' : facts.overdue ? 'late' : facts.missing?.length ? 'wait' : 'ok'
  const status = facts.closed ? `Finished · ${facts.step}` : facts.overdue ? `Late · ${where}` : facts.missing?.length ? `Needs you · ${where}` : `On track · ${where}`
  const lines = []
  if (facts.missing?.length) lines.push(`Still empty: ${facts.missing.map(short).join(', ')}. Fill these in before the card moves on.`)
  if (facts.overdue) lines.push(`It has been at "${facts.step}" longer than its target (${facts.overdue}). Find out what it is waiting for.`)
  if (!lines.length) lines.push(facts.approval ? `Nothing is missing from the card for "${facts.step}".` : `Nothing is missing at "${facts.step}".`)
  return { verdict: facts.approval ? (facts.missing?.length ? 'hold' : 'approve') : 'info', summary: lines.join(' '), status, tone, you: you.slice(0, 3), next: you.slice(0, 3), rep, detail: '', suggest: [], builtIn: true }
}

// Puts the AI's answer on top of the fixed part: the status and the must-dos from the rules always show, the AI adds to them.
export function mergeAdvice(built, ai) {
  if (!ai) return built
  const seen = new Set()
  const you = [...built.you, ...ai.you].filter((x) => !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase())).slice(0, 3)
  return { ...ai, status: built.status, tone: built.tone, you, next: you, rep: ai.rep || built.rep, detail: ai.detail || built.detail || ai.summary }
}
