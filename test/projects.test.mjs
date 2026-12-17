import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { checkSpec, briefSpec, feeLines, matchTopic, parseBrief, pickAssignee, pickOwner, planTasks, readDraft, readyTasks, topicHeading } from '../src/projects.js'
import { makeSkill } from '../src/skills.js'

const BRIEF = `Create a client-ready .PPTX proposal for Azadea. Research Azadea online first, then tailor the proposal accordingly.

Required training topics:

Time and Stress Management
Introduction to Supply Chain
Leadership for Supervisors
Required sequence in the deck:

Executive Summary
Topic 1
\tIntroduction
\tOutline
\tObjectives
Topic 2
\tIntroduction
\tOutline
\tObjectives
Topic 3
\tIntroduction
\tOutline
\tObjectives
Methodology (emphasize interactive and practical learning)
Trainers Profiles
Investment Fees
Summary
Execution requirements:

Produce a final .pptx file.
Keep content professional and client-facing.
Coordinate with Proposal/Training resources as needed, but maintain ownership.
Give that to Nour.`

const courses = JSON.parse(fs.readFileSync(new URL('../public/courses.json', import.meta.url), 'utf8'))

test('the Azadea brief is read: client, topics, sequence, owner, format', () => {
  const b = parseBrief(BRIEF)
  assert.equal(b.client, 'Azadea')
  assert.deepEqual(b.topics, ['Time and Stress Management', 'Introduction to Supply Chain', 'Leadership for Supervisors'])
  assert.deepEqual(b.sections, ['executive', 'topics', 'methodology', 'trainers', 'fees', 'summary'])
  assert.deepEqual(b.parts, ['introduction', 'outline', 'objectives'])
  assert.equal(b.ownerName, 'Nour')
  assert.equal(b.format, 'pptx')
  assert.equal(b.research, true)
  assert.equal(b.methodologyNote, 'emphasize interactive and practical learning')
  assert.equal(b.attendees, 0)
})

test('fees and attendees are picked up when the brief states them', () => {
  const b = parseBrief('Make a proposal for Acme.\nRequired training topics:\nNegotiation\nCoaching\n\nFee per training: $4,500 for 20 attendees. Give it to Rami.')
  assert.equal(b.fees.each, 4500)
  assert.equal(b.attendees, 20)
  assert.equal(b.ownerName, 'Rami')
  const c = parseBrief('Proposal for Acme.\nTopics: Negotiation, Coaching and Selling')
  assert.deepEqual(c.topics, ['Negotiation', 'Coaching', 'Selling'])
  assert.deepEqual(c.sections, ['executive', 'topics', 'methodology', 'trainers', 'fees', 'summary'], 'a brief with no sequence gets the usual one')
})

test('a sequence in another order is followed', () => {
  const b = parseBrief('Proposal for Acme.\nTopics: A, B\n\nSequence in the deck:\nSummary\nTopic 1\n\tOutline\n\tObjectives\nInvestment')
  assert.deepEqual(b.sections, ['summary', 'topics', 'fees'])
  assert.deepEqual(b.parts, ['outline', 'objectives'])
})

test('the catalogue is searched first: found, related, or not found', () => {
  const supply = matchTopic(courses, 'Introduction to Supply Chain')
  assert.equal(supply.course?.title, 'Supply Chain Management')
  const time = matchTopic(courses, 'Time and Stress Management')
  assert.equal(time.course, null, 'there is no stress course, so it is not "found"')
  assert.ok(time.related.some((r) => r.title === 'Time and Task Management'), 'the close course is suggested')
  const lead = matchTopic(courses, 'Leadership for Supervisors')
  assert.equal(lead.course, null)
  assert.ok(lead.related.some((r) => /Supervisory/.test(r.title)))
  assert.deepEqual(matchTopic(courses, 'Underwater Basket Weaving').related, [])
  assert.equal(matchTopic(courses, 'Advanced Supervisory Skills').course?.title, 'Advanced Supervisory Skills')
})

