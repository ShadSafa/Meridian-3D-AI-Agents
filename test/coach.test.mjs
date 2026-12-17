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
