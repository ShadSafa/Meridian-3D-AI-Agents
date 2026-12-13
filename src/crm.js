import { CLOSED, LOST, OPEN_STAGES, WON, nextDealId } from './data/crm'
import { PACK, cap } from './pack'
import { fmtMetric } from './lib/stats'
import { applyKpi } from './agentCfg'
import { notify } from './adapters/outbox'
import { deleteBlob } from './docs/blobs'
import { bumpKpis } from './kpis'
import { findMember, getState, nextId, pushActivity, setState, toast } from './store'

const HISTORY_MAX = 80
export const addHistory = (deal, entry) => ({ ...deal, history: [...(deal.history ?? []), { at: Date.now(), ...entry }].slice(-HISTORY_MAX) })

// Offices that track attendees (pack flag "attendees") count money when it
// arrives: each recorded payment credits the owner, and winning such a
// proposal credits nothing extra. Other proposals credit their value on a win.
export const paysByAttendees = (deal) => Boolean(PACK.attendees) && (deal.attendees?.length ?? 0) > 0
// What a win credited. Older saved deals have no `winCredit`: they credited their value.
export const winCreditOf = (deal) => (deal.stage === WON || deal.winCredit != null ? (deal.winCredit ?? deal.value) : 0)

// Takes back what a win credited to the owner (reopening or deleting a won deal).
// `withPayments` also takes back the attendee payments that were credited (deleting).
const uncredit = (members, deal, withPayments = false) => {
  const amount = winCreditOf(deal) + (withPayments ? creditedPayments(deal) : 0)
  return members.map((m) =>
    m.id === deal.ownerId
      ? applyKpi(applyKpi({ ...m, sales: Math.max(0, m.sales - amount), deals: Math.max(0, m.deals - (deal.stage === WON ? 1 : 0)) }, 'won', deal.stage === WON ? -1 : 0), 'revenue', -amount)
      : m,
  )
}

// Sum of attendee payments that were credited to the owner's figure.
export const creditedPayments = (deal) =>
  (deal.attendees ?? []).reduce((sum, a) => sum + (a.payments ?? []).reduce((t, p) => (p.credited === false ? t : t + (Number(p.amount) || 0)), 0), 0)

// Moves a credited amount between members (a payment arrives, is removed, or the owner changes).
export function creditOwner(ownerId, delta) {
  if (!delta) return
  setState((st) => ({ members: st.members.map((m) => (m.id === ownerId ? applyKpi({ ...m, sales: Math.max(0, m.sales + delta) }, 'revenue', delta) : m)) }))
  if (delta > 0) bumpKpis(ownerId, 'revenue', delta)
}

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
  const credit = stage === WON ? (paysByAttendees(deal) ? 0 : deal.value) : 0
  notify({ type: 'task.move', id, stage, from: deal.stage }, by)

  setState((st) => ({
    deals: st.deals.map((d) => (d.id === id ? addHistory({ ...d, stage, updatedAt: now, ...(stage === WON ? { winCredit: credit } : reopening ? { winCredit: undefined } : {}) }, { kind: 'stage', from: deal.stage, to: stage, by }) : d)),
    members:
      stage === WON
        ? st.members.map((m) =>
            m.id === deal.ownerId
              ? { ...m, sales: m.sales + credit, deals: m.deals + 1, celebrateUntil: now + 2800, lastDeal: { amount: paysByAttendees(deal) ? creditedPayments(deal) || deal.value : deal.value, at: now } }
              : m,
          )
        : reopening
          ? uncredit(st.members, deal)
          : st.members,
  }))

  // KPIs that track wins, revenue and forward moves follow the move.
  if (stage === WON) {
    bumpKpis(deal.ownerId, 'won', 1)
    bumpKpis(deal.ownerId, 'revenue', credit)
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

const EDITABLE = { title: 'title', company: 'company', value: 'value', ownerId: 'owner', contact: 'contact', courseId: 'course', trainers: 'trainers', milestones: 'timeline', email: 'email', phone: 'phone', expectedClose: 'expected close' }

// Saves edits from the details panel and records which fields changed.
export function updateDeal(id, patch, by = 'You') {
  const deal = getState().deals.find((d) => d.id === id)
  if (!deal) return
  const next = { ...patch }
  if ('value' in next) next.value = Math.max(0, Number(next.value) || 0)
  const changed = Object.keys(EDITABLE).filter((k) => k in next && JSON.stringify(next[k] ?? '') !== JSON.stringify(deal[k] ?? ''))
  if (!changed.length) return
  notify({ type: 'task.update', id, patch: Object.fromEntries(changed.map((k) => [k, next[k]])) }, by)
  if (next.ownerId && next.ownerId !== deal.ownerId) transferCredit(deal, next.ownerId)
  const text = `${by} edited ${changed.map((k) => EDITABLE[k]).join(', ')}`
  setState((s) => ({
    deals: s.deals.map((d) => (d.id === id ? addHistory({ ...d, ...next, updatedAt: Date.now() }, { kind: 'edit', text, by }) : d)),
  }))
}

// A new owner takes over the money already credited for this deal.
function transferCredit(deal, toId) {
  const amount = winCreditOf(deal) + creditedPayments(deal)
  if (!amount) return
  setState((st) => ({
    members: st.members.map((m) =>
      m.id === deal.ownerId ? { ...m, sales: Math.max(0, m.sales - amount) } : m.id === toId ? { ...m, sales: m.sales + amount } : m,
    ),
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
  for (const f of deal.files ?? []) for (const v of f.versions) deleteBlob(v.blobId)
  setState((s) => ({
    deals: s.deals.filter((d) => d.id !== id),
    approvals: s.approvals.filter((a) => a.dealId !== id),
    emails: s.emails.filter((e) => e.dealId !== id),
    dealOpen: s.dealOpen === id ? null : s.dealOpen,
    members: uncredit(s.members, deal, true),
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
