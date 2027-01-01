import { useEffect } from 'react'
import { getState, setState, toast } from '../store'
import { agentTick } from './agents'
import { isLeader } from '../sync'
import { coachSomeone } from './nova'
import { getStatus } from './provider'

function budgetToast(state) {
  if (state === 'warn') toast({ tone: 'info', title: 'AI budget at 80%', body: 'This month’s AI spend is close to the budget. See Settings > AI usage.' })
  else if (state === 'stopped') toast({ tone: 'info', title: 'AI budget used up', body: 'AI calls are paused and the built-in assistant answers until you raise the budget.' })
  else if (state === 'over') toast({ tone: 'info', title: 'AI budget passed', body: 'The monthly budget is used up. AI calls continue, as you chose.' })
}

// Asks the gateway whether an AI provider is configured. Without one, the
// built-in rule-based assistant keeps everything working.
let retry = null
async function probe() {
  clearTimeout(retry)
  let problem = ''
  const info = await getStatus().catch((err) => {
    problem = err?.message || 'the AI service did not answer'
    return null
  })
  // A spent budget set to stop switches the AI off: everyone falls back to the built-in text.
  // The server may be restarting (an update): ask again in a few seconds instead of waiting for the next half minute.
  if (!info) retry = setTimeout(probe, 4000)
  const budget = info?.budget ?? 'off'
  const status = info?.configured && budget !== 'stopped' ? 'online' : 'offline'
  const model = info?.configured ? info.model : null
  const provider = info?.configured ? info.label : null
  const models = info?.models ?? []
  const { ai } = getState()
  if (ai.status === status && ai.model === model && ai.provider === provider && ai.models.join() === models.join() && ai.budget === budget && (ai.problem ?? '') === problem) return
  setState({ ai: { status, model, provider, models, budget, problem } })
  if (budget !== ai.budget && ai.status !== 'checking') budgetToast(budget)
}

function autopilot() {
  const s = getState()
  if (isLeader() && s.autoCoach && s.nova.mode === 'patrol') coachSomeone()
}

// Watches the AI gateway and lets the coach robot coach the team on its own.
export function useNova() {
  useEffect(() => {
    probe()
    const probeId = setInterval(probe, 30000)
    const firstRun = setTimeout(autopilot, 60_000)
    const loopId = setInterval(autopilot, 5 * 60_000) // once in a while, and only when there is business
    const agentsId = setInterval(() => isLeader() && agentTick(), 3000)
    return () => {
      clearInterval(probeId)
      clearTimeout(firstRun)
      clearInterval(loopId)
      clearInterval(agentsId)
    }
  }, [])
}
