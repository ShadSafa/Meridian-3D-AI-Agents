// The company chart from the reps' `reportsTo` fields. Pure.
// Returns the top-level reps (nobody above them, or a boss who no longer exists), each with `kids`, in roster order.
export function orgTree(members) {
  const ids = new Set(members.map((m) => m.id))
  const kidsOf = new Map()
  for (const m of members) {
    const boss = m.reportsTo && ids.has(m.reportsTo) && m.reportsTo !== m.id ? m.reportsTo : null
    if (!kidsOf.has(boss)) kidsOf.set(boss, [])
    kidsOf.get(boss).push(m)
  }
  const seen = new Set()
  const build = (m) => {
    if (seen.has(m.id)) return null // a loop in old data: show each rep once
    seen.add(m.id)
    return { m, kids: (kidsOf.get(m.id) ?? []).map(build).filter(Boolean) }
  }
  const roots = (kidsOf.get(null) ?? []).map(build).filter(Boolean)
  // Anyone left out by a loop still appears, at the top.
  for (const m of members) if (!seen.has(m.id)) roots.push(build(m))
  return roots.filter(Boolean)
}
