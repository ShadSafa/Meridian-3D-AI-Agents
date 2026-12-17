// Skill-aware handoffs and the skills coverage view. Pure: the callers pass in what the app knows.
import { DOC_FORMATS, hasBuiltin, scoreSkill } from './skills.js'

const own = (m) => (m?.skills ?? []).filter((s) => !s.builtin)
const bestScore = (m, job) => own(m).reduce((n, s) => Math.max(n, scoreSkill(s, job)), 0)

// The colleague best placed to do a job: highest skill match, then fewest open cards. Skips `exclude` ids.
// With `format`, only people who can file that document type. Returns undefined when nobody fits.
export function bestColleague({ members, job = '', format, exclude = [], load = () => 0, needMatch = false }) {
  const pool = members.filter((m) => m.active !== false && !exclude.includes(m.id) && (!format || hasBuiltin(m, format)))
  const scored = pool
    .map((m) => ({ m, score: bestScore(m, job), busy: m.working || m.visiting ? 1 : 0, load: load(m) }))
    .filter((x) => !needMatch || x.score > 0)
    .sort((a, b) => b.score - a.score || a.busy - b.busy || a.load - b.load)
  return scored[0]?.m
}

// Who can file a document of this format, if the owner cannot.
export const documentHelper = (members, owner, format) => (hasBuiltin(owner, format) ? owner : bestColleague({ members, format, exclude: [owner?.id], load: () => 0 }))

// The team's skills at a glance.
//   skills    each skill name with the people who have it (document abilities excluded)
//   docs      each document format with the people who can file it
//   alone     skills and formats only one person has (a single point of failure)
//   uncovered open cards whose work no one has a matching skill for
export function coverage({ members, deals = [], jobText = () => '' }) {
  const active = members.filter((m) => m.active !== false)
  const byName = new Map()
  for (const m of active) for (const s of own(m)) {
    const key = s.name.trim().toLowerCase()
    if (!byName.has(key)) byName.set(key, { name: s.name, holders: [] })
    byName.get(key).holders.push({ id: m.id, name: m.name })
  }
  const skills = [...byName.values()].sort((a, b) => b.holders.length - a.holders.length || a.name.localeCompare(b.name))
  const docs = DOC_FORMATS.map((format) => ({ format, holders: active.filter((m) => hasBuiltin(m, format)).map((m) => ({ id: m.id, name: m.name })) }))
  const alone = [...skills.filter((s) => s.holders.length === 1).map((s) => s.name), ...docs.filter((d) => d.holders.length === 1).map((d) => d.format.toUpperCase())]
  const uncovered = []
  for (const d of deals) {
    const job = jobText(d)
    if (job && !active.some((m) => bestScore(m, job) > 0)) uncovered.push({ dealId: d.id, company: d.company, job })
  }
  return { skills, docs, alone, uncovered }
}

// A short spoken report of where the team is thin.
export function gapReport(cov) {
  const none = cov.docs.filter((d) => !d.holders.length).map((d) => d.format.toUpperCase())
  const lines = []
  if (none.length) lines.push(`Nobody can file ${none.join(', ')} documents.`)
  if (cov.uncovered.length) lines.push(`${cov.uncovered.length} open card${cov.uncovered.length === 1 ? ' has' : 's have'} work that no one's skills match (${cov.uncovered.slice(0, 3).map((u) => u.company).join(', ')}).`)
  const docsAlone = cov.docs.filter((d) => d.holders.length === 1).map((d) => d.format.toUpperCase())
  if (docsAlone.length) lines.push(`Only one person can file ${docsAlone.join(', ')}.`)
  const skillsAlone = cov.skills.filter((x) => x.holders.length === 1).length
  if (skillsAlone && skillsAlone === cov.skills.length) lines.push(`Every skill has exactly one person, so nobody has a back-up.`)
  else if (skillsAlone) lines.push(`${skillsAlone} of ${cov.skills.length} skills have only one person.`)
  return lines.length ? lines.join(' ') : 'Every skill and document type has more than one person, and every open card has a match.'
}

// ---- reading what the user asks for, without an AI ----

const FORMAT_WORDS = [['pptx', /\b(pptx|powerpoint|deck|slides?)\b/i], ['xlsx', /\b(xlsx|excel|spreadsheet)\b/i], ['docx', /\b(docx|word)\b/i], ['pdf', /\bpdf\b/i]]
export const formatFromText = (t) => FORMAT_WORDS.find(([, re]) => re.test(t))?.[0]
const KIND_WORDS = [['attendees', /attendee|participant list/i], ['invitation', /invitation|invite/i], ['statement', /statement|invoice|fee/i], ['summary', /status report|summary|report/i], ['proposal', /proposal|quote|offer/i]]
export const kindFromText = (t) => KIND_WORDS.find(([, re]) => re.test(t))?.[0]

// Every document kind named in a request, in the order they appear ("an invitation, the attendee list and a fee statement").
export const kindsFromText = (t) => KIND_WORDS.map(([k, re]) => [k, t.search(re)]).filter(([, at]) => at >= 0).sort((a, b) => a[1] - b[1]).map(([k]) => k)
