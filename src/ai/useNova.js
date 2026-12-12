import { useEffect } from 'react'
import { getState, setState } from '../store'
import { agentTick } from './agents'
import { isLeader } from '../sync'
import { coachSomeone } from './nova'
import { getStatus } from './provider'

// Asks the gateway whether an AI provider is configured. Without one, the
// built-in rule-based assistant keeps everything working.
async function probe() {
  const info = await getStatus().catch(() => null)
  const status = info?.configured ? 'online' : 'offline'
  const model = info?.configured ? info.model : null
  const provider = info?.configured ? info.label : null
  const models = info?.models ?? []
  const { ai } = getState()
  if (ai.status === status && ai.model === model && ai.provider === provider && ai.models.join() === models.join()) return
  setState({ ai: { status, model, provider, models } })
}

function autopilot() {
  const s = getState()
  if (isLeader() && s.autoCoach && !s.meeting && s.nova.mode === 'patrol') coachSomeone()
}

// Watches the AI gateway and lets the coach robot coach the team on its own.
export function useNova() {
  useEffect(() => {
    probe()
    const probeId = setInterval(probe, 30000)
    const firstRun = setTimeout(autopilot, 6000)
    const loopId = setInterval(autopilot, 18000)
    const agentsId = setInterval(() => isLeader() && agentTick(), 3000)
    return () => {
      clearInterval(probeId)
      clearTimeout(firstRun)
      clearInterval(loopId)
      clearInterval(agentsId)
    }
  }, [])
}
