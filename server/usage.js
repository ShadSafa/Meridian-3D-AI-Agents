// AI usage: counts the tokens of every call the gateway makes, prices them from
// prices.json (an estimate), keeps the totals in DATA_DIR so they survive a
// restart, and applies the monthly budget. It only knows about calls made
// through this server, so also set a spend limit with your AI provider.
import fs from 'node:fs'
import { readJson, writeJson } from './store.js'

const FILE = 'usage.json'

export const AGENTS = ['rep', 'hady', 'coach', 'other']
export const JOBS = ['deal', 'email', 'coach', 'chat', 'document', 'other']

function loadFile() {
  try {
    return JSON.parse(fs.readFileSync(new URL('./prices.json', import.meta.url), 'utf8'))
  } catch {
    return {}
  }
}
let prices = loadFile().models ?? {}
// Dollars for one web search (the provider charges per search on top of the tokens).
let perSearch = Number(loadFile().webSearchPerCall) || 0
export const priceTable = () => prices
export const setPrices = (table, search = perSearch) => {
  prices = table
  perSearch = search
}

// The price entry for a model: the longest key the name starts with, ignoring a "provider/" prefix.
export function priceFor(model, table = prices) {
  const name = String(model ?? '').toLowerCase()
  const bare = name.includes('/') ? name.slice(name.lastIndexOf('/') + 1) : name
  const key = Object.keys(table)
    .filter((k) => bare.startsWith(k.toLowerCase()))
    .sort((a, b) => b.length - a.length)[0]
  return key ? table[key] : null
}

// Dollars for a call, or null when the model has no price.
export function costOf(model, input, output, table = prices) {
  const p = priceFor(model, table)
  if (!p) return null
  return ((Number(input) || 0) * (p.in ?? 0) + (Number(output) || 0) * (p.out ?? 0)) / 1_000_000
}

// ---- budget ----
export const WARN_AT = 0.8

// off: no budget set. ok < 80%. warn 80-99%. At 100%: stopped (AI calls are
// refused and the built-in text is used) or over (keeps going, still warns).
export function budgetState(budget, spent) {
  const monthly = Number(budget?.monthly) || 0
  if (monthly <= 0) return { state: 'off', pct: 0 }
  const pct = spent / monthly
  if (pct >= 1) return { state: budget.atLimit === 'stop' ? 'stopped' : 'over', pct }
  return { state: pct >= WARN_AT ? 'warn' : 'ok', pct }
}

// ---- dates (server local time) ----
const pad = (n) => String(n).padStart(2, '0')
export const dayKey = (t = Date.now()) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
export const monthKey = (t = Date.now()) => dayKey(t).slice(0, 7)

// ---- stored data ----
// buckets: "day|model|agent|who|job" -> { day, model, agent, who, job, calls, input, output, failed, cost, unpriced }
let data = null
let timer = null

const fresh = () => ({ v: 1, budget: { monthly: 0, atLimit: 'warn' }, buckets: {}, blocked: 0, lastError: null })

function load() {
  if (data) return data
  const saved = readJson(FILE)
  data = saved && typeof saved === 'object' ? { ...fresh(), ...saved, budget: { ...fresh().budget, ...saved.budget } } : fresh()
  data.buckets = compact(data.buckets)
  return data
}

function save() {
  if (timer) return
  timer = setTimeout(flush, 1500)
  timer.unref?.()
}

export function flush() {
  if (timer) clearTimeout(timer)
  timer = null
  if (data) writeJson(FILE, data)
  flushLog()
}
process.on('exit', () => {
  if (timer) flush()
})

// Test hook: forget everything.
export function resetUsage() {
  if (timer) clearTimeout(timer)
  timer = null
  data = fresh()
  log = []
}

// Buckets older than 120 days lose the agent's name so the file stays small;
// their totals are kept.
export function compact(buckets, now = Date.now(), keepDays = 120) {
  const cut = dayKey(now - keepDays * 86_400_000)
  const out = {}
  for (const b of Object.values(buckets)) {
    const old = b.day < cut
    const row = old ? { ...b, who: '' } : b
    const key = [row.day, row.model, row.agent, row.who, row.job].join('|')
    const into = out[key]
    if (!into) out[key] = { ...row }
    else {
      for (const f of ['calls', 'input', 'output', 'failed', 'cost', 'unpriced', 'searches']) into[f] = (into[f] ?? 0) + (row[f] ?? 0)
    }
  }
  return out
}

const clean = (s, max = 40) => String(s ?? '').replace(/[\r\n|]+/g, ' ').trim().slice(0, max)

// What the dashboard says about a call. Anything else becomes "other".
export function cleanMeta(meta = {}) {
  return {
    agent: AGENTS.includes(meta?.agent) ? meta.agent : 'other',
    job: JOBS.includes(meta?.job) ? meta.job : 'other',
    who: clean(meta?.who),
    task: clean(meta?.task, 80),
    activity: clean(meta?.activity, 120),
  }
}

// ---- the call log: one entry per call, newest last, the latest LOG_MAX kept ----
const LOG_FILE = 'usage-log.json'
export const LOG_MAX = 3000
let log = null
let logTimer = null

function loadLog() {
  if (log) return log
  const saved = readJson(LOG_FILE)
  log = Array.isArray(saved) ? saved.slice(-LOG_MAX) : []
  return log
}

