// The coach's pure logic: spotting a skills gap and who can help, reading a document,
// and checking it against the company rules. The AI calls live in src/ai/.
import { hasBuiltin, scoreSkill, DOC_FORMATS } from './skills.js'

const ownSkills = (m) => (m?.skills ?? []).filter((s) => !s.builtin)
const bestScore = (m, job) => ownSkills(m).reduce((best, s) => {
  const score = scoreSkill(s, job)
  return score > best.score ? { score, skill: s } : best
}, { score: 0, skill: null })

// Where a member's open cards need something they have no skill for, and a colleague who has it.
//   deals       the member's open cards
//   jobText     (deal) => words describing the work on that card now (stage job, title)
//   wantedDocs  (deal) => [{ format }] documents the stage calls for
// Returns up to `max` gaps: { kind: 'skill'|'document', skill, mentorId, mentor, dealId, company }.
export function findGaps({ member, members, deals, jobText, wantedDocs = () => [], max = 3 }) {
  const colleagues = members.filter((m) => m.id !== member.id && m.active !== false)
  const gaps = []
  const seen = new Set()
  const push = (g) => {
    const key = `${g.kind}:${g.skill}`
    if (seen.has(key)) return
    seen.add(key)
    gaps.push(g)
  }
  for (const deal of deals) {
    const job = jobText(deal)
    if (job && !bestScore(member, job).score) {
      const helper = colleagues.map((m) => ({ m, ...bestScore(m, job) })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score)[0]
      if (helper) push({ kind: 'skill', skill: helper.skill.name, mentorId: helper.m.id, mentor: helper.m.name, dealId: deal.id, company: deal.company })
    }
    for (const { format } of wantedDocs(deal)) {
      if (!DOC_FORMATS.includes(format) || hasBuiltin(member, format)) continue
      const helper = colleagues.find((m) => hasBuiltin(m, format))
      if (helper) push({ kind: 'document', skill: format.toUpperCase(), mentorId: helper.id, mentor: helper.name, dealId: deal.id, company: deal.company })
    }
  }
  return gaps.slice(0, max)
}

// One sentence the coach adds to a tip when there is a gap.
export function pairingLine(gap) {
  if (!gap) return ''
  return gap.kind === 'document'
    ? `${gap.mentor} can file ${gap.skill} documents, so ask them to hand over or show you how.`
    : `${gap.mentor} has the “${gap.skill}” skill, so ask them to pair with you on ${gap.company}.`
}

// ---- reading and checking a document ----

// A document spec as plain text, so it can be checked and sent to the AI.
export function specText(spec = {}) {
  const out = [spec.title, spec.subtitle]
  for (const s of spec.sections ?? []) {
    out.push(s.heading)
    out.push(...(s.paragraphs ?? []), ...(s.bullets ?? []))
    for (const t of s.trainers ?? []) out.push(`${t.name}, ${t.role ?? ''} ${t.credentials ?? ''}`)
    if (s.table) out.push(...s.table.rows.map((r) => r.join(' | ')))
  }
  return out.filter(Boolean).join('\n')
}

const PLACEHOLDERS = [
  [/lorem ipsum/i, 'contains placeholder text (“lorem ipsum”)'],
  [/\bTBD\b|\bXXX+\b/, 'contains “TBD” or “XXX”'],
  [/\{\{|\}\}|\[\s*(?:name|company|client|date|insert)[^\]]*\]/i, 'has an unfilled template field'],
  [/\bundefined\b|\bNaN\b|\[object Object\]/, 'shows a broken value (undefined / NaN)'],
]

// Checks that need no AI: placeholders, broken values, empty sections.
export function offlineChecks(spec) {
  const issues = []
  const text = specText(spec)
  for (const [re, msg] of PLACEHOLDERS) if (re.test(text)) issues.push(`The document ${msg}.`)
  for (const s of spec.sections ?? []) {
    const has = (s.paragraphs ?? []).some((p) => String(p).trim()) || (s.bullets ?? []).length || (s.trainers ?? []).length || s.table
    if (!has) issues.push(`The section “${s.heading}” is empty.`)
  }
  return issues
}

