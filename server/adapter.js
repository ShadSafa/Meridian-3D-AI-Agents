// Connects the dashboard to a client's own system (CRM, helpdesk, n8n flow...).
//   ADAPTER=mock   (default) the built-in demo data; nothing is called
//   ADAPTER=rest   pull the team and tasks from ADAPTER_URL, send commands back,
//                  and accept pushed events on POST /api/webhook
// Keys stay here on the server: the browser only talks to /api/adapter/*.
import crypto from 'node:crypto'
import { readJson, writeJson } from './store.js'

const TYPE = (process.env.ADAPTER ?? 'mock').toLowerCase() === 'rest' ? 'rest' : 'mock'
const URL_BASE = (process.env.ADAPTER_URL ?? '').replace(/\/+$/, '')
const TOKEN = process.env.ADAPTER_TOKEN ?? ''
const POLL = Math.max(5, Number(process.env.ADAPTER_POLL_SECONDS ?? 30) || 30)
const WEBHOOK_TOKEN = process.env.WEBHOOK_TOKEN ?? ''
const TIMEOUT = 10_000

export const EVENT_TYPES = ['task.upsert', 'task.move', 'task.delete', 'agent.upsert', 'agent.update']

export const adapterInfo = () => ({ type: TYPE === 'rest' && URL_BASE ? 'rest' : 'mock', poll: POLL, webhook: Boolean(WEBHOOK_TOKEN), writable: TYPE === 'rest' && Boolean(URL_BASE) })

export function webhookAllowed(req) {
  if (!WEBHOOK_TOKEN) return false
  const given = Buffer.from((req.headers.authorization ?? '').replace(/^Bearer\s+/i, ''))
  const want = Buffer.from(WEBHOOK_TOKEN)
  return given.length === want.length && crypto.timingSafeEqual(given, want)
}

async function call(method, path, body) {
  if (!adapterInfo().writable) throw Object.assign(new Error('No external system is connected (set ADAPTER=rest and ADAPTER_URL).'), { status: 404 })
  let res
  try {
    res = await fetch(`${URL_BASE}${path}`, {
      method,
      headers: { accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}), ...(TOKEN ? { authorization: `Bearer ${TOKEN}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT),
    })
  } catch {
    throw Object.assign(new Error('The connected system did not answer.'), { status: 502 })
  }
  if (!res.ok) throw Object.assign(new Error(`The connected system answered ${res.status}.`), { status: 502 })
  return res.status === 204 ? {} : res.json().catch(() => ({}))
}

const list = (data, key) => (Array.isArray(data) ? data : (data?.[key] ?? data?.data ?? data?.items ?? []))

// What the external system has right now: { agents: [...], tasks: [...] } as it sent them.
export async function fetchSnapshot() {
  const [agents, tasks] = await Promise.all([call('GET', '/agents'), call('GET', '/tasks')])
  return { agents: list(agents, 'agents'), tasks: list(tasks, 'tasks') }
}

export function sendCommand(command) {
  if (!command || typeof command.type !== 'string' || command.type.length > 40) throw Object.assign(new Error('A command needs a type.'), { status: 400 })
  return call('POST', '/commands', command)
}

// ---- pushed events (webhook) ----
// Kept on disk until a browser has applied them, so nothing is lost when no one
// has the dashboard open. Cap: 500.
let feed = readJson('feed.json', { seq: 0, acked: 0, events: [] })
const listeners = new Set()
export const onFeed = (fn) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function pushEvents(events) {
  if (!Array.isArray(events) || events.length === 0 || events.length > 100) throw Object.assign(new Error('Send between 1 and 100 events.'), { status: 400 })
  const clean = events.map((e) => {
    if (!e || typeof e !== 'object' || !EVENT_TYPES.includes(e.type)) throw Object.assign(new Error(`Unknown event type. Use one of: ${EVENT_TYPES.join(', ')}.`), { status: 400 })
    return e
  })
  const at = Date.now()
  for (const e of clean) feed.events.push({ ...e, seq: ++feed.seq, at })
  feed.events = feed.events.slice(-500)
  writeJson('feed.json', feed)
  for (const fn of listeners) fn({ seq: feed.seq })
  return { accepted: clean.length, seq: feed.seq }
}

export const pendingEvents = () => feed.events.filter((e) => e.seq > feed.acked)

export function ackEvents(seq) {
  const n = Number(seq)
  if (!Number.isFinite(n) || n <= feed.acked) return feed.acked
  feed.acked = Math.min(n, feed.seq)
  feed.events = feed.events.filter((e) => e.seq > feed.acked)
  writeJson('feed.json', feed)
  return feed.acked
}
