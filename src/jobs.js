// A job that needs several skills: one card, several documents, each made by the person best placed to make it.
// Pure: the callers pass in the members and the document kinds.
import { hasBuiltin } from './skills.js'
import { kindsFromText, formatFromText } from './handoff.js'

export const DEFAULT_LIMIT = 4
export const MAX_LIMIT = 8
// The most things that run at once. Saved in settings; anything unusable falls back to the default.
export const limitOf = (settings) => {
  const n = Math.round(Number(settings?.parallelLimit))
  return Number.isFinite(n) && n >= 1 ? Math.min(MAX_LIMIT, n) : DEFAULT_LIMIT
}

// Who makes this part: a person who can file the format, not already given another part where possible
// (so the parts run side by side), then the card's owner, then fewest parts.
export function pickMaker(members, format, taken, ownerId) {
  const able = members.filter((m) => m.active !== false && hasBuiltin(m, format))
  const count = (m) => taken.filter((id) => id === m.id).length
  return [...able].sort((a, b) => count(a) - count(b) || (b.id === ownerId) - (a.id === ownerId) || (a.working ? 1 : 0) - (b.working ? 1 : 0))[0]
}

// Splits a request into parts, one per document kind it names. `kinds` is the app's KINDS table.
// A format named in the request applies when the request names a single kind; otherwise each part
// uses the first format of its kind that someone on the team can file.
export function planJob({ text, members, ownerId, kinds }) {
  const named = kindsFromText(text).filter((k) => kinds[k] && !kinds[k].hidden)
  const asked = formatFromText(text)
  const taken = []
  const parts = named.map((kind, i) => {
    const formats = kinds[kind].formats.filter((f) => !(named.length === 1 && asked) || f === asked)
    const options = formats.map((format) => ({ format, maker: pickMaker(members, format, taken, ownerId) })).filter((x) => x.maker)
    const pick = options[0]
    if (pick) taken.push(pick.maker.id)
    return { id: `part-${i}`, kind, label: kinds[kind].label, format: pick?.format ?? formats[0], assigneeId: pick?.maker.id ?? null, status: pick ? 'todo' : 'blocked', note: pick ? '' : `Nobody on the team can file ${formats.map((f) => f.toUpperCase()).join(' or ')}.` }
  })
  return parts
}

// Parts to start now: ready ones, at most `limit` running in all, never two for the same person.
export function nextParts(parts, limit) {
  const working = parts.filter((p) => p.status === 'working')
  const busy = new Set(working.map((p) => p.assigneeId))
  const out = []
  for (const p of parts) {
    if (p.status !== 'todo' || busy.has(p.assigneeId)) continue
    if (working.length + out.length >= limit) break
    out.push(p)
    busy.add(p.assigneeId)
  }
  return out
}

export const jobFinished = (parts) => parts.every((p) => ['done', 'failed', 'blocked'].includes(p.status))

// The one line for the approval list: what was made and by whom.
export function jobLine(parts, nameOf) {
  const done = parts.filter((p) => p.status === 'done')
  const rest = parts.filter((p) => p.status !== 'done')
  const made = done.map((p) => `${p.label} (${p.format.toUpperCase()}, ${nameOf(p.assigneeId)})`).join('; ')
  return `${done.length} of ${parts.length} documents ready: ${made || 'none'}.${rest.length ? ` Not made: ${rest.map((p) => `${p.label} (${p.note || p.status})`).join('; ')}.` : ''}`
}