const skill = (name, tags) => makeSkill({ name, tags, body: 'x' })
const team = [
  { id: 'karim', name: 'Karim', role: 'Lead Trainer & Consultant', skills: [skill('Lead Trainer', ['training', 'consultancy', 'programme', 'delivery'])] },
  { id: 'nour', name: 'Nour', role: 'Client Partner, Corporate Training', skills: [skill('Client Partner', ['corporate', 'client', 'proposal'])] },
  { id: 'omar', name: 'Omar', role: 'Proposals & Pricing', skills: [skill('Proposals & Pricing', ['proposal', 'pricing', 'fee', 'quote'])] },
  { id: 'yara', name: 'Yara', role: 'Curriculum & Content Designer', skills: [skill('Curriculum', ['curriculum', 'content', 'outline', 'objectives', 'agenda', 'course'])] },
  { id: 'ziad', name: 'Ziad', role: 'Learning Needs Analyst', skills: [skill('Needs analyst', ['needs', 'analysis', 'audience', 'enquiry'])] },
]

test('each task goes to the member whose skills fit it, and the named person owns the deck', () => {
  const { ownerId, tasks } = planTasks(parseBrief(BRIEF), team)
  assert.equal(ownerId, 'nour')
  const by = Object.fromEntries(tasks.map((t) => [t.id, t.assigneeId]))
  assert.equal(by.research, 'ziad')
  assert.equal(by['topic-0'], 'yara')
  assert.equal(by.trainers, 'karim')
  assert.equal(by.pricing, 'omar')
  assert.equal(by.deck, 'nour')
  assert.equal(by.review, 'head')
  assert.deepEqual(tasks.find((t) => t.id === 'deck').deps, ['research', 'topic-0', 'topic-1', 'topic-2', 'trainers', 'pricing'])
})

test('work starts in the right order: what waits for nothing first', () => {
  const { tasks } = planTasks(parseBrief(BRIEF), team)
  assert.deepEqual(readyTasks(tasks).map((t) => t.id), ['research', 'trainers', 'pricing'])
  const after = tasks.map((t) => (['research', 'trainers', 'pricing'].includes(t.id) ? { ...t, status: 'done' } : t))
  assert.deepEqual(readyTasks(after).map((t) => t.id), ['topic-0', 'topic-1', 'topic-2'])
  assert.deepEqual(readyTasks(after.map((t) => (t.id.startsWith('topic') ? { ...t, status: 'done' } : t))).map((t) => t.id), ['deck'])
})

test('an unknown owner name falls back to a client partner; nobody with the skills falls back to the owner', () => {
  assert.equal(pickOwner(team, 'Zed').id, 'nour')
  assert.equal(pickAssignee([{ id: 'a', name: 'A', role: 'Dancer', skills: [] }], 'pricing'), null)
  const { tasks } = planTasks(parseBrief(BRIEF), [{ id: 'a', name: 'A', role: 'Dancer', skills: [] }])
  assert.ok(tasks.every((t) => t.assigneeId === 'a' || t.assigneeId === 'head'))
})

test('an AI draft is read only when it is complete', () => {
  const ok = readDraft('Here you go: {"introduction":"Intro text.","outline":["a","b","c"],"objectives":["x","y","z"],"days":3}')
  assert.equal(ok.days, 3)
  assert.equal(readDraft('{"introduction":"x","outline":["a"],"objectives":[]}'), null)
  assert.equal(readDraft('not json'), null)
})

test('fees: a line per training and a total; missing amounts stay "to be confirmed"', () => {
  const none = feeLines(['A', 'B', 'C'])
  assert.equal(none.tbc, true)
  assert.equal(none.attendees, 20)
  const all = feeLines(['A', 'B', 'C'], [4000, 3500, '5000'], 20)
  assert.equal(all.total, 12500)
  assert.equal(all.tbc, false)
})