// The question put to the AI: does this text break the company rules?
export function reviewPrompt(text, rules) {
  return `Check the document below against the company rules. Report only real breaches of a rule or clear mistakes (wrong or contradictory facts, tone that breaks a rule, a promise the rules forbid). Do not nitpick style.\n\nCOMPANY RULES:\n${rules}\n\nDOCUMENT:\n${text.slice(0, 9000)}\n\nAnswer with JSON only: {"ok": true|false, "issues": ["short sentence", ...]} (at most 5 issues, empty when ok).`
}

// Reads the AI's answer; anything unreadable counts as "could not check", never as a pass.
export function parseReview(raw) {
  const match = String(raw ?? '').match(/\{[\s\S]*\}/)
  if (!match) return null
  try {
    const j = JSON.parse(match[0])
    const issues = (Array.isArray(j.issues) ? j.issues : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 5)
    return { ok: j.ok !== false && !issues.length, issues }
  } catch {
    return null
  }
}

// What is stored on the file: who checked, what was found, and how it was checked.
export function reviewResult({ offline = [], ai = null, rulesChecked = false, now = Date.now() }) {
  const issues = [...offline, ...(ai?.issues ?? [])]
  return { at: now, ok: !issues.length, issues, mode: ai ? 'rules' : 'basic', rulesChecked: Boolean(ai && rulesChecked) }
}

// One line for the approval list and the file.
export function reviewLine(r) {
  if (!r) return ''
  if (r.ok) return r.mode === 'rules' ? 'Coach check: matches the company rules.' : 'Coach check: no problems found (the AI was not available, so the company rules were not checked).'
  return `Coach check: ${r.issues.join(' ')}`
}

// A coaching log keeps the newest entries.
export const addLog = (log = [], entry, max = 12) => [entry, ...log].slice(0, max)

// ---- spending tokens only when there is business ----

export const COACH_GAP_MS = 60 * 60 * 1000 // the coach visits the same person at most once an hour on his own
export const WORK_GAP_MS = 60 * 60 * 1000 // a card is not given to the AI again within an hour of its last turn

// Who the coach may visit unasked: people with at least one open card, not visited in the last hour, not on a call.
// With no open cards at all, nobody: there is nothing to coach about.
export function coachCandidates({ members, deals, openStages, now }) {
  const busy = new Set(deals.filter((d) => openStages.includes(d.stage) && d.ownerId).map((d) => d.ownerId))
  return members.filter((m) => m.active !== false && busy.has(m.id) && (m.callUntil ?? 0) <= now && (m.guidedUntil ?? 0) < now - COACH_GAP_MS)
}

// Whether a rep's AI turn on this card is worth its tokens now. Not when the card is closed, when it is
// waiting for your approval (that turn is already done), or when the AI worked on it in the last hour.
// AI pace (Settings): how many minutes before the same card gets another turn. 60 unless set to 1 to 60.
export const paceGapMs = (settings) => {
  const m = Math.round(Number(settings?.aiPaceMinutes))
  return (m >= 1 && m <= 60 ? m : 60) * 60 * 1000
}
export function isWorkable(deal, { openStages, waitStages = [], holds, approvals = [], now, gapMs = WORK_GAP_MS }) {
  if (!openStages.includes(deal.stage)) return false
  // A step that waits for a person (the client's answer) is worked once on arrival, then left alone.
  if (waitStages.includes(deal.stage) || holds?.(deal)) {
    const h = deal.history ?? []
    const arrived = h.findLastIndex((x) => x.kind === 'stage' || x.kind === 'created')
    return !h.slice(arrived + 1).some((x) => x.kind === 'agent')
  }
  if (approvals.some((a) => a.dealId === deal.id)) return false
  return !(deal.history ?? []).some((h) => h.kind === 'agent' && now - h.at < gapMs)
}
