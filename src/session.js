import { apiJson } from './lib/http'
import { recordsToWorkspace } from './lib/recordSync'

// Who is using the dashboard and where its data lives. Filled in once at
// startup, before the store is created:
//   server: the Meridian server is there, so team data is shared through it
//   auth:   login is switched on; user is the signed-in person (null = show login)
//   workspace / rev: the shared data as the server last had it
// Without the server (plain `npm run dev`, static hosting) the dashboard keeps
// working with browser storage, exactly as before.
export const session = { server: false, auth: false, user: null, workspace: null, rev: 0, records: null, seq: 0 }

export async function initSession() {
  try {
    const info = await Promise.race([apiJson('GET', '/api/session'), new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 4000))])
    if (typeof info?.auth !== 'boolean') return session
    Object.assign(session, { server: true, auth: info.auth, user: info.user })
    if (info.auth && !info.user) return session
    const ws = await apiJson('GET', '/api/workspace')
    session.rev = ws.rev ?? 0
    session.workspace = ws.data ?? null
    // Per-record saving, when the server keeps record tables (SQLite). Otherwise the whole document is saved.
    try {
      const all = await apiJson('GET', '/api/records/all')
      session.records = all.records
      session.seq = all.seq
      if (all.records.length) session.workspace = recordsToWorkspace(all.records)
    } catch {
      session.records = null
    }
  } catch {
    session.server = false
  }
  return session
}