export function flushLog() {
  if (logTimer) clearTimeout(logTimer)
  logTimer = null
  if (log) writeJson(LOG_FILE, log)
}
process.on('exit', () => {
  if (logTimer) flushLog()
})

function addLog(entry) {
  const l = loadLog()
  l.push(entry)
  if (l.length > LOG_MAX + 200) l.splice(0, l.length - LOG_MAX)
  if (!logTimer) {
    logTimer = setTimeout(flushLog, 1500)
    logTimer.unref?.()
  }
}

// The latest calls, newest first. Costs are estimates.
export function callLog(limit = 200) {
  const n = Math.max(1, Math.min(LOG_MAX, Number(limit) || 200))
  return loadLog().slice(-n).reverse()
}

// Adds one call. `failed` calls count as calls but have no tokens.
export function record({ model, agent = 'other', who = '', job = 'other', task = '', activity = '', input = 0, output = 0, searches = 0, failed = false, error = '' }, now = Date.now()) {
  const d = load()
  const day = dayKey(now)
  const key = [day, model, agent, who, job].join('|')
  const b = (d.buckets[key] ??= { day, model: String(model ?? ''), agent, who, job, calls: 0, input: 0, output: 0, failed: 0, cost: 0, unpriced: 0 })
  b.calls++
  if (failed) {
    b.failed++
    d.lastError = { at: now, message: clean(error, 200) }
  } else {
    b.input += Number(input) || 0
    b.output += Number(output) || 0
    const cost = costOf(model, input, output)
    b.searches = (b.searches ?? 0) + (Number(searches) || 0)
    if (cost == null) b.unpriced++
    else b.cost += cost + (Number(searches) || 0) * perSearch
  }
  save()
  const priced = !failed && costOf(model, input, output) != null
  addLog({
    at: now,
    agent,
    who,
    job,
    task,
    activity,
    model: String(model ?? ''),
    input: failed ? 0 : Number(input) || 0,
    output: failed ? 0 : Number(output) || 0,
    searches: failed ? 0 : Number(searches) || 0,
    cost: priced ? costOf(model, input, output) + (Number(searches) || 0) * perSearch : failed ? 0 : null,
    ...(failed ? { failed: true, error: clean(error, 120) } : {}),
  })
}

export function recordBlocked() {
  load().blocked++
  save()
}

const sum = (rows) => rows.reduce((t, b) => ({ calls: t.calls + b.calls, input: t.input + b.input, output: t.output + b.output, failed: t.failed + b.failed, cost: t.cost + b.cost, unpriced: t.unpriced + b.unpriced, searches: t.searches + (b.searches ?? 0) }), { calls: 0, input: 0, output: 0, failed: 0, cost: 0, unpriced: 0, searches: 0 })

export const monthSpend = (now = Date.now()) => sum(Object.values(load().buckets).filter((b) => b.day.startsWith(monthKey(now)))).cost

export function budgetStatus(now = Date.now()) {
  const d = load()
  return budgetState(d.budget, monthSpend(now))
}

export function setBudget({ monthly, atLimit }) {
  const d = load()
  const m = Number(monthly)
  if (!Number.isFinite(m) || m < 0 || m > 1_000_000) throw Object.assign(new Error('The budget must be a number of dollars, 0 or more.'), { status: 400 })
  if (atLimit !== 'stop' && atLimit !== 'warn') throw Object.assign(new Error('Choose what happens at 100%: stop or warn.'), { status: 400 })
  d.budget = { monthly: Math.round(m * 10_000) / 10_000, atLimit }
  save()
  return d.budget
}

const group = (rows, by) => {
  const map = new Map()
  for (const b of rows) {
    const k = by(b)
    map.set(k, [...(map.get(k) ?? []), b])
  }
  return [...map].map(([name, list]) => ({ name, ...sum(list) })).sort((a, b) => b.cost - a.cost || b.calls - a.calls)
}

export function summary(now = Date.now()) {
  const d = load()
  const all = Object.values(d.buckets)
  const today = dayKey(now)
  const month = monthKey(now)
  const monthRows = all.filter((b) => b.day.startsWith(month))
  const spent = sum(monthRows).cost
  const dt = new Date(now)
  const daysIn = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate()
  // Spend so far, spread over the days that have passed (at least one), out to month end.
  const projected = spent > 0 ? (spent / Math.max(dt.getDate() - 1 + (dt.getHours() * 60 + dt.getMinutes()) / 1440, 1)) * daysIn : 0
  const days = []
  for (let i = 13; i >= 0; i--) {
    const k = dayKey(now - i * 86_400_000)
    days.push({ day: k, ...sum(all.filter((b) => b.day === k)) })
  }
  const bud = budgetState(d.budget, spent)
  return {
    estimate: true,
    budget: { ...d.budget, ...bud, spent, projected },
    today: sum(all.filter((b) => b.day === today)),
    month: sum(monthRows),
    all: sum(all),
    byAgent: group(monthRows, (b) => b.agent),
    byWho: group(monthRows, (b) => b.who || b.agent).slice(0, 12),
    byJob: group(monthRows, (b) => b.job),
    byModel: group(monthRows, (b) => b.model),
    days,
    failed: { count: sum(all).failed, last: d.lastError },
    blocked: d.blocked,
  }
}
