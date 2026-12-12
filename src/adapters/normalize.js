import { LOST, OPEN_STAGES, WON } from '../data/crm'
import { PACK } from '../pack'
import { getState } from '../store'

// Turns whatever the client's system sends into the shapes the dashboard
// uses. It accepts the common field names (amount, assignee, status...) so many
// systems work without a custom adapter.
const key = (v) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
const first = (...values) => values.find((v) => v !== undefined && v !== null && v !== '')

const WON_WORDS = ['won', 'closedwon', 'done', 'resolved', 'completed', 'complete', 'closed']
const LOST_WORDS = ['lost', 'closedlost', 'cancelled', 'canceled', 'rejected', 'unresolved', 'abandoned']

// A stage id or label from the pack, or a common word for won / lost; anything
// else lands in the first open stage.
export function toStage(raw) {
  const k = key(raw)
  const hit = PACK.stages.find((s) => key(s.id) === k || key(s.label) === k)
  if (hit) return hit.id
  if (WON_WORDS.includes(k)) return WON
  if (LOST_WORDS.includes(k)) return LOST
  return OPEN_STAGES[0]
}

// The team member a task belongs to: by id or by name.
export function toOwnerId(raw) {
  if (raw === undefined || raw === null || raw === '') return null
  const k = key(typeof raw === 'object' ? first(raw.id, raw.name) : raw)
  return getState().members.find((m) => key(m.id) === k || key(m.name) === k)?.id ?? null
}

export function toTask(raw = {}) {
  const id = first(raw.id, raw.key, raw.ref)
  if (id === undefined) return null
  return {
    id: String(id),
    title: String(first(raw.title, raw.name, raw.subject, 'Untitled')),
    company: String(first(raw.company, raw.customer, raw.account, raw.client, '')),
    value: Number(first(raw.value, raw.amount, raw.points, 0)) || 0,
    stage: toStage(first(raw.stage, raw.status, raw.state)),
    owner: first(raw.owner, raw.ownerId, raw.assignee, raw.agent),
    contact: first(raw.contact, raw.contactName),
    email: first(raw.email, raw.contactEmail),
    phone: first(raw.phone, raw.contactPhone),
    expectedClose: first(raw.expectedClose, raw.closeDate, raw.dueDate, raw.due),
  }
}

export function toAgent(raw = {}) {
  const name = first(raw.name, raw.title)
  const id = first(raw.id, raw.key, name)
  if (id === undefined) return null
  return {
    id: String(id),
    name: name === undefined ? undefined : String(name),
    role: first(raw.role, raw.jobTitle),
    target: first(raw.target, raw.goal) === undefined ? undefined : Number(first(raw.target, raw.goal)) || undefined,
    color: first(raw.color, raw.colour),
    active: typeof raw.active === 'boolean' ? raw.active : undefined,
  }
}
