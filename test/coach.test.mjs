import test from 'node:test'
import assert from 'node:assert/strict'
import { addLog, findGaps, offlineChecks, pairingLine, parseReview, reviewLine, reviewResult, specText } from '../src/coach.js'

const sk = (name, tags = [], builtin) => ({ id: name, name, tags, builtin })
const members = [
  { id: 'a', name: 'Ann', skills: [sk('Objection handling', ['objection', 'pricing'])] },
  { id: 'b', name: 'Bo', skills: [sk('Training proposals', ['proposal', 'training']), sk('PDF documents', [], 'pdf')] },
  { id: 'c', name: 'Cy', skills: [] },
]

test('a gap is found when a colleague has the skill a card needs', () => {
  const gaps = findGaps({
    member: members[0],
    members,
    deals: [{ id: 'D1', company: 'Azadea', title: 'Training proposal' }],
    jobText: (d) => `Prepare proposal ${d.title}`,
    wantedDocs: () => [{ format: 'pdf' }],
  })
  assert.deepEqual(gaps.map((g) => [g.kind, g.mentor]), [['skill', 'Bo'], ['document', 'Bo']])
  assert.match(pairingLine(gaps[0]), /Bo has the “Training proposals” skill/)
  assert.match(pairingLine(gaps[1]), /Bo can file PDF/)
})

test('no gap when the member already has the skill, or nobody can help', () => {
  const none = findGaps({ member: members[1], members, deals: [{ id: 'D1', company: 'X', title: 'training proposal' }], jobText: (d) => d.title })
  assert.equal(none.length, 0)
  const alone = findGaps({ member: members[2], members: [members[2]], deals: [{ id: 'D1', company: 'X', title: 'proposal' }], jobText: (d) => d.title })
  assert.equal(alone.length, 0)
})

test('offline checks catch placeholders and empty sections', () => {
  const bad = { title: 'T', sections: [{ heading: 'Intro', paragraphs: ['Lorem ipsum dolor'] }, { heading: 'Empty' }, { heading: 'Fees', paragraphs: ['Total undefined'] }] }
  const issues = offlineChecks(bad)
  assert.equal(issues.length, 3)
  const good = { title: 'T', sections: [{ heading: 'Intro', paragraphs: ['A real paragraph.'] }, { heading: 'Fees', table: { head: ['a'], rows: [['x', '1']] } }] }
  assert.deepEqual(offlineChecks(good), [])
  assert.match(specText(good), /x \| 1/)
})

test('the AI answer is read safely and an unreadable one is not a pass', () => {
  assert.deepEqual(parseReview('Sure: {"ok": false, "issues": ["Promises a refund"]}'), { ok: false, issues: ['Promises a refund'] })
  assert.deepEqual(parseReview('{"ok": true, "issues": []}'), { ok: true, issues: [] })
  assert.equal(parseReview('looks fine to me'), null)
  const r = reviewResult({ offline: [], ai: null })
  assert.equal(r.mode, 'basic')
  assert.match(reviewLine(r), /company rules were not checked/)
  assert.match(reviewLine(reviewResult({ offline: [], ai: { ok: true, issues: [] }, rulesChecked: true })), /matches the company rules/)
  assert.match(reviewLine(reviewResult({ offline: ['Broken.'], ai: { ok: false, issues: ['Bad.'] } })), /Broken\. Bad\./)
})

test('the coaching log keeps the newest entries', () => {
  let log = []
  for (let i = 0; i < 15; i++) log = addLog(log, { at: i, text: `t${i}` })
  assert.equal(log.length, 12)
  assert.equal(log[0].text, 't14')
})

import { coachCandidates, isWorkable, paceGapMs, COACH_GAP_MS, WORK_GAP_MS } from '../src/coach.js'

