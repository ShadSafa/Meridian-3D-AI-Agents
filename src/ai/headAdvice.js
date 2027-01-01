import { agentStyle } from './skills'
import { llm, online, persona } from './nova'
import { docContext } from './docContext'
import { updateDeal } from '../crm'
import { pipelineOfStage, stageOf, termsOf } from '../data/crm'
import { agentExtra } from '../agentCfg'
import { mergeAdvice, parseAdvice, ruleAdvice } from '../headAdviceCore'
import { MEDDPICC, meddpiccLines, meddpiccMissing } from '../meddpicc'
import { PACK, fill, packVars } from '../pack'
import { RATES, ratesLines, ratesMissing } from '../rates'
import { fmtMetric } from '../lib/stats'
import { findMember, getState, setState } from '../store'

const MIN = 60_000
const system = (job) => `${persona()}\n${fill(PACK.headPrompt, packVars())}\n${agentStyle('head', job)}`
const ago = (ms) => (ms < 90 * MIN ? `${Math.round(ms / MIN)} minutes` : ms < 48 * 60 * MIN ? `${Math.round(ms / (60 * MIN))} hours` : `${Math.round(ms / (24 * 60 * MIN))} days`)

// The empty MEDDPICC and rates fields this card has, as { 'rates.dayRate': 'Consultant day rate' }.
function emptyFields(deal) {
  const t = termsOf(pipelineOfStage(deal.stage))
  const out = {}
  if (t.meddpicc) for (const f of MEDDPICC) if (!String(deal.meddpicc?.[f.key] ?? '').trim()) out[`meddpicc.${f.key}`] = `${f.label} (${f.hint})`
  if (t.rates) for (const f of RATES) if (!String(deal.rates?.[f.key] ?? '').trim()) out[`rates.${f.key}`] = `${f.label} (${f.hint})`
  return out
}

// What the step expects of this card and what is missing, as plain facts.
function factsOf(deal) {
  const line = pipelineOfStage(deal.stage)
  const stage = stageOf(deal.stage)
  const i = line.open.indexOf(deal.stage)
  const nextId = i === -1 ? null : (line.open[i + 1] ?? line.won)
  const t = termsOf(line)
  // A fee statement with nothing to bill is not ready: the card has no value and no attendee fees.
  const billsNothing = (PACK.docs?.auto?.[deal.stage] ?? []).some((d) => d.kind === 'statement' || d.kind === 'invoice') && !(Number(deal.value) > 0) && !(deal.attendees ?? []).some((a) => Number(a.fee ?? a.due) > 0)
  const missing = [...(stage?.needsMeddpicc && t.meddpicc ? meddpiccMissing(deal) : []), ...(stage?.needsRates && t.rates ? ratesMissing(deal) : []), ...(billsNothing ? ['the amount to bill (the card value is $0)'] : [])]
  const entered = (deal.history ?? []).filter((h) => h.kind === 'stage').at(-1)?.at ?? deal.createdAt
  const dwell = Date.now() - entered
  return {
    line,
    stage,
    next: nextId ? (stageOf(nextId)?.label ?? nextId) : null,
    nextBy: nextId ? stageOf(nextId)?.by : null,
    expects: (PACK.docs?.auto?.[deal.stage] ?? []).map((d) => PACK.docTemplates?.[d.kind]?.label ?? d.kind),
    missing,
    dwell,
    sla: stage?.sla,
    overdue: stage?.sla && /day|hour/i.test(stage.sla) && dwell > 4 * 24 * 60 * MIN ? stage.sla : '',
    closed: i === -1,
  }
}

