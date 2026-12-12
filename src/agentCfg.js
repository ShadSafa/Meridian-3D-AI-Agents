import { HEAD } from './data/team'
import { PACK } from './pack'

// Per-agent configuration that lives outside the office pack.
//
// Reps keep their settings on the member record. The head agent and the coach
// are defined by the pack, so their edits are saved in settings.agents and laid
// over the pack's values here (PACK and HEAD are updated in place, which is why
// the app re-mounts after a save: see agentsRev in the store).
const base = {}
const extra = { head: {}, coach: {} }

export const TONES = [
  ['', 'Default'],
  ['friendly and warm', 'Friendly'],
  ['concise and direct', 'Direct'],
  ['formal and polished', 'Formal'],
  ['upbeat and energetic', 'Upbeat'],
  ['calm and consultative', 'Consultative'],
]

export function applyAgentOverrides(agents = {}) {
  base.head ??= { name: PACK.head.name, role: PACK.head.role, look: { ...PACK.head.look } }
  base.coach ??= { name: PACK.coach.name }
  const h = { ...base.head, ...agents.head }
  const c = { ...base.coach, ...agents.coach }
  PACK.head.name = HEAD.name = h.name?.trim() || base.head.name
  PACK.head.role = HEAD.role = h.role?.trim() || base.head.role
  PACK.head.look = HEAD.look = { ...base.head.look, ...h.look }
  PACK.coach.name = c.name?.trim() || base.coach.name
  extra.head = { instructions: h.instructions ?? '', model: h.model ?? '', temperature: h.temperature }
  extra.coach = { instructions: c.instructions ?? '', model: c.model ?? '', temperature: c.temperature }
}

export const agentExtra = (kind) => extra[kind] ?? {}

// The line added to an agent's prompt from its tone and custom instructions.
export function styleOf(who) {
  const parts = []
  if (who.tone) parts.push(`Your tone is ${who.tone}.`)
  if (who.instructions?.trim()) parts.push(who.instructions.trim())
  return parts.join(' ')
}
