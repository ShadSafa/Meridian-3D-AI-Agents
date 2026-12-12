import { CLOSED, LOST, OPEN_STAGES, WON, nextDealId } from './data/crm'
import { PACK, cap } from './pack'
import { fmtMoney } from './lib/stats'
import { findMember, getState, pushActivity, setState, toast } from './store'

// Applies a stage change and its side effects: a win credits the owner's
// sales and makes their 3D character celebrate at the desk.
export function moveDeal(id, stage, by = 'You') {
  const s = getState()
  const deal = s.deals.find((d) => d.id === id)
  if (!deal || deal.stage === stage || CLOSED.includes(deal.stage)) return
  const now = Date.now()
  const owner = findMember(deal.ownerId)

  setState((st) => ({
    deals: st.deals.map((d) => (d.id === id ? { ...d, stage, updatedAt: now } : d)),
    members:
      stage === WON
        ? st.members.map((m) =>
            m.id === deal.ownerId
              ? { ...m, sales: m.sales + deal.value, deals: m.deals + 1, celebrateUntil: now + 2800, lastDeal: { amount: deal.value, at: now } }
              : m,
          )
        : st.members,
  }))

  if (stage === WON) {
    pushActivity({ type: 'won', dealId: id, memberId: owner?.id, color: owner?.color, text: `${owner?.name} won ${deal.company}`, amount: deal.value })
    toast({ tone: 'win', title: `${owner?.name} closed ${deal.company}`, body: `${deal.title} · ${fmtMoney(deal.value)}` })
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

export function addDeal({ title, company, value, ownerId, stage = OPEN_STAGES[0] }, by = 'You') {
  const now = Date.now()
  const deal = { id: nextDealId(), title, company, value: Number(value) || 0, stage, ownerId, createdAt: now, updatedAt: now }
  const owner = findMember(ownerId)
  setState((s) => ({ deals: [deal, ...s.deals] }))
  pushActivity({ type: 'new', dealId: deal.id, memberId: ownerId, color: owner?.color, text: `${by === 'You' ? 'You added' : `${owner?.name} added`} ${company} as a new ${PACK.terms.item}` })
  if (by === 'You') toast({ tone: 'info', title: 'Deal created', body: `${company} · ${title}` })
  return deal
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
