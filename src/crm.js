import { CLOSED, LOST, OPEN_STAGES, WON, nextDealId } from './data/crm'
import { PACK, cap } from './pack'
import { fmtMetric } from './lib/stats'
import { applyKpi } from './agentCfg'
import { notify } from './adapters/outbox'
import { bumpKpis } from './kpis'
import { findMember, getState, nextId, pushActivity, setState, toast } from './store'

const HISTORY_MAX = 80
export const addHistory = (deal, entry) => ({ ...deal, history: [...(deal.history ?? []), { at: Date.now(), ...entry }].slice(-HISTORY_MAX) })

// Takes back what a win credited to the owner (reopening or deleting a won deal).
const uncredit = (members, deal) =>
  members.map((m) =>
    m.id === deal.ownerId ? applyKpi(applyKpi({ ...m, sales: Math.max(0, m.sales - deal.value), deals: Math.max(0, m.deals - 1) }, 'won', -1), 'revenue', -deal.value) : m,
  )

// Applies a stage change and its side effects: a win credits the owner's
// sales and makes their 3D character celebrate at the desk. `force` lets the
// details panel reopen a closed deal, which also takes the credit back.
export function moveDeal(id, stage, by = 'You', { force = false } = {}) {
  const s = getState()
  const deal = s.deals.find((d) => d.id === id)
  if (!deal || deal.stage === stage || (CLOSED.includes(deal.stage) && !force)) return
  const now = Date.now()
  const owner = findMember(deal.ownerId)
  const reopening = deal.stage === WON && stage !== WON
  notify({ type: 'task.move', id, stage, from: deal.stage }, by)

  setState((st) => ({
    deals: st.deals.map((d) => (d.id === id ? addHistory({ ...d, stage, updatedAt: now }, { kind: 'stage', from: deal.stage, to: stage, by }) : d)),
    members:
      stage === WON
        ? st.members.map((m) =>
            m.id === deal.ownerId
              ? { ...m, sales: m.sales + deal.value, deals: m.deals + 1, celebrateUntil: now + 2800, lastDeal: { amount: deal.value, at: now } }
              : m,
          )
        : reopening
          ? uncredit(st.members, deal)
          : st.members,
  }))

  // KPIs that track wins, revenue and forward moves follow the move.
  if (stage === WON) {
    bumpKpis(deal.ownerId, 'won', 1)
    bumpKpis(deal.ownerId, 'revenue', deal.value)
  }
  if (OPEN_STAGES.includes(deal.stage) && (stage === WON || OPEN_STAGES.indexOf(stage) > OPEN_STAGES.indexOf(deal.stage))) bumpKpis(deal.ownerId, 'advanced', 1)

  if (stage === WON) {
    pushActivity({ type: 'won', dealId: id, memberId: owner?.id, color: owner?.color, text: `${owner?.name} won ${deal.company}`, amount: deal.value })
    toast({ tone: 'win', title: `${owner?.name} closed ${deal.company}`, body: `${deal.title} · ${fmtMetric(deal.value)}` })
  } else if (stage === LOST) {
    pushActivity({ type: 'lost', dealId: id, memberId: owner?.id, color: owner?.color, text: `${deal.company} marked ${PACK.stages.find((x) => x.id === LOST).label.toLowerCase()}` })
  } else {
    pushActivity({ type: 'stage', dealId: id, memberId: owner?.id, color: owner?.color, text: `${by === 'You' ? 'You' : owner?.name} moved ${deal.company} to ${stage}` })
  }
}

export function advanceDeal(id, by) {
  const deal = getState().deals.find((d) => d.id === id)
  if (!deal) return
  const i = OPEN_STAGES.indexOf(deal.stage)
  if (i === -1) return
  moveDeal(id, OPEN_STAGES[i + 1] ?? WON, by)
}

export function addDeal({ id, title, company, value, ownerId, stage = OPEN_STAGES[0], ...extra }, by = 'You') {
  const now = Date.now()
  const deal = { ...extra, id: id ?? nextDealId(), title, company, value: Number(value) || 0, stage, ownerId, createdAt: now, updatedAt: now, history: [{ at: now, kind: 'created', to: stage, by }] }
  const owner = findMember(ownerId)
  setState((s) => ({ deals: [deal, ...s.deals] }))
  notify({ type: 'task.create', task: { id: deal.id, title, company, value: deal.value, stage, ownerId } }, by)
  if (by !== 'import') pushActivity({ type: 'new', dealId: deal.id, memberId: ownerId, color: owner?.color, text: `${by === 'You' ? 'You added' : `${owner?.name} added`} ${company} as a new ${PACK.terms.item}` })
  if (by === 'You') toast({ tone: 'info', title: 'Deal created', body: `${company} · ${title}` })
  return deal
}

const EDITABLE = { title: 'title', company: 'company', value: 'value', ownerId: 'owner', contact: 'contact', email: 'email', phone: 'phone', expectedClose: 'expected close' }

// Saves edits from the details panel and records which fields changed.
export function updateDeal(id, patch, by = 'You') {
  const deal = getState().deals.find((d) => d.id === id)
  if (!deal) return
  const next = { ...patch }
  if ('value' in next) next.value = Math.max(0, Number(next.value) || 0)
  const changed = Object.keys(EDITABLE).filter((k) => k in next && (next[k] ?? '') !== (deal[k] ?? ''))
  if (!changed.length) return
  notify({ type: 'task.update', id, patch: Object.fromEntries(changed.map((k) => [k, next[k]])) }, by)
  const text = `${by} edited ${changed.map((k) => EDITABLE[k]).join(', ')}`
  setState((s) => ({
    deals: s.deals.map((d) => (d.id === id ? addHistory({ ...d, ...next, updatedAt: Date.now() }, { kind: 'edit', text, by }) : d)),
  }))
}

export function addDealNote(id, text) {
  const body = text.trim()
  if (!body) return
  const note = { id: nextId(), at: Date.now(), text: body }
  setState((s) => ({ deals: s.deals.map((d) => (d.id === id ? { ...d, notes: [note, ...(d.notes ?? [])] } : d)) }))
}

export function deleteDealNote(id, noteId) {
  setState((s) => ({ deals: s.deals.map((d) => (d.id === id ? { ...d, notes: (d.notes ?? []).filter((n) => n.id !== noteId) } : d)) }))
}

export function deleteDeal(id, by = 'You') {
  const deal = getState().deals.find((d) => d.id === id)
  if (!deal) return
  notify({ type: 'task.delete', id }, by)
  setState((s) => ({
    deals: s.deals.filter((d) => d.id !== id),
    approvals: s.approvals.filter((a) => a.dealId !== id),
    emails: s.emails.filter((e) => e.dealId !== id),
    dealOpen: s.dealOpen === id ? null : s.dealOpen,
    members: deal.stage === WON ? uncredit(s.members, deal) : s.members,
  }))
  toast({ tone: 'info', title: 'Deal deleted', body: `${deal.company} · ${deal.title}` })
}

export function exportDealsCsv(deals, members) {
  const name = (id) => members.find((m) => m.id === id)?.name ?? ''
  const rows = [
    [`${cap(PACK.terms.item)} ID`, 'Title', 'Company', 'Value', 'Stage', 'Owner', 'Created', 'Updated'],
    ...deals.map((d) => [d.id, d.title, d.company, d.value, d.stage, name(d.ownerId), new Date(d.createdAt).toISOString(), new Date(d.updatedAt).toISOString()]),
  ]
  const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `${PACK.terms.items}-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}
