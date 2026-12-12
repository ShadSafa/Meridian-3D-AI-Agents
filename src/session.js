import { apiJson } from './lib/http'

// Who is using the dashboard and where its data lives. Filled in once at
// startup, before the store is created:
//   server: the Meridian server is there, so team data is shared through it
//   auth:   login is switched on; user is the signed-in person (null = show login)
//   workspace / rev: the shared data as the server last had it
// Without the server (plain `npm run dev`, static hosting) the dashboard keeps
// working with browser storage, exactly as before.
export const session = { server: false, auth: false, user: null, workspace: null, rev: 0 }

export async function initSession() {
  try {
    const info = await Promise.race([apiJson('GET', '/api/session'), new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 4000))])
    if (typeof info?.auth !== 'boolean') return session
    Object.assign(session, { server: true, auth: info.auth, user: info.user })
    if (info.auth && !info.user) return session
    const ws = await apiJson('GET', '/api/workspace')
    session.rev = ws.rev ?? 0
    session.workspace = ws.data ?? null
  } catch {
    session.server = false
  }
  return session
}
