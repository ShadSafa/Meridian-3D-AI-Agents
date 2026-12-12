import { applyKpi, fmtKpi } from './agentCfg'
import { fmtMoney } from './lib/stats'
import { findMember, pushActivity, toast, updateMember } from './store'

// Moves every KPI of `memberId` that tracks `event` (worked, emails, advanced,
// won, revenue) and announces any that just reached their target.
export function bumpKpis(memberId, event, amount = 1) {
  const before = findMember(memberId)
  if (!before?.kpis?.some((k) => k.source === event)) return
  const after = applyKpi(before, event, amount)
  updateMember(memberId, { kpis: after.kpis })
  for (const k of after.kpis) {
    const was = before.kpis.find((x) => x.id === k.id)
    if (k.source !== event || !(k.target > 0) || !was || was.value >= k.target || k.value < k.target) continue
    const text = `${before.name} hit the ${k.label || 'KPI'} target (${fmtKpi(k, fmtMoney)})`
    pushActivity({ type: 'kpi', memberId, color: before.color, text })
    toast({ tone: 'win', title: 'KPI target reached', body: text })
  }
}
