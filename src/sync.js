import { apiJson } from './lib/http'
import { session } from './session'
import { applyWorkspace, getState, persistable, subscribe, toast } from './store'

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

export function startSync() {
  if (!session.server || started) return
  started = true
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
