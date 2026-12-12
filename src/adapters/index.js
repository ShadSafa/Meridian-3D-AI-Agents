import { apiJson } from '../lib/http'
import { session } from '../session'
import { getState, setState } from '../store'
import { isLeader } from '../sync'
import { applyEvent } from './apply'
import { mockAdapter } from './mock'
import { setSink } from './outbox'
import { restAdapter } from './rest'

// The DataAdapter interface: how the dashboard gets its team and tasks and
// sends changes back. Pick one with ADAPTER in the server's .env.
//
//   getAgents(): Promise<Agent[]>     the team
//   getTasks():  Promise<Task[]>      the pipeline items
//   subscribe(onEvent): () => void    live changes; returns a function that stops them
//   command(cmd): Promise<void>       a change made here, on its way to the other system
//
// Events and commands are documented in docs/ADAPTERS.md.
export const adapters = { mock: mockAdapter, rest: restAdapter }

let started = false

export async function startAdapter() {
  if (started || !session.server) return
  started = true
  let info
  try {
    info = await apiJson('GET', '/api/adapter')
  } catch {
    return
  }
  if (info.type !== 'rest') return
  const adapter = restAdapter({ poll: info.poll })
  const status = (patch) => setState((s) => ({ adapter: { type: 'rest', webhook: info.webhook, ok: null, syncedAt: null, ...s.adapter, ...patch } }))
  status({})

  // Changes made here go to the other system, from whichever browser made them.
  setSink((command) => {
    adapter.command(command).catch(() => status({ ok: false, error: 'A change could not be sent to the connected system.' }))
  })

  // One browser at a time reads from the other system (its changes then reach
  // everyone through the shared workspace).
  let stop = null
  const check = () => {
    if (isLeader() && !stop) {
      stop = adapter.subscribe(
        (e) => {
          applyEvent(e)
          const { members, deals } = getState()
          status({ syncedAt: Date.now(), counts: { agents: members.length, tasks: deals.length } })
        },
        { ok: (ok) => status({ ok, ...(ok ? { error: null } : { error: 'The connected system did not answer.' }) }) },
      )
    } else if (!isLeader() && stop) {
      stop()
      stop = null
    }
  }
  check()
  setInterval(check, 5000)
}
