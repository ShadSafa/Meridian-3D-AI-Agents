import { apiJson } from './lib/http'
import { session } from './session'
import { allOps, applyIncoming, applyResults, entriesOf, keyOf, syncedFrom } from './lib/recordSync'
import { applyWorkspace, getState, persistable, subscribe, toast, TRANSIENT } from './store'

// Keeps this browser and the Meridian server in step so everyone sees the
// same team and pipeline.
//   - changes here are sent to the server a moment after they happen
//   - changes from other people arrive over a live connection (SSE)
//   - if two people save at the same moment, the server keeps the first and
//     this browser takes the server's version
//   - one browser at a time (the "runner") drives the AI agents and the demo
//     simulation, so a second visitor doesn't do the work twice
const SEND_DELAY = 900
const clientId = Math.random().toString(36).slice(2)
let leader = false
let timer
let lastJson = ''
let sending = false
let again = false
let started = false

export const isLeader = () => !session.server || leader

const snapshot = () => JSON.stringify(persistable(getState()))

async function pull() {
  const ws = await apiJson('GET', '/api/workspace')
  if (!ws.data) return
  session.rev = ws.rev
  applyWorkspace(ws.data)
  lastJson = snapshot()
}

async function push() {
  if (sending) {
    again = true
    return
  }
  const json = snapshot()
  if (json === lastJson) return
  sending = true
  try {
    const res = await apiJson('PUT', '/api/workspace', { rev: session.rev, data: JSON.parse(json), clientId })
    session.rev = res.rev
    lastJson = json
  } catch (err) {
    if (err.status === 409 && err.data?.workspace) {
      session.rev = err.data.workspace.rev
      applyWorkspace(err.data.workspace.data)
      lastJson = snapshot()
      toast({ tone: 'info', title: 'Updated', body: `${err.data.workspace.updatedBy ?? 'Someone'} saved at the same time, so you're seeing their version.` })
    } else if (err.status === 401) location.reload()
  } finally {
    sending = false
    if (again) {
      again = false
      schedule()
    }
  }
}

const schedule = () => {
  clearTimeout(timer)
  timer = setTimeout(push, SEND_DELAY)
}

async function renewLease() {
  try {
    leader = (await apiJson('POST', '/api/lease', { clientId })).leader
  } catch {
    // Offline for a moment: keep the previous role.
  }
}

// ---- per-record mode (server with record tables) ----
// Only the records that changed are sent; changes from others are folded in record by record, so two people editing
// different cards (or different fields of one card) never lose each other's work.
let synced = null
let seq = 0
let busy = Promise.resolve()
const inQueue = (fn) => (busy = busy.then(fn, fn).catch(() => {}))

const stripMember = (m) => Object.fromEntries(Object.entries(m).filter(([k]) => !TRANSIENT.includes(k)))
const workingCopy = () => {
  const s = getState()
  return { members: s.members.map(stripMember), deals: [...s.deals], emails: [...s.emails], approvals: [...s.approvals], agentLog: s.agentLog.slice(0, 40), settings: { ...s.settings } }
}
const localOps = () => allOps(persistable(getState()), synced)

function fold(ws, touched) {
  if (!touched.size) return
  const before = new Map()
  for (const kind of ['deal', 'member', 'email', 'approval', 'log', 'setting']) for (const [id, data] of entriesOf(ws, kind)) before.set(keyOf(kind, id), data)
  applyWorkspace(ws)
  // Whatever the app itself derives from a record (skills, credits…) is not an edit to send back.
  const now = persistable(getState())
  const after = new Map()
  for (const kind of ['deal', 'member', 'email', 'approval', 'log', 'setting']) for (const [id, data] of entriesOf(now, kind)) after.set(keyOf(kind, id), data)
  for (const key of touched) {
    const have = synced.get(key)
    if (have && after.has(key) && JSON.stringify(have.data) === JSON.stringify(before.get(key))) synced.set(key, { ...have, data: after.get(key) })
  }
}

async function catchUp() {
  for (let more = true; more; ) {
    const res = await apiJson('GET', `/api/records/changes?since=${seq}`)
    seq = res.seq
    more = res.more
    if (res.changes.length) {
      const ws = workingCopy()
      fold(ws, applyIncoming(ws, synced, res.changes))
    }
  }
}

async function pushRecords() {
  const ops = localOps()
  if (ops.length) {
    try {
      const res = await apiJson('POST', '/api/records', { changes: ops, clientId })
      const ws = workingCopy()
      const refused = applyResults(ws, synced, ops, res.results)
      if (refused.length) {
        applyWorkspace(ws)
        toast({ tone: 'info', title: 'Updated', body: `${refused.length === 1 ? 'Someone changed the same thing first, so one item' : `Someone changed the same things first, so ${refused.length} items`} now show their version.` })
      }
    } catch (err) {
      if (err.status === 401) location.reload()
      return
    }
  }
  await catchUp()
}

function startRecords() {
  synced = syncedFrom(session.records)
  seq = session.seq
  let scheduled
  const check = () => {
    clearTimeout(scheduled)
    if (localOps().length) scheduled = setTimeout(() => inQueue(pushRecords), SEND_DELAY)
  }
  subscribe(check)
  renewLease()
  setInterval(renewLease, 10_000)
  const events = new EventSource('/api/events')
  events.addEventListener('rev', (e) => {
    if (JSON.parse(e.data).client === clientId) return
    inQueue(async () => {
      await pushRecords() // our own edits first, so they are merged rather than overwritten
    })
  })
  // Reconnects can miss events: catch up whenever the stream reopens, and a new server gets this browser's data first.
  events.addEventListener('open', () => inQueue(pushRecords))
  if (!session.records.length) inQueue(pushRecords)
}

export function startSync() {
  if (!session.server || started) return
  started = true
  if (session.records) return startRecords()
  lastJson = session.rev ? snapshot() : ''
  subscribe(() => {
    if (snapshot() !== lastJson) schedule()
  })
  renewLease()
  setInterval(renewLease, 10_000)

  const events = new EventSource('/api/events')
  events.addEventListener('rev', (e) => {
    const { rev, client } = JSON.parse(e.data)
    // Our own save echoing back (or an older one) is nothing new, and pulling it
    // would overwrite changes made since.
    if (client === clientId || rev <= session.rev) return
    pull().catch(() => {})
  })
  // A brand-new server has nothing saved yet: store this browser's data first.
  if (!session.rev) push()
}
