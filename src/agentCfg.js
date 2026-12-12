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

// KPI suggestions by role. A KPI is { id, label, unit: number | money | percent, value, target }.
// The four built-in figures (sales, deals, calls, target) stay on the member;
// these are the extra ones an agent can be measured on.
const K = (label, unit, target) => ({ label, unit, value: 0, target })
export const KPI_PRESETS = [
  [/support|service|success|help/i, 'Support', [K('Tickets resolved', 'number', 120), K('Customer satisfaction', 'percent', 95), K('First response (min)', 'number', 15)]],
  [/recruit|talent|sourc|hr\b/i, 'Recruiting', [K('Interviews scheduled', 'number', 30), K('Offers made', 'number', 8), K('Days to fill', 'number', 30)]],
  [/agent|broker|property|listing|real/i, 'Real estate', [K('Viewings booked', 'number', 25), K('Listings signed', 'number', 5), K('Response rate', 'percent', 90)]],
  [/market|content|growth/i, 'Marketing', [K('Leads generated', 'number', 200), K('Conversion rate', 'percent', 8), K('Campaigns live', 'number', 4)]],
  [/ops|operation|admin|coordinator/i, 'Operations', [K('Tasks completed', 'number', 150), K('On-time rate', 'percent', 95), K('Error rate', 'percent', 2)]],
  [/.*/, 'Sales', [K('Meetings booked', 'number', 20), K('Pipeline created', 'money', 100000), K('Reply rate', 'percent', 25)]],
]
export const presetFor = (role = '') => KPI_PRESETS.find(([re]) => re.test(role))

export const SKILL_SUGGESTIONS = ['Negotiation', 'Cold outreach', 'Discovery calls', 'Objection handling', 'Closing', 'Follow-up discipline', 'Product knowledge', 'Writing', 'Data analysis', 'Customer empathy', 'Scheduling']
export const LEVELS = ['Beginner', 'Developing', 'Solid', 'Strong', 'Expert']

let kpiSeq = 0
export const newKpi = (k = {}) => ({ id: `k${Date.now().toString(36)}${kpiSeq++}`, label: '', unit: 'number', value: 0, target: 0, ...k })

export function fmtKpi(k, money = (v) => String(v)) {
  const v = Number(k.value) || 0
  return k.unit === 'money' ? money(v) : k.unit === 'percent' ? `${v}%` : String(v)
}

// The line added to an agent's prompt from its tone, skills and custom instructions.
export function styleOf(who) {
  const parts = []
  if (who.skills?.length) parts.push(`Your strengths: ${who.skills.map((s) => `${s.name} (${LEVELS[(s.level ?? 3) - 1] ?? 'Solid'})`).join(', ')}.`)
  if (who.tone) parts.push(`Your tone is ${who.tone}.`)
  if (who.instructions?.trim()) parts.push(who.instructions.trim())
  return parts.join(' ')
}
