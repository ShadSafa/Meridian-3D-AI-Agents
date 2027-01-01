// The browser side of per-record saving (see server/records.js). Pure functions, so they can be tested without a
// browser: turn the shared data into per-record edits, and fold changes from other people into it.
//
// "synced" is a Map of what the server last confirmed: key -> { rev, data }.
export const KIND_KEY = { deal: 'deals', member: 'members', email: 'emails', approval: 'approvals', log: 'agentLog' }
const FRONT = new Set(['deal', 'email', 'approval', 'log'])
export const keyOf = (kind, id) => `${kind}:${id}`

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
export const wrapSetting = (v) => (v && typeof v === 'object' && !Array.isArray(v) && !('__v' in v) ? v : { __v: v })
export const unwrapSetting = (d) => (d && Object.keys(d).length === 1 && '__v' in d ? d.__v : d)

// The records of one kind in the shared data: [[id, data], ...]
export function entriesOf(ws, kind) {
  if (kind === 'setting') return Object.entries(ws.settings ?? {}).map(([k, v]) => [k, wrapSetting(v)])
  return (ws[KIND_KEY[kind]] ?? []).filter((x) => x && x.id !== undefined && x.id !== null).map((x) => [String(x.id), x])
}

// Fields that differ between two versions of a record.
export function patchOf(from, to) {
  const set = {}
  const unset = []
  for (const k of Object.keys(to)) if (!same(from?.[k], to[k])) set[k] = to[k]
  for (const k of Object.keys(from ?? {})) if (!(k in to)) unset.push(k)
  return { set, unset }
}

// What this browser has changed since the server last confirmed, as edits for POST /api/records.
export function opsForKind(kind, ws, synced) {
  const ops = []
  const seen = new Set()
  for (const [id, data] of entriesOf(ws, kind)) {
    const key = keyOf(kind, id)
    seen.add(key)
    const s = synced.get(key)
    if (!s) ops.push({ kind, id, baseRev: 0, data })
    else if (s.data !== data && !same(s.data, data)) {
      const { set, unset } = patchOf(s.data, data)
      ops.push({ kind, id, baseRev: s.rev, set, ...(unset.length ? { unset } : {}) })
    }
  }
  for (const [key, s] of synced) if (key.startsWith(`${kind}:`) && !seen.has(key)) ops.push({ kind, id: key.slice(kind.length + 1), baseRev: s.rev, del: true })
  return ops
}
export const allOps = (ws, synced) => ['deal', 'member', 'email', 'approval', 'log', 'setting'].flatMap((k) => opsForKind(k, ws, synced))

// Their version, with this browser's own unsent changes to fields they did not touch kept.
export function merge3(base, mine, theirs) {
  const out = { ...theirs }
  const { set, unset } = patchOf(base ?? {}, mine)
  Object.assign(out, set)
  for (const f of unset) delete out[f]
  return out
}

// A whole workspace from a list of records as the server sends them (for the first load).
export function recordsToWorkspace(records) {
  const ws = { members: [], deals: [], emails: [], approvals: [], agentLog: [], settings: {} }
  for (const r of structuredClone(records)) {
    if (r.kind === 'setting') ws.settings[r.id] = unwrapSetting(r.data)
    else ws[KIND_KEY[r.kind]].push(r.data)
  }
  return ws
}
export function syncedFrom(records) {
  return new Map(records.map((r) => [keyOf(r.kind, r.id), { rev: r.rev, data: r.data }]))
}

const listOf = (ws, kind) => ws[KIND_KEY[kind]]

// Puts one record (or its removal) into the data. Mutates `ws` (a working copy) and `synced`.
function put(ws, synced, kind, id, rev, data, { merge = false } = {}) {
  const key = keyOf(kind, id)
  const base = synced.get(key)?.data
  const list = kind === 'setting' ? null : listOf(ws, kind)
  const idx = list ? list.findIndex((x) => String(x?.id) === id) : -1
  const local = kind === 'setting' ? (id in ws.settings ? wrapSetting(ws.settings[id]) : undefined) : list[idx]
  if (data === null) {
    if (kind === 'setting') delete ws.settings[id]
    else if (idx >= 0) list.splice(idx, 1)
    synced.delete(key)
    return
  }
  const modified = merge && local !== undefined && (base === undefined || !same(local, base))
  const next = modified ? merge3(base, local, data) : structuredClone(data) // the data kept as "synced" is never the same object as the live copy
  if (kind === 'setting') ws.settings[id] = unwrapSetting(next)
  else if (idx >= 0) list[idx] = next
  else if (FRONT.has(kind)) list.unshift(next)
  else list.push(next)
  synced.set(key, { rev, data })
}

// Folds changes from the server into the data. Records this browser has not touched are replaced; ones it has
// changed keep those changes on top of the new version. Returns the keys that changed.
export function applyIncoming(ws, synced, changes) {
  const touched = new Set()
  for (const c of changes) {
    const key = keyOf(c.kind, c.id)
    const have = synced.get(key)
    if (have && c.rev <= have.rev && c.data !== null) continue // already have this or something newer
    put(ws, synced, c.kind, c.id, c.rev, c.op === 'del' ? null : c.data, { merge: true })
    touched.add(key)
  }
  return touched
}

// Our edits came back. Accepted ones are now the server's version; refused ones give way to the server's version.
// Returns what was refused, for a message.
export function applyResults(ws, synced, ops, results) {
  const refused = []
  results.forEach((r, i) => {
    const op = ops[i]
    const key = keyOf(op.kind, op.id)
    if (r.ok) {
      const prev = synced.get(key)
      if (op.del) synced.delete(key)
      // Only when nobody saved in between (our change is the very next revision); otherwise the catch-up brings
      // the merged version.
      else if (op.data !== undefined && r.rev === (prev?.rev ?? 0) + 1) synced.set(key, { rev: r.rev, data: op.data })
      else if (op.data === undefined && prev && r.rev === prev.rev + 1) {
        const data = { ...prev.data, ...op.set }
        for (const f of op.unset ?? []) delete data[f]
        synced.set(key, { rev: r.rev, data })
      }
      return
    }
    refused.push(r)
    if (r.current) put(ws, synced, op.kind, op.id, r.current.rev, r.current.data)
    else if (r.forbidden && synced.has(key)) put(ws, synced, op.kind, op.id, synced.get(key).rev, synced.get(key).data) // not allowed: back to what the server has
    else if (synced.has(key) || op.baseRev === 0) {
      // Gone on the server, or not allowed: drop our copy.
      put(ws, synced, op.kind, op.id, 0, null)
    }
  })
  return refused
}
