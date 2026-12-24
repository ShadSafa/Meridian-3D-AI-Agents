// Proposal from a brief: the pure parts (no store, no browser, no AI calls).
//
// A person hands the head agent a brief. The head agent never does the work
// itself: it breaks the brief into tasks, gives each task to the team member
// whose skills fit it, and checks what comes back (see src/ai/projects.js).
// This file reads the brief, plans the tasks, finds catalogue courses, builds
// the deck in the order the brief asks for, and checks the result.
import { scoreSkill } from './skills.js'

export const DEFAULT_SECTIONS = ['executive', 'topics', 'methodology', 'trainers', 'fees', 'summary']
export const DEFAULT_PARTS = ['introduction', 'outline', 'objectives']
export const DEFAULT_ATTENDEES = 20

// ---------------------------------------------------------------- reading the brief

const bullet = /^\s*(?:[-*•–]|\d+[.)])\s+/
const clean = (s) => String(s ?? '').replace(bullet, '').replace(/\s+/g, ' ').trim()
const isHeader = (line) => /:\s*$/.test(line.trim()) && line.trim().length < 60
const num = (s) => Number(String(s).replace(/[^0-9.]/g, '')) || 0

// Lines under a header such as "Required training topics:", up to the next blank line or header.
function under(lines, test) {
  const at = lines.findIndex((l) => test.test(l.trim()))
  if (at < 0) return null
  const out = []
  for (const line of lines.slice(at + 1)) {
    if (!line.trim()) {
      if (out.length) break
      continue
    }
    if (isHeader(line) && !/^\s/.test(line)) break
    out.push(line)
  }
  return out
}

const sectionKey = (name) => {
  const n = name.toLowerCase()
  if (/executive/.test(n)) return 'executive'
  if (/^topic\b/.test(n) || /^module\b/.test(n)) return 'topics'
  if (/method|approach|delivery/.test(n)) return 'methodology'
  if (/trainer|facilitator|profile|team/.test(n)) return 'trainers'
  if (/invest|fee|pric|cost|quote/.test(n)) return 'fees'
  if (/summary|conclusion|next step|closing/.test(n)) return 'summary'
  return null
}

// What the brief asks for, as plain data. Anything it does not say is left empty or defaulted.
export function parseBrief(text) {
  const raw = String(text ?? '').replace(/\r/g, '')
  const lines = raw.split('\n')

  const client =
    raw.match(/\b(?:proposal|offer|deck|presentation|quotation|quote)\s+for\s+([A-Z][\w&'-]*(?:\s+[A-Z][\w&'-]*){0,3})/)?.[1] ??
    raw.match(/\bfor\s+([A-Z][\w&'-]*(?:\s+[A-Z][\w&'-]*){0,2})/)?.[1] ??
    ''

  // Topics: lines under "topics:", or an inline list "topics: A, B and C".
  let topics = (under(lines, /\btopics?\s*:?\s*$/i) ?? []).filter((l) => !/^\s{2,}|\t/.test(l) || bullet.test(l)).map(clean).filter(Boolean)
  if (!topics.length) {
    const inline = raw.match(/\btopics?\s*:\s*([^\n]+)/i)?.[1]
    if (inline) topics = inline.split(/,|;|\band\b/).map(clean).filter(Boolean)
  }

  // Sequence: top-level lines are the sections; the indented ones under "Topic" are the parts of a topic.
  const seq = under(lines, /\bsequence\b.*:\s*$/i) ?? []
  const sections = []
  let parts = []
  let inTopic = false
  for (const line of seq) {
    const indented = /^\s+/.test(line) && !/^\s*$/.test(line)
    const name = clean(line)
    if (indented && inTopic) {
      const p = DEFAULT_PARTS.find((x) => name.toLowerCase().startsWith(x.slice(0, 5)))
      if (p && !parts.includes(p)) parts.push(p)
      continue
    }
    const key = sectionKey(name)
    if (!key) continue
    inTopic = key === 'topics'
    if (!sections.includes(key)) sections.push(key)
  }
  if (!parts.length) parts = [...DEFAULT_PARTS]
  const methodologyNote = (raw.match(/methodology\s*\(([^)]*)\)/i)?.[1] ?? '').trim()

  const owner = raw.match(/\bgive\s+(?:that|it|this|the\s+\w+)\s+to\s+([A-Z][a-z]+)/i)?.[1] ?? raw.match(/\bassign(?:ed)?\s+(?:it\s+)?to\s+([A-Z][a-z]+)/)?.[1] ?? ''

  const attendees = num(raw.match(/(\d[\d,]*)\s*(?:attendees|participants|delegates|people|pax|trainees)/i)?.[1])

  // Fees: "fee per training: 4,000", or a topic line with an amount ("Time and Stress Management: $4,000").
  const each = num(raw.match(/(?:fees?|price|cost|rate)s?\s*(?:per|for each|\/)\s*(?:training|topic|course|programme|program|session)\D{0,20}?(\d[\d,]*(?:\.\d+)?)/i)?.[1])
  const perTopic = topics.map((t) => {
    const line = lines.find((l) => l.toLowerCase().includes(t.toLowerCase()) && /\d[\d,]{2,}/.test(l.slice(l.toLowerCase().indexOf(t.toLowerCase()) + t.length)))
    return line ? num(line.slice(line.toLowerCase().indexOf(t.toLowerCase()) + t.length).match(/\d[\d,]*(?:\.\d+)?/)?.[0]) : 0
  })

  const format = /\.?docx|word document/i.test(raw) ? 'docx' : /\.?pdf\b/i.test(raw) ? 'pdf' : 'pptx'
  return {
    client: client.replace(/[.,;:]+$/, '').trim(),
    format,
    topics,
    sections: sections.length ? sections : [...DEFAULT_SECTIONS],
    parts,
    methodologyNote,
    ownerName: owner,
    research: /\bresearch/i.test(raw),
    attendees: attendees || 0,
    fees: { each, perTopic },
  }
}

