// Talks to the client's own system through the Meridian server, which holds
// the address and key. Two ways in:
//   - polling: the server asks the system for /agents and /tasks every few seconds
//   - webhook: the system POSTs events to /api/webhook the moment something changes
// Both end up as the same events (see apply.js).
import { apiJson } from '../lib/http'

let memo = { at: 0, promise: null }
const snapshot = () => {
  if (Date.now() - memo.at > 1000) memo = { at: Date.now(), promise: apiJson('GET', '/api/adapter/snapshot') }
  return memo.promise
}

export function restAdapter({ poll = 30 } = {}) {
  return {
    name: 'rest',
    getAgents: async () => (await snapshot()).agents,
    getTasks: async () => (await snapshot()).tasks,
    command: (command) => apiJson('POST', '/api/adapter/command', command),

    // onEvent gets every change; `ok(true/false)` reports whether the last poll worked.
    subscribe(onEvent, { ok = () => {} } = {}) {
      const seenTasks = new Map()
      let stopped = false
      let busy = false

      async function pollOnce() {
        if (busy) return
        busy = true
        try {
          const [agents, tasks] = await Promise.all([this.getAgents(), this.getTasks()])
          for (const a of agents) onEvent({ type: 'agent.upsert', agent: a })
          const now = new Set()
          for (const t of tasks) {
            const id = String(t.id ?? t.key ?? t.ref)
            now.add(id)
            const json = JSON.stringify(t)
            if (seenTasks.get(id) !== json) {
              seenTasks.set(id, json)
              onEvent({ type: 'task.upsert', task: t })
            }
          }
          // Gone from the system since the last poll: gone here too.
          for (const id of [...seenTasks.keys()]) {
            if (!now.has(id)) {
              seenTasks.delete(id)
              onEvent({ type: 'task.delete', id })
            }
          }
          ok(true)
        } catch {
          ok(false)
        } finally {
          busy = false
        }
      }
      const pollNow = pollOnce.bind(this)

      async function drainFeed() {
        const { events } = await apiJson('GET', '/api/adapter/feed')
        if (!events.length) return
        for (const e of events) onEvent(e)
        await apiJson('POST', '/api/adapter/ack', { seq: events[events.length - 1].seq })
      }

      pollNow()
      const timer = setInterval(() => !stopped && pollNow(), poll * 1000)
      drainFeed().catch(() => {})
      const stream = new EventSource('/api/events')
      stream.addEventListener('feed', () => drainFeed().catch(() => {}))
      return () => {
        stopped = true
        clearInterval(timer)
        stream.close()
      }
    },
  }
}
