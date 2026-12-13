import { HEAD } from './data/team'
import { fmtMoney } from './lib/stats'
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

export const SKILL_SUGGESTIONS = ['Negotiation', 'Cold outreach', 'Discovery calls', 'Objection handling', 'Closing', 'Follow-up discipline', 'Product knowledge', 'Writing', 'Data analysis', 'Customer empathy', 'Scheduling', 'PDF documents', 'PowerPoint decks', 'Excel sheets', 'Word documents']
export const LEVELS = ['Beginner', 'Developing', 'Solid', 'Strong', 'Expert']

let kpiSeq = 0
export const newKpi = (k = {}) => ({ id: `k${Date.now().toString(36)}${kpiSeq++}`, label: '', unit: 'number', value: 0, target: 0, ...k })

// What can update a KPI by itself. Anything else is typed in by hand.
// [event, label, unit it fits]
export const KPI_SOURCES = [
  ['worked', 'Deals the agent works', 'number'],
  ['emails', 'Emails drafted', 'number'],
  ['advanced', 'Deals moved forward', 'number'],
  ['won', 'Deals won', 'number'],
  ['revenue', 'Revenue won', 'money'],
]
export const sourcesFor = (unit) => KPI_SOURCES.filter(([, , u]) => u === unit)

// Pure: the member with every KPI tracking `event` moved by `amount`.
export function applyKpi(member, event, amount) {
  if (!member.kpis?.some((k) => k.source === event)) return member
  return { ...member, kpis: member.kpis.map((k) => (k.source === event ? { ...k, value: Math.max(0, (Number(k.value) || 0) + amount) } : k)) }
}

const progress = (k) => (Number(k.value) || 0) / k.target

// The tracked KPI furthest from its target, if any: what the agent should lean toward.
export function focusOf(member) {
  const open = (member.kpis ?? []).filter((k) => k.source && k.target > 0 && progress(k) < 1)
  return open.sort((a, b) => progress(a) - progress(b))[0]?.source ?? null
}

// A line for the agent's prompts: its KPIs, how far along each is, and which is behind.
export function kpiBrief(member, money = fmtMoney) {
  const list = (member.kpis ?? []).filter((k) => k.label?.trim() && k.target > 0)
  if (!list.length) return ''
  const rows = list.map((k) => `${k.label} ${fmtKpi(k, money)} of ${fmtKpi({ ...k, value: k.target }, money)} (${Math.round(progress(k) * 100)}%)`)
  const behind = [...list].sort((a, b) => progress(a) - progress(b))[0]
  const tail = progress(behind) < 1 ? `You are furthest behind on ${behind.label}; where it fits, steer your work toward it.` : 'Every KPI is on target, so keep the pace.'
  return `Your KPIs: ${rows.join('; ')}. ${tail}`
}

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
  const kpis = kpiBrief(who)
  if (kpis) parts.push(kpis)
  return parts.join(' ')
}