function brief(deal, f, approval) {
  const owner = findMember(deal.ownerId)
  const t = termsOf(f.line)
  const notes = (deal.notes ?? []).slice(0, 3).map((n) => `- ${n.text}`).join('\n')
  const recent = (deal.history ?? []).slice(-4).map((h) => `- ${h.text ?? `${h.kind} ${h.from ?? ''}→${h.to ?? ''}`}`).join('\n')
  const docs = docContext(deal, { docs: 2, chars: 600 })
  const fileList = (deal.files ?? []).map((x) => `${x.title} (${x.format}, ${x.status})`).join('; ')
  return [
    `Card ${deal.id}: ${deal.company}, "${deal.title}". Value ${t.valueLabel || deal.value ? fmtMetric(deal.value) : 'not set'}${deal.country ? `, country ${deal.country}` : ''}${deal.pillar && PACK.pillars?.[deal.pillar] ? `, service ${PACK.pillars[deal.pillar]}` : ''}. Owner ${owner?.name ?? 'nobody'} (${owner?.role ?? ''}).`,
    `Pipeline "${f.line.name}", step "${f.stage?.label ?? deal.stage}" for ${ago(f.dwell)}${f.sla ? ` (target ${f.sla})` : ''}. Next step: ${f.next ?? 'none'}${f.nextBy?.length ? ` (by ${f.nextBy.join(' or ')})` : ''}. Documents expected at this step: ${f.expects.join(', ') || 'none'}.`,
    meddpiccLines(deal).length ? `MEDDPICC answers: ${meddpiccLines(deal).join('; ')}` : '',
    ratesLines(deal).length ? `Rates entered: ${ratesLines(deal).join('; ')}` : '',
    f.missing.length ? `Needed before it can move on but empty: ${f.missing.join(', ')}.` : '',
    deal.note ? `Latest rep note: ${deal.note}` : '',
    notes ? `Notes:\n${notes}` : '',
    recent ? `Recent activity:\n${recent}` : '',
    fileList ? `Documents on the card: ${fileList}` : '',
    docs ? `Text of the latest documents:\n${docs}` : '',
    approval ? `Waiting for the manager's approval: ${approval.company}: ${approval.from} → ${approval.to}. The rep says: "${approval.text}"` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

async function adviceFor(deal, approval) {
  const f = factsOf(deal)
  const allowed = approval ? {} : emptyFields(deal)
  const built = ruleAdvice({ step: f.stage?.label ?? deal.stage, next: f.next, expects: f.expects, missing: f.missing, overdue: f.overdue ? `${f.sla}` : '', approval: Boolean(approval), closed: f.closed, dwell: ago(f.dwell), sla: f.sla, owner: findMember(deal.ownerId)?.name ?? '', hasFiles: Boolean(deal.files?.length) })
  if (!online()) return built
  try {
    const fields = Object.entries(allowed)
    const raw = await llm(
      `${brief(deal, f, approval)}\n\nGive guidance as ${PACK.head.name}, the head, SHORT and plain. Reply with ONLY JSON: {"verdict": "approve" | "hold" | "info", "summary": "one sentence, max 20 words", "you": ["0 to 3 things the boss must do now, each max 12 words, starting with a verb and naming a field, person or document from the card; [] if nothing is needed"], "rep": "max 15 words: what ${findMember(deal.ownerId)?.name ?? 'the owner'} does next", "detail": "max 60 words: the reasoning, for someone who wants more"${fields.length ? ', "suggest": [{"field": "one of the field ids below", "value": "a short suggested value", "why": "the basis in 8 words"}]' : ''}}.\n${
        approval ? 'verdict: "approve" if the step is complete and nothing needed is missing, "hold" if something needed is missing or wrong (say what), otherwise "info". ' : 'verdict: always "info". '
      }Do not repeat what the card already shows (the step, the time in it, the value). No vague steps such as "review" or "confirm the scope": say what to review or confirm, or leave it out. Use ONLY the facts above. Never invent client names, people, dates or amounts the card does not show.${
        fields.length
          ? `\nSuggest a sensible starting value for the empty fields below that you can reasonably work out from the card or from normal practice for this kind of work in this country (use the currency of the card's value). For a fact only the client can know, write "To confirm: " followed by the question to ask, not a made-up answer. Suggest only these field ids, and skip any you cannot help with:\n${fields.map(([k, v]) => `- ${k}: ${v}`).join('\n')}`
          : ''
      }`,
      { temperature: 0.3, num_predict: 380 },
      system(`${deal.stage} ${deal.title}`),
      { context: false, priority: 1, model: agentExtra('head').model || undefined, meta: { agent: 'head', who: PACK.head.name, job: 'advice', task: `${deal.company}: ${deal.title}`, activity: approval ? 'Reviewing an approval' : 'Guidance on a card' } },
    )
    return mergeAdvice(built, parseAdvice(raw, allowed))
  } catch {
    return built
  }
}

// "Ask The head agent" on a card: guidance and suggested values, saved on the card.
export async function askHead(dealId) {
  const deal = getState().deals.find((d) => d.id === dealId)
  if (!deal) return null
  setState((s) => ({ deals: s.deals.map((d) => (d.id === dealId ? { ...d, headAdvice: { ...(d.headAdvice ?? {}), thinking: true } } : d)) }))
  const advice = await adviceFor(deal)
  setState((s) => ({ deals: s.deals.map((d) => (d.id === dealId ? { ...d, headAdvice: { ...advice, at: Date.now(), stage: deal.stage } } : d)) }))
  return advice
}

// The head agent's view on one pending approval (a line under it): approve, hold, or just information.
export async function reviewApproval(approvalId) {
  const item = getState().approvals.find((a) => a.id === approvalId)
  const deal = item && getState().deals.find((d) => d.id === item.dealId)
  if (!deal) return
  const advice = await adviceFor(deal, item)
  setState((s) => ({ approvals: s.approvals.map((a) => (a.id === approvalId ? { ...a, headAdvice: { verdict: advice.verdict, summary: advice.summary, next: advice.you ?? advice.next, builtIn: advice.builtIn } } : a)) }))
}

// Puts suggested values on the card (only into fields that are still empty). `items` are entries of hady.suggest.
export function applySuggestions(dealId, items) {
  const deal = getState().deals.find((d) => d.id === dealId)
  if (!deal) return
  const patch = {}
  for (const s of items) {
    const [section, key] = s.field.split('.')
    if (!['meddpicc', 'rates'].includes(section) || String(deal[section]?.[key] ?? '').trim()) continue
    patch[section] = { ...(patch[section] ?? deal[section] ?? {}), [key]: s.value }
  }
  if (!Object.keys(patch).length) return
  updateDeal(dealId, patch, `${PACK.head.name}'s suggestion, accepted`)
  setState((st) => ({ deals: st.deals.map((d) => (d.id === dealId && d.headAdvice ? { ...d, headAdvice: { ...d.headAdvice, suggest: (d.headAdvice.suggest ?? []).filter((x) => !items.some((i) => i.field === x.field)) } } : d)) }))
}