function project(over = {}) {
  const brief = parseBrief(BRIEF)
  const topics = brief.topics.map((title) => ({ title, source: 'drafted', introduction: `About ${title}.`, tailored: 'Why it matters.', outline: ['o1', 'o2', 'o3'], objectives: ['b1', 'b2', 'b3'], days: 2, related: [] }))
  return { brief, data: { topics, fees: feeLines(brief.topics, [4000, 3500, 5000], 20), research: { mode: 'web' }, trainers: [{ name: 'T' }], ...over } }
}

test('the deck follows the sequence in the brief, with the fees as a table', () => {
  const p = project()
  const spec = briefSpec({ id: 'PR-1', project: p, trainers: [{ name: 'Feras Banna', role: 'Consultant | Trainer' }] }, { brand: 'Standards', owner: 'Nour', date: '17 December 2026' })
  const heads = spec.sections.map((s) => s.heading)
  assert.deepEqual(heads, [
    'Executive Summary',
    ...[0, 1, 2].flatMap((i) => ['introduction', 'outline', 'objectives'].map((part) => topicHeading(i, p.brief.topics[i], part))),
    'Methodology',
    'Trainers Profiles',
    'Investment Fees',
    'Summary',
  ])
  const fees = spec.sections.find((s) => s.heading === 'Investment Fees')
  assert.equal(fees.table.rows.length, 4, 'three trainings and a total')
  assert.deepEqual(fees.table.rows[3], ['Total (3 trainings)', '20', 12500])
  assert.equal(spec.title, 'Azadea: Training')
})

test('the head agent checks the deck against the brief', () => {
  const p = project()
  const deal = { id: 'PR-1', project: p, trainers: [{ name: 'T' }] }
  const spec = briefSpec(deal)
  assert.deepEqual(checkSpec(spec, p).problems, [])
  assert.ok(checkSpec(spec, p).notes.some((n) => /not in the catalogue/.test(n)))
  const broken = { ...spec, sections: spec.sections.filter((s) => s.heading !== 'Methodology') }
  assert.match(checkSpec(broken, p).problems[0], /Methodology/)
  const swapped = { ...spec, sections: [...spec.sections].reverse() }
  assert.match(checkSpec(swapped, p).problems[0], /order/)
  const placeholder = project({ topics: p.data.topics.map((t, i) => (i ? t : { ...t, source: 'placeholder' })) })
  assert.match(checkSpec(briefSpec({ id: 'x', project: placeholder }), placeholder).problems[0], /placeholder/)
  const unsure = project({ trainerNote: 'Please confirm the trainers.' })
  assert.ok(checkSpec(briefSpec({ id: 'x', project: unsure }), unsure).notes.includes('Please confirm the trainers.'))
  const tbc = project({ fees: feeLines(p.brief.topics, [], 20) })
  assert.ok(checkSpec(briefSpec({ id: 'x', project: tbc }), tbc).notes.some((n) => /To be confirmed/.test(n)))
})

test('trainers are matched to topics by their expertise', async () => {
  const { pickTrainers } = await import('../src/projects.js')
  const lib = [
    { id: 'a', name: 'A', role: 'Consultant | Trainer', expertise: ['leadership', 'coaching'] },
    { id: 'b', name: 'B', role: 'Consultant | Trainer', expertise: ['supply chain', 'logistics'], bio: 'Procurement and Lean.' },
    { id: 'c', name: 'C', role: 'Consultant | Trainer', expertise: [], bio: 'Time management and stress.' },
  ]
  const { picks, matched } = pickTrainers(lib, ['Introduction to Supply Chain', 'Leadership for Supervisors', 'Time and Stress Management'])
  assert.ok(matched)
  assert.deepEqual(picks.map((p) => p.trainer.id), ['b', 'a', 'c'])
  assert.equal(pickTrainers([{ id: 'x', name: 'X', role: 'Trainer', expertise: [] }], ['Supply chain']).matched, false)
})
