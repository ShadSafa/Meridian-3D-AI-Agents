import { isOnCall, minutesLeft } from '../calls'
import { PACK, cap } from '../pack'
import { isMoney, metric } from '../metrics'
import { SALES_LOSTS, SALES_OPEN, SALES_WON, isLostStage, isSalesWon, pipelineOfStage } from '../data/crm'
import { collectedByMonth, paymentsByMonth, proposedByMonth, toSeries } from './chartMonths'
import { amountHolders } from '../amounts'
import { collectedOf, owedOf, realizedOf } from './attendees'
import { PAST_REVENUE, PAST_TARGET } from '../data/team'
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

export function statusOf(member, { nova }, now) {
  if (now < member.celebrateUntil) return { label: `${cap(PACK.terms.item)} closed!`, tone: 'win' }
  if (nova.mode === 'guiding' && nova.targetId === member.id) return { label: `${PACK.coach.name} coaching`, tone: 'ai' }
  if (now < member.guidedUntil) return { label: `Boosted by ${PACK.coach.name}`, tone: 'ai' }
  if (isOnCall(member, now)) return { label: `On a call · ${minutesLeft(member, now)} min left`, tone: 'call' }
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

// Which cards hold their deal's amount (see src/amounts.js): a card opened by a sales card is not counted again.
const isSalesStage = (st) => SALES_OPEN.includes(st) || SALES_WON.includes(st) || SALES_LOSTS.includes(st)
export const holdersOf = (deals) => amountHolders(deals, isSalesStage)

export function pipelineStats(allDeals) {
  const { holders } = holdersOf(allDeals)
  const deals = allDeals.filter((d) => !isSalesStage(d.stage) || holders.has(d.id))
  const byStage = {}
  for (const d of deals) {
    byStage[d.stage] ??= { count: 0, value: 0 }
    byStage[d.stage].count++
    // Offices that track attendees: an open proposal's value is what is still to be collected.
    byStage[d.stage].value += PACK.attendees && SALES_OPEN.includes(d.stage) ? Math.max(0, d.value - collectedOf(d)) : d.value
  }
  const get = (stage) => byStage[stage] ?? { count: 0, value: 0 }
  // Open totals cover every sales pipeline, not only the main one (see SALES_PIPELINES).
  const open = SALES_OPEN.reduce(
    (acc, st) => ({ count: acc.count + get(st).count, value: acc.value + get(st).value }),
    { count: 0, value: 0 },
  )
  const lost = SALES_LOSTS.reduce((acc, st) => ({ count: acc.count + get(st).count, value: acc.value + get(st).value }), { count: 0, value: 0 })
  // Money really received: attendee payments in offices that track them, else won values.
  const realized = (d) => realizedOf(d, d.stage, Boolean(PACK.attendees))
  const won = { count: SALES_WON.reduce((n, st) => n + get(st).count, 0), value: deals.filter((d) => isSalesWon(d.stage)).reduce((s, d) => s + realized(d), 0) }
  const collected = allDeals.reduce((s, d) => s + realized(d), 0)
  const outstanding = PACK.attendees ? deals.filter((d) => SALES_OPEN.includes(d.stage) || isSalesWon(d.stage)).reduce((s, d) => s + owedOf(d), 0) : 0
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

// Money that really arrived, by how many months ago (0 = this month). Attendee
// payments count on the day they were recorded; a won proposal without attendees
// counts its value on the day it was won. Only credited money is included, so
// the months always add up to what the leaderboard shows.
export function monthlyCredits(deals, now = new Date()) {
  const out = {}
  const { holders } = holdersOf(deals)
  const add = (at, amount) => {
    if (!(amount > 0) || !at) return
    const d = new Date(at)
    const back = (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth())
    out[Math.max(0, back)] = (out[Math.max(0, back)] ?? 0) + amount
  }
  for (const d of deals) {
    for (const a of d.attendees ?? []) for (const p of a.payments ?? []) if (p.credited !== false) add(p.at, Number(p.amount))
    if (isSalesWon(d.stage) && holders.has(d.id)) add([...(d.history ?? [])].reverse().find((h) => h.kind === 'stage' && h.to === d.stage)?.at ?? d.updatedAt, d.winCredit ?? d.value)
  }
  return out
}

// The 12-month revenue and target series for the charts. Other offices use the
// demo history plus this month's total. Offices that track attendees layer the
// real money on the demo history month by month, and this month shows what is
// left of the team total, so the last point always equals the headline figure.
export function revenueSeries(totals, credits = {}) {
  const past = PAST_REVENUE.map((v, i) => v + (PACK.attendees ? credits[11 - i] ?? 0 : 0))
  const earlier = PACK.attendees ? Object.entries(credits).reduce((s, [back, v]) => (Number(back) > 0 ? s + v : s), 0) : 0
  const current = Math.max(0, totals.sales - earlier)
  return { revenue: [...past, current], targets: [...PAST_TARGET, totals.target], prev: past[past.length - 1] }
}

// The twelve monthly targets ending `shift` months back. Only this month's target is the live one; earlier months use the
// history, and months before it reuse its oldest value.
export function targetsWindow(totals, shift = 0) {
  return Array.from({ length: 12 }, (_, i) => {
    const back = 11 - i + shift
    return back === 0 ? totals.target : PAST_TARGET[Math.max(0, 11 - back)]
  })
}

// "Mar", "Apr"... for the twelve months ending `shift` months back, and the name of the last one ("March 2026").
export function monthLabels(shift = 0, now = new Date()) {
  const at = (i) => new Date(now.getFullYear(), now.getMonth() - shift - 11 + i, 1)
  return { short: Array.from({ length: 12 }, (_, i) => at(i).toLocaleString('en-US', { month: 'short' })), last: at(11).toLocaleString('en-US', { month: 'long' }), year: at(11).getFullYear() }
}

// The wall chart, when the pack asks for it (`chart` in the pack): twelve months of what was proposed, what was signed
// (the fee of every sales card in the month it was signed) and what was collected (money actually received: invoices that
// reached their paid step and attendee payments), with the target. null for a pack with no `chart`: the older chart is drawn.
// `shift` moves the window back by that many months: twelve months ending `shift` months ago.
export function chartSeries(deals, totals, now = new Date(), shift = 0) {
  const cfg = PACK.chart
  if (!cfg) return null
  now = new Date(now.getFullYear(), now.getMonth() - shift, 1)
  const targets = targetsWindow(totals, shift)
  const { holders } = holdersOf(deals)
  const signed = toSeries(collectedByMonth(deals, (d) => isSalesWon(d.stage) && holders.has(d.id), now))
  const invoices = toSeries(
    collectedByMonth(deals, (d) => {
      const p = pipelineOfStage(d.stage)
      return (cfg.collected ?? []).includes(p.id) && d.stage === p.won
    }, now),
  )
  const paid = toSeries(paymentsByMonth(deals, now))
  const collected = invoices.map((v, i) => v + paid[i])
  const proposed = toSeries(proposedByMonth(deals, (d) => (cfg.proposed ?? []).includes(pipelineOfStage(d.stage).id) && !isLostStage(d.stage), now))
  return { proposed, signed, collected, targets }
}
