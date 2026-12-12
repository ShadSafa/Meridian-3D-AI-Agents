import { useEffect } from 'react'
import { getState, setState } from '../store'
import { agentTick } from './agents'
import { coachSomeone } from './nova'
import { detectModel, warmUp } from './ollama'

async function probe() {
  const model = await detectModel().catch(() => null)
  const status = model ? 'online' : 'offline'
  const { ai } = getState()
  if (ai.status === status && ai.model === model) return
  setState({ ai: { status, model } })
  if (model) warmUp(model)
}

function autopilot() {
  const s = getState()
  if (s.autoCoach && !s.meeting && s.nova.mode === 'patrol') coachSomeone()
}

// Watches the local Ollama server and lets Nova coach the team on its own.
export function useNova() {
  useEffect(() => {
    probe()
    const probeId = setInterval(probe, 30000)
    const firstRun = setTimeout(autopilot, 6000)
    const loopId = setInterval(autopilot, 18000)
    const agentsId = setInterval(agentTick, 3000)
    return () => {
      clearInterval(probeId)
      clearTimeout(firstRun)
      clearInterval(loopId)
      clearInterval(agentsId)
    }
  }, [])
}