// ---------------------------------------------------------------- the catalogue

const GENERIC = new Set(['the', 'and', 'for', 'of', 'in', 'to', 'a', 'an', 'with', 'on', 'at', 'program', 'programme', 'training', 'course', 'workshop', 'introduction', 'intro', 'basics', 'fundamentals', 'essentials', 'skills'])
// Words are compared by their first six letters, so "supervisors" meets "supervisory".
const stems = (t) => [...new Set(String(t ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter((w) => w && !GENERIC.has(w)).map((w) => w.slice(0, 6)))]

// Looks for a topic in the catalogue. `course` is set only when the catalogue
// really has it (every word of the topic appears in the course title). Courses
// that are close but not the same come back as `related`, to be suggested.
export function matchTopic(courses, topic) {
  const want = stems(topic)
  if (!want.length) return { course: null, strength: 0, related: [] }
  const have = courses.map((c) => stems(c.title))
  // A word only a few courses use ("supervisors") says more than a common one ("leadership").
  const df = (w) => have.filter((h) => h.includes(w)).length
  const rows = courses
    .map((c, i) => {
      const hit = want.filter((w) => have[i].includes(w))
      const strength = hit.length / want.length
      const rare = hit.reduce((n, w) => n + 1 / df(w), 0) / want.length
      return { c, strength, score: strength + 0.1 * rare - 0.01 * Math.max(0, have[i].length - want.length) }
    })
    .filter((r) => r.strength > 0)
    .sort((a, b) => b.score - a.score)
  const best = rows[0]
  const strong = best && best.strength >= 0.8 ? best.c : null
  const related = rows
    .filter((r) => r.c !== strong && r.strength >= 0.4)
    .slice(0, 3)
    .map((r) => ({ id: r.c.id, title: r.c.title, days: r.c.days }))
  return { course: strong, strength: best?.strength ?? 0, related }
}

// ---------------------------------------------------------------- planning

const ROLE = {
  research: { text: 'research client company industry audience needs analysis enquiry', role: /analy|research|insight|needs/i },
  content: { text: 'curriculum content outline objectives agenda course exercises', role: /curricul|content|design/i },
  trainers: { text: 'trainers training programme delivery consultancy catalogue', role: /trainer|consult/i },
  pricing: { text: 'proposal pricing fee quote deck', role: /pric|proposal|finance/i },
}

// The team member whose skills (and role) fit the task best. Ties go to whoever comes first.
export function pickAssignee(members, kind, extra = '', exclude = []) {
  const { text, role } = ROLE[kind]
  const job = `${text} ${extra}`
  const pool = members.filter((m) => m.active !== false && !exclude.includes(m.id))
  let best = null
  let top = -1
  for (const m of pool) {
    const score = (m.skills ?? []).reduce((n, s) => n + scoreSkill(s, job), 0) * 2 + (role.test(m.role ?? '') ? 3 : 0)
    if (score > top) {
      top = score
      best = m
    }
  }
  return top > 0 ? best : null
}

export function pickOwner(members, name) {
  const q = String(name ?? '').toLowerCase()
  const named = q && members.find((m) => m.name.toLowerCase().split(/\s+/)[0] === q)
  return named || members.find((m) => /client partner|account|corporate/i.test(m.role ?? '')) || members[0]
}

// The tasks of a proposal from a brief, each with who does it and what it waits for.
export function planTasks(parsed, members) {
  const owner = pickOwner(members, parsed.ownerName)
  const researcher = pickAssignee(members, 'research', parsed.client)
  const writer = pickAssignee(members, 'content')
  const trainer = pickAssignee(members, 'trainers')
  const pricer = pickAssignee(members, 'pricing')
  const task = (id, title, who, deps = [], extra = {}) => ({ id, title, assigneeId: who?.id ?? owner.id, deps, status: 'todo', ...extra })
  const topicTasks = parsed.topics.map((t, i) => task(`topic-${i}`, `Content: ${t}`, writer, ['research'], { topic: t }))
  return {
    ownerId: owner.id,
    tasks: [
      task('research', `Research ${parsed.client || 'the client'}`, researcher),
      ...topicTasks,
      task('trainers', 'Choose the trainers', trainer),
      task('pricing', 'Prepare the fees', pricer),
      task('deck', `Build the ${parsed.format.toUpperCase()} proposal`, owner, ['research', ...topicTasks.map((t) => t.id), 'trainers', 'pricing']),
      { id: 'review', title: 'Check it against the brief', assigneeId: 'head', deps: ['deck'], status: 'todo' },
    ],
  }
}

// Which tasks can start now: not started, with everything they wait for done.
export const readyTasks = (tasks) => tasks.filter((t) => t.status === 'todo' && t.deps.every((d) => tasks.find((x) => x.id === d)?.status === 'done'))

// ---------------------------------------------------------------- AI answers, read safely

const str = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')
const strs = (v, n, max) => (Array.isArray(v) ? v.map((x) => str(x, max)).filter(Boolean).slice(0, n) : [])

// A topic written by the AI: { introduction, outline[], objectives[], days }. Null when unusable.
export function readDraft(text) {
  const json = String(text ?? '').match(/\{[\s\S]*\}/)?.[0]
  if (!json) return null
  try {
    const d = JSON.parse(json)
    const out = { introduction: str(d.introduction, 900), outline: strs(d.outline, 10, 160), objectives: strs(d.objectives, 8, 160), days: Math.min(10, Math.max(1, Math.round(Number(d.days) || 0))) || 2 }
    return out.introduction && out.outline.length >= 3 && out.objectives.length >= 3 ? out : null
  } catch {
    return null
  }
}

// Used when there is no AI: clearly marked as a placeholder to be written.
export function placeholderDraft(topic) {
  return {
    introduction: `This programme covers ${topic}. The introduction, outline and objectives are placeholders: they still need to be written.`,
    outline: [`Introduction to ${topic}`, 'Key concepts and tools', 'Practical exercises and case studies', 'Action planning'],
    objectives: [`Understand the essentials of ${topic}`, 'Apply the tools in day-to-day work', 'Leave with a personal action plan'],
    days: 2,
  }
}

// ---------------------------------------------------------------- fees

// Fee lines from what the brief and the person entered. `tbc` while any amount is missing.
export function feeLines(topics, amounts = [], attendees = DEFAULT_ATTENDEES) {
  const lines = topics.map((topic, i) => ({ topic, fee: Number(amounts[i]) > 0 ? Number(amounts[i]) : 0 }))
  const total = lines.reduce((n, l) => n + l.fee, 0)
  return { lines, attendees: Number(attendees) > 0 ? Number(attendees) : DEFAULT_ATTENDEES, total, tbc: lines.some((l) => !l.fee) }
}

// ---------------------------------------------------------------- the deck

export const topicHeading = (i, title, part) => `Topic ${i + 1}: ${title} – ${part[0].toUpperCase()}${part.slice(1)}`
// How well a trainer fits a topic: expertise tags count most, then words in the bio, role and background.
const wordSet = (t) => new Set((String(t).toLowerCase().match(/[a-z]{4,}/g) ?? []).map((w) => w.slice(0, 6)))
export function trainerFit(trainer, topic) {
  const want = wordSet(topic)
  if (!want.size) return 0
  const tags = (Array.isArray(trainer.expertise) ? trainer.expertise : String(trainer.expertise ?? '').split(',')).join(' ')
  const tagWords = wordSet(tags)
  const textWords = wordSet(`${trainer.bio ?? ''} ${trainer.role ?? ''} ${trainer.credentials ?? ''} ${trainer.context ?? ''}`)
  let score = 0
  for (const w of want) score += (tagWords.has(w) ? 2 : 0) + (textWords.has(w) ? 1 : 0)
  return score
}

// One trainer per topic, best fit first, nobody used twice while there are others. matched is false when nothing fits.
export function pickTrainers(library, topics) {
  const used = new Set()
  let matched = false
  const picks = []
  topics.forEach((topic, i) => {
    const ranked = library.filter((t) => !used.has(t.id)).map((t) => ({ t, s: trainerFit(t, topic) })).sort((a, b) => b.s - a.s)
    if (!ranked.length) return
    if (ranked[0].s > 0) matched = true
    used.add(ranked[0].t.id)
    picks.push({ trainer: ranked[0].t, topic, index: i, fit: ranked[0].s })
  })
  return { picks, matched }
}

const SECTION_TITLES = { executive: 'Executive Summary', methodology: 'Methodology', trainers: 'Trainers Profiles', fees: 'Investment Fees', summary: 'Summary' }

export function fallbackTexts(project) {
  const { client, topics } = project.brief
  const list = topics.join(', ')
  return {
    executive: `${client} has asked for training in ${list}. This proposal sets out a practical programme for each topic, with the objectives, the outline, the way we teach, the trainers and the investment.`,
    methodology: 'Every session is built around the participants: short inputs, then practice. Participants work through case studies, role plays and group exercises from their own context, receive feedback from the trainer and leave with an action plan they can use at work.',
    summary: `We propose ${topics.length} programmes for ${client}: ${list}. Each is practical, interactive and tailored to your teams. We would be glad to confirm dates, venue and attendees with you.`,
    methodologyBullets: ['Interactive: discussion, group work and role plays in every session', 'Practical: real cases and exercises from your own workplace', 'Feedback: coaching from the trainer during the exercises', 'Application: an action plan for each participant'],
  }
}

// The proposal, section by section, in the order the brief asked for. `deal` carries project + trainers.
export function briefSpec(deal, { brand = '', owner = '', ownerRole = '', date = '' } = {}) {
  const project = deal.project
  const { brief, data } = project
  const texts = { ...fallbackTexts(project), ...(data.texts ?? {}) }
  const fees = data.fees ?? feeLines(brief.topics, [], brief.attendees)
  const sections = []
  for (const key of brief.sections) {
    if (key === 'topics') {
      data.topics.forEach((t, i) => {
        for (const part of brief.parts) {
          if (part === 'introduction') {
            const meta = [t.days ? `Duration: ${t.days} day${t.days === 1 ? '' : 's'}` : '', 'Format: interactive, practical workshop'].filter(Boolean).join('  ·  ')
            sections.push({ heading: topicHeading(i, t.title, part), paragraphs: [t.introduction, t.tailored, meta].filter(Boolean) })
          } else sections.push({ heading: topicHeading(i, t.title, part), bullets: part === 'outline' ? t.outline : t.objectives })
        }
      })
    } else if (key === 'executive') sections.push({ heading: SECTION_TITLES.executive, paragraphs: [texts.executive] })
    else if (key === 'methodology') sections.push({ heading: SECTION_TITLES.methodology, paragraphs: [texts.methodology], bullets: texts.methodologyBullets })
    else if (key === 'trainers') {
      const list = (deal.trainers ?? []).filter((t) => t.name?.trim())
      sections.push(list.length ? { heading: SECTION_TITLES.trainers, trainers: list } : { heading: SECTION_TITLES.trainers, paragraphs: ['Our trainers for this programme will be confirmed with you.'] })
    } else if (key === 'fees') {
      const rows = fees.lines.map((l) => [l.topic, String(fees.attendees), l.fee || 'To be confirmed'])
      rows.push([`Total (${fees.lines.length} trainings)`, String(fees.attendees), fees.tbc ? 'To be confirmed' : fees.total])
      sections.push({ heading: SECTION_TITLES.fees, table: { head: ['Training', 'Attendees', 'Fee'], rows, money: [2] }, paragraphs: [`Each fee is for one training for a group of ${fees.attendees} attendees. Fees are quoted before tax. Payment terms: as agreed on acceptance.`] })
    } else if (key === 'summary') sections.push({ heading: SECTION_TITLES.summary, paragraphs: [texts.summary] })
  }
  return {
    client: brief.client,
    kind: 'Proposal',
    title: `${brief.client}: Training`, // the template adds the word "Proposal" from `kind`
    subtitle: `Proposal for ${brief.client}`,
    meta: [['Prepared for', brief.client], ['Prepared by', [`${owner}${ownerRole ? `, ${ownerRole}` : ''}`, brand].filter(Boolean).join(', ')], ['Date', date], ['Reference', deal.id]],
    sections,
  }
}

// What the head agent checks before the owner sees the document. Problems must be fixed; notes are for the owner.
export function checkSpec(spec, project) {
  const { brief, data } = project
  const problems = []
  const notes = []
  const heads = spec.sections.map((s) => s.heading)
  const expected = []
  for (const key of brief.sections) {
    if (key === 'topics') data.topics.forEach((t, i) => brief.parts.forEach((p) => expected.push(topicHeading(i, t.title, p))))
    else expected.push(SECTION_TITLES[key])
  }
  const missing = expected.filter((h) => !heads.includes(h))
  if (missing.length) problems.push(`Missing from the deck: ${missing.join('; ')}.`)
  else if (heads.join('|') !== expected.join('|')) problems.push('The sections are not in the order the brief asked for.')
  data.topics.forEach((t) => {
    if (t.source === 'placeholder') problems.push(`“${t.title}” has placeholder text: the AI was not available to write it.`)
    else if (t.source === 'drafted') notes.push(`“${t.title}” is not in the catalogue, so its content was drafted and suggested${t.related?.length ? ` (closest catalogue courses: ${t.related.map((r) => r.title).join(', ')})` : ''}. Please review it.`)
    else if (t.courseTitle && t.courseTitle.toLowerCase() !== t.title.toLowerCase()) notes.push(`“${t.title}” uses the catalogue course “${t.courseTitle}”.`)
  })
  if (!(data.fees && !data.fees.tbc)) notes.push('Fees are still “To be confirmed”.')
  if (!(data.trainers?.length)) notes.push('No trainers are named.')
  else if (data.trainerNote) notes.push(data.trainerNote)
  if (data.research?.mode === 'none') notes.push(`No research was possible${data.research.reason ? ` (${data.research.reason})` : ' (the AI was not available)'}, so the deck is not tailored to the client.`)
  else if (data.research?.mode === 'model') notes.push('The research did not use the web (online search was not available), so it comes from the AI’s general knowledge and is not verified.')
  return { problems, notes }
}
