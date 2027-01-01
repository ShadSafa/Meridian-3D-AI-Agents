// Who reports to whom, and what a manager account can work on. Pure: no store, no browser.
//
// A rep has an optional `reportsTo` (another rep's id). A signed-in user with the "manager" role is linked to one rep
// (`repId`) and works on that rep and everyone below them. Admins, members and installs without login see everything.

// Everyone who reports to `repId`, directly or through others (cycle-safe). Does not include `repId` itself.
export function reportsOf(members, repId) {
  const out = new Set()
  const walk = (id) => {
    for (const m of members) if (m.reportsTo === id && !out.has(m.id) && m.id !== repId) (out.add(m.id), walk(m.id))
  }
  walk(repId)
  return out
}

// The rep ids a user may work on, or null for everything.
export function scopeOf(user, members) {
  if (!user || user.role !== 'manager') return null
  const ids = new Set()
  if (user.repId && members.some((m) => m.id === user.repId)) {
    ids.add(user.repId)
    for (const id of reportsOf(members, user.repId)) ids.add(id)
  }
  return ids
}

// True when setting `repId` to report to `bossId` would make a loop (a rep cannot report to themselves or to someone below them).
export const wouldLoop = (members, repId, bossId) => Boolean(bossId) && (bossId === repId || reportsOf(members, repId).has(bossId))

// The chain above a rep, nearest first.
export function bossesOf(members, repId) {
  const out = []
  let m = members.find((x) => x.id === repId)
  while (m?.reportsTo && !out.includes(m.reportsTo) && out.length < 20) {
    out.push(m.reportsTo)
    m = members.find((x) => x.id === m.reportsTo)
  }
  return out
}
