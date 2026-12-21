// The coach checks a stage document against the company rules before it reaches the approval gate.
import { getState, setState } from '../store'
import { PACK } from '../pack'
import { offlineChecks, parseReview, reviewLine, reviewPrompt, reviewResult, specText } from '../coach'
import { skillBrief } from './skills'
import { llm, online, persona } from './nova'

export const coachChecksOn = () => getState().settings.coachChecks !== false

const dealTask = (id) => {
  const d = getState().deals.find((x) => x.id === id)
  return d ? `${d.company}: ${d.title}` : ''
}

// Checks one filed document and stores the result on the file. Never throws; a failed check just stays "basic".
export async function reviewFile(dealId, fileId) {
  if (!coachChecksOn()) return null
  const file = getState().deals.find((d) => d.id === dealId)?.files?.find((f) => f.id === fileId)
  if (!file?.spec) return null
  const offline = offlineChecks(file.spec)
  const rules = skillBrief('coach', `reviewing a ${file.kind} document`)
  let ai = null
  if (online() && rules.includes('COMPANY RULES')) {
    try {
      const raw = await llm(reviewPrompt(specText(file.spec), rules), { temperature: 0.2, num_predict: 400 }, `${persona()}\nYou are ${PACK.coach.name}, the quality coach. You check work against the company rules.`, {
        context: false,
        model: getState().settings.agents?.coach?.model || undefined,
        meta: { agent: 'coach', who: PACK.coach.name, job: 'document', task: dealTask(dealId), activity: `Checking the ${file.kind} document` },
      })
      ai = parseReview(raw)
    } catch {
      ai = null
    }
  }
  const result = reviewResult({ offline, ai, rulesChecked: Boolean(ai) })
  setState((s) => ({ deals: s.deals.map((d) => (d.id === dealId ? { ...d, files: (d.files ?? []).map((f) => (f.id === fileId ? { ...f, coachReview: result } : f)) } : d)) }))
  return { ...result, line: reviewLine(result) }
}
