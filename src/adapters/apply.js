import { addDeal, deleteDeal, moveDeal, updateDeal } from '../crm'
import { WON } from '../data/crm'
import { makeMember } from '../data/looks'
import { findMember, getState, setState, updateMember } from '../store'
import { toAgent, toOwnerId, toStage, toTask } from './normalize'

const defined = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined))

// Each of these is safe to run twice with the same input, so a replayed event
// or a repeated poll never doubles anything.

export function applyAgent(raw, { create = true } = {}) {
  const a = toAgent(raw)
  if (!a) return
  const s = getState()
  const existing = findMember(a.id) ?? s.members.find((m) => m.name.toLowerCase() === a.name?.toLowerCase())
  const patch = defined({ name: a.name, role: a.role, target: a.target, color: a.color, active: a.active })
  if (existing) {
    if (Object.entries(patch).some(([k, v]) => existing[k] !== v)) updateMember(existing.id, patch)
  } else if (create) {
    const member = makeMember({ id: a.id, ...patch })
    setState((st) => ({ members: [...st.members, member] }))
  }
}

export function applyTask(raw) {
  const t = toTask(raw)
  if (!t) return
  const s = getState()
  const existing = s.deals.find((d) => d.id === t.id)
  const ownerId = toOwnerId(t.owner) ?? existing?.ownerId ?? s.members[0]?.id
  if (!ownerId) return
  const fields = defined({ title: t.title, company: t.company, value: t.value, ownerId, contact: t.contact, email: t.email, phone: t.phone, expectedClose: t.expectedClose })

  if (!existing) {
    // New here. If it already finished, count it for its owner without a celebration.
    addDeal({ id: t.id, ...fields, stage: t.stage }, 'import')
    if (t.stage === WON) {
      setState((st) => ({ members: st.members.map((m) => (m.id === ownerId ? { ...m, sales: m.sales + t.value, deals: m.deals + 1 } : m)) }))
    }
    return
  }
  // The owner changing hands after a win would need the credit moved too; keep it simple and leave won tasks with their owner.
  if (existing.stage === WON) delete fields.ownerId
  updateDeal(existing.id, fields, 'Sync')
  if (existing.stage !== t.stage) moveDeal(existing.id, t.stage, 'Sync', { force: true })
}

export function applyEvent(e) {
  switch (e?.type) {
    case 'task.upsert':
      return applyTask(e.task ?? e)
    case 'task.move': {
      const deal = getState().deals.find((d) => d.id === String(e.id))
      if (deal) moveDeal(deal.id, toStage(e.stage), 'Sync', { force: true })
      return
    }
    case 'task.delete':
      return deleteDeal(String(e.id), 'Sync')
    case 'agent.upsert':
      return applyAgent(e.agent ?? e)
    case 'agent.update':
      return applyAgent(e.agent ?? e, { create: false })
    default:
  }
}
