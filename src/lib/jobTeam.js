// Who worked on a job, and which other jobs it is tied to. Plain data code, so it can be tested.

// The cards this one was opened from (the oldest first) and the cards opened from it (with how deep they sit).
export function relatedJobs(deals, deal) {
  const byId = new Map(deals.map((d) => [d.id, d]))
  const ancestors = []
  const seen = new Set([deal.id])
  for (let p = byId.get(deal.linkedFrom); p && !seen.has(p.id); p = byId.get(p.linkedFrom)) {
    ancestors.unshift(p)
    seen.add(p.id)
  }
  const children = []
  const walk = (id, depth) => {
    for (const c of deals.filter((d) => d.linkedFrom === id && !seen.has(d.id))) {
      seen.add(c.id)
      children.push({ deal: c, depth })
      walk(c.id, depth + 1)
    }
  }
  walk(deal.id, 1)
  return { ancestors, children }
}

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

// The people (and the head agent and the coach) behind a card, the owner first, then whoever did most.
// `members` are the reps; `head` and `coach` are { name, color }; `docLabel(kind)` names a document kind.
export function contributorsOf(deal, members, { head, coach, docLabel = (k) => k } = {}) {
  const people = new Map()
  const who = (key, base) => {
    if (!people.has(key)) people.set(key, { key, ...base, owner: false, work: [], moves: 0, edits: 0, opened: false, docs: [], advised: false, last: 0 })
    return people.get(key)
  }
  const find = (name) => {
    const n = String(name ?? '').trim().toLowerCase()
    if (!n) return null
    const m = members.find((x) => x.name.toLowerCase() === n)
    if (m) return who(m.id, { id: m.id, name: m.name, color: m.color, kind: 'rep', role: m.role })
    if (head && n === head.name.toLowerCase()) return who('head', { name: head.name, color: head.color, kind: 'head', role: 'Head' })
    if (n === 'you') return who('you', { name: 'You', color: '#8a8f9c', kind: 'you', role: 'Boss' })
    return null
  }
  const owner = members.find((m) => m.id === deal.ownerId)
  if (owner) who(owner.id, { id: owner.id, name: owner.name, color: owner.color, kind: 'rep', role: owner.role }).owner = true
  for (const h of deal.history ?? []) {
    const p = find(h.by)
    if (!p) continue
    p.last = Math.max(p.last, h.at ?? 0)
    if (h.kind === 'agent') p.work.push(h.title || 'a working step')
    else if (h.kind === 'stage') p.moves++
    else if (h.kind === 'created') p.opened = true
    else if (h.kind === 'edit') p.edits++
  }
  for (const f of deal.files ?? []) {
    const m = members.find((x) => x.id === f.byId)
    if (!m) continue
    const p = who(m.id, { id: m.id, name: m.name, color: m.color, kind: 'rep', role: m.role })
    p.docs.push(`${docLabel(f.kind)} v${f.version ?? 1}`)
    p.last = Math.max(p.last, f.updatedAt ?? 0)
  }
  if (deal.coachTip && coach) {
    const p = who('coach', { name: coach.name, color: coach.color, kind: 'coach', role: 'Coach' })
    p.advised = true
    p.last = Math.max(p.last, deal.coachTip.at ?? 0)
  }
  const out = [...people.values()].map((p) => {
    const did = []
    if (p.owner) did.push('Owns this job')
    if (p.opened) did.push('Opened the card')
    if (p.docs.length) did.push(`Wrote ${p.docs.join(', ')}`)
    if (p.work.length) did.push(`${plural(p.work.length, 'working step')}${p.work.length ? `: ${[...new Set(p.work)].slice(0, 3).join(', ')}` : ''}`)
    if (p.moves) did.push(`Moved it ${plural(p.moves, 'time')}`)
    if (p.edits) did.push(`${plural(p.edits, 'edit')}`)
    if (p.advised) did.push('Gave advice')
    return { ...p, did, score: p.work.length * 3 + p.docs.length * 3 + p.moves + p.edits + (p.advised ? 1 : 0) }
  })
  return out.sort((a, b) => Number(b.owner) - Number(a.owner) || b.score - a.score || b.last - a.last)
}