const OPEN = ['New', 'Proposal']
test('the coach only visits people who have business, and not twice within an hour', () => {
  const now = 10_000_000
  const members = [{ id: 'a', guidedUntil: 0 }, { id: 'b', guidedUntil: 0 }, { id: 'c', guidedUntil: now - 1000 }, { id: 'd', guidedUntil: 0, active: false }]
  const deals = [{ id: '1', stage: 'New', ownerId: 'a' }, { id: '2', stage: 'Won', ownerId: 'b' }, { id: '3', stage: 'Proposal', ownerId: 'c' }, { id: '4', stage: 'New', ownerId: 'd' }]
  assert.deepEqual(coachCandidates({ members, deals, openStages: OPEN, now }).map((m) => m.id), ['a'])
  assert.deepEqual(coachCandidates({ members, deals: [], openStages: OPEN, now }), []) // no business, no coaching
  assert.equal(coachCandidates({ members: [{ id: 'c', guidedUntil: now - COACH_GAP_MS - 1 }], deals, openStages: OPEN, now }).length, 1)
})

test('a card is given to the AI only when it is open, not awaiting approval, and not worked on within the hour', () => {
  const now = 10_000_000
  const ctx = { openStages: OPEN, approvals: [], now }
  assert.equal(isWorkable({ id: '1', stage: 'New' }, ctx), true)
  assert.equal(isWorkable({ id: '1', stage: 'Won' }, ctx), false)
  assert.equal(isWorkable({ id: '1', stage: 'New' }, { ...ctx, approvals: [{ dealId: '1' }] }), false)
  assert.equal(isWorkable({ id: '1', stage: 'New', history: [{ kind: 'agent', at: now - 1000 }] }, ctx), false)
  assert.equal(isWorkable({ id: '1', stage: 'New', history: [{ kind: 'agent', at: now - WORK_GAP_MS - 1 }] }, ctx), true)
  assert.equal(isWorkable({ id: '1', stage: 'New', history: [{ kind: 'edit', at: now - 1000 }] }, ctx), true)
})

test('AI pace shortens the wait before a card gets another turn', () => {
  assert.equal(paceGapMs({}), WORK_GAP_MS)
  assert.equal(paceGapMs({ aiPaceMinutes: 15 }), 15 * 60_000)
  assert.equal(paceGapMs({ aiPaceMinutes: 500 }), WORK_GAP_MS)
  const now = Date.now()
  const deal = { id: '1', stage: 'New', history: [{ kind: 'agent', at: now - 20 * 60_000 }] }
  const ctx = { openStages: ['New'], approvals: [], now }
  assert.equal(isWorkable(deal, ctx), false)
  assert.equal(isWorkable(deal, { ...ctx, gapMs: paceGapMs({ aiPaceMinutes: 15 }) }), true)
})

test('a step that waits for a person is worked once, then left alone', () => {
  const ctx = { openStages: ['Mid', 'Last'], waitStages: ['Last'], now: 1e9, gapMs: 1000 }
  const arrived = { kind: 'stage', to: 'Last', at: 1 }
  assert.equal(isWorkable({ id: '1', stage: 'Last', history: [arrived] }, ctx), true)
  assert.equal(isWorkable({ id: '1', stage: 'Last', history: [arrived, { kind: 'agent', at: 2 }] }, ctx), false)
  assert.equal(isWorkable({ id: '1', stage: 'Last', history: [{ kind: 'agent', at: 0 }, arrived] }, ctx), true)
  assert.equal(isWorkable({ id: '1', stage: 'Mid', history: [{ kind: 'agent', at: 1e9 - 10 }] }, ctx), false)
})

test('a step that holds for the cards it opened is worked once, until they are done', () => {
  let open = true
  const ctx = { openStages: ['Prop'], holds: () => open, now: 1e9, gapMs: 1000 }
  const card = { id: '1', stage: 'Prop', history: [{ kind: 'stage', to: 'Prop', at: 1 }] }
  assert.equal(isWorkable(card, ctx), true)
  assert.equal(isWorkable({ ...card, history: [...card.history, { kind: 'agent', at: 2 }] }, ctx), false)
  open = false
  assert.equal(isWorkable({ ...card, history: [...card.history, { kind: 'agent', at: 2 }] }, ctx), true)
})

test('the coach does not visit someone who is on a call', () => {
  const crew = [{ id: "a", callUntil: 20_000_000 }, { id: "b" }]
  const deals = [{ stage: 'Open', ownerId: 'a' }, { stage: 'Open', ownerId: 'b' }]
  const got = coachCandidates({ members: crew, deals, openStages: ['Open'], now: 10_000_000 })
  assert.deepEqual(got.map((m) => m.id), ['b'])
})
