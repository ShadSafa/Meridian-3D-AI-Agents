import { PACK, cap } from '../pack'
import { isMoney, metric } from '../metrics'
import { LOST, OPEN_STAGES, WON } from '../data/crm'
import { collectedOf, owedOf, realizedOf } from './attendees'
let money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
let symbol = '$'

export function setMoneyFormat(currency = 'USD', locale = 'en-US') {
  try {
    money = new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 0 })
    symbol = money.formatToParts(0).find((p) => p.type === 'currency')?.value ?? currency
  } catch {
    // Unknown currency code: keep the previous format.
  }
}

export const fmtMoney = (n) => money.format(n)

export function fmtShort(n) {
  if (n >= 1e6) return `${symbol}${(n / 1e6).toFixed(2)}M`
  if (n >= 1e3) return `${symbol}${(n / 1e3).toFixed(1)}k`
  return `${symbol}${Math.round(n)}`
}

// The office's main figure (revenue, tickets resolved...) in the pack's unit.
export const fmtMetric = (n) => (isMoney() ? money.format(n) : `${Math.round(n).toLocaleString()}${metric().suffix}`)

export function fmtMetricShort(n) {
  if (isMoney()) return fmtShort(n)
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}k`
  return String(Math.round(n))
}

export const pctOf = (value, total) => (total ? Math.round((value / total) * 100) : 0)

export const ranked = (members) => [...members].sort((a, b) => b.sales - a.sales)

// ---- Custom KPIs (Agent Config → KPIs) ----
// Agents can carry any KPIs. Ones sharing a name and unit are the same KPI
// across the team, so they can be ranked and totalled.
export const kpiKey = (k) => `${String(k.label ?? '').trim().toLowerCase()}|${k.unit}`

export function kpiCatalog(members) {
  const map = new Map()
  for (const m of members) {
    for (const k of m.kpis ?? []) {
      if (!String(k.label ?? '').trim()) continue
      const key = kpiKey(k)
      const row = map.get(key) ?? { key, label: k.label.trim(), unit: k.unit, value: 0, target: 0, count: 0 }
      row.value += Number(k.value) || 0
      row.target += Number(k.target) || 0
      row.count += 1
      map.set(key, row)
    }
  }
  // Percentages average across agents; numbers and money add up.
  return [...map.values()].map((r) => (r.unit === 'percent' ? { ...r, value: Math.round(r.value / r.count), target: Math.round(r.target / r.count) } : r))
}

export const kpiOf = (member, key) => (member.kpis ?? []).find((k) => kpiKey(k) === key)

// Members ranked by revenue ('sales') or by one KPI key. Agents without that KPI go last.
export function rankedBy(members, by = 'sales') {
  if (by === 'sales') return ranked(members)
  const val = (m) => (kpiOf(m, by) ? Number(kpiOf(m, by).value) || 0 : -1)
  return [...members].sort((a, b) => val(b) - val(a))
}

export function teamTotals(members) {
  const sales = members.reduce((sum, m) => sum + m.sales, 0)
  const target = members.reduce((sum, m) => sum + m.target, 0)
  const deals = members.reduce((sum, m) => sum + m.deals, 0)
  const calls = members.reduce((sum, m) => sum + m.calls, 0)
  return { sales, target, deals, calls, avgDeal: deals ? sales / deals : 0, progress: pctOf(sales, target) }
}

export function statusOf(member, { meeting, nova }, now) {
  if (now < member.celebrateUntil) return { label: `${cap(PACK.terms.item)} closed!`, tone: 'win' }
  if (meeting) return { label: 'In meeting', tone: 'meet' }
  if (nova.mode === 'guiding' && nova.targetId === member.id) return { label: `${PACK.coach.name} coaching`, tone: 'ai' }
  if (now < member.guidedUntil) return { label: `Boosted by ${PACK.coach.name}`, tone: 'ai' }
  return member.task === 'calling' ? { label: 'On a call', tone: 'call' } : { label: 'Working', tone: 'work' }
}

export function timeAgo(at, now) {
  const s = Math.max(0, Math.round((now - at) / 1000))
  if (s < 5) return 'just now'
  if (s < 60) return `${s}s ago`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}

// Small deterministic PRNG, so render code can scatter things without Math.random.
export function seeded(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function pipelineStats(deals) {
  const byStage = {}
  for (const d of deals) {
    byStage[d.stage] ??= { count: 0, value: 0 }
    byStage[d.stage].count++
    // Offices that track attendees: an open proposal's value is what is still to be collected.
    byStage[d.stage].value += PACK.attendees && OPEN_STAGES.includes(d.stage) ? Math.max(0, d.value - collectedOf(d)) : d.value
  }
  const get = (stage) => byStage[stage] ?? { count: 0, value: 0 }
  const open = OPEN_STAGES.reduce(
    (acc, st) => ({ count: acc.count + get(st).count, value: acc.value + get(st).value }),
    { count: 0, value: 0 },
  )
  const lost = get(LOST)
  // Money really received: attendee payments in offices that track them, else won values.
  const realized = (d) => realizedOf(d, WON, Boolean(PACK.attendees))
  const won = { count: get(WON).count, value: deals.filter((d) => d.stage === WON).reduce((s, d) => s + realized(d), 0) }
  const collected = deals.reduce((s, d) => s + realized(d), 0)
  const outstanding = PACK.attendees ? deals.filter((d) => OPEN_STAGES.includes(d.stage) || d.stage === WON).reduce((s, d) => s + owedOf(d), 0) : 0
  return { get, open, won, lost, collected, outstanding, winRate: pctOf(won.count, won.count + lost.count) }
}

const dateFmt = new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
export const fmtDate = (t) => dateFmt.format(t)

export function greeting(date = new Date()) {
  const h = date.getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

export const initials = (name) =>
  name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
