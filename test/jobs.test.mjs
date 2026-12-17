import test from 'node:test'
import assert from 'node:assert/strict'
import { jobFinished, jobLine, limitOf, nextParts, pickMaker, planJob } from '../src/jobs.js'

const pdf = { id: 'p', name: 'Pia', skills: [{ builtin: 'pdf' }] }
const both = { id: 'b', name: 'Bo', skills: [{ builtin: 'pdf' }, { builtin: 'xlsx' }] }
const word = { id: 'w', name: 'Wei', skills: [{ builtin: 'docx' }] }
const none = { id: 'n', name: 'Nia', skills: [] }
const kinds = {
  invitation: { label: 'Invitation', formats: ['pdf', 'docx'] },
  attendees: { label: 'Attendee list', formats: ['xlsx', 'pdf'] },
  statement: { label: 'Fee statement', formats: ['pdf', 'xlsx'] },
  hidden: { label: 'Hidden', formats: ['pdf'], hidden: true },
}

test('a request naming several documents becomes one part each, spread over different people', () => {
  const parts = planJob({ text: 'Prepare the invitation, the attendee list and a fee statement', members: [pdf, both, word, none], ownerId: 'p', kinds })
  assert.deepEqual(parts.map((p) => [p.kind, p.format]), [['invitation', 'pdf'], ['attendees', 'xlsx'], ['statement', 'pdf']])
  assert.equal(new Set(parts.slice(0, 2).map((p) => p.assigneeId)).size, 2) // the first two run side by side
  assert.ok(parts.every((p) => p.status === 'todo'))
})

test('a part nobody can file is blocked, not given to someone who cannot', () => {
  const parts = planJob({ text: 'invitation and attendee list', members: [none, word], ownerId: 'n', kinds })
  assert.equal(parts[0].assigneeId, 'w') // docx invitation
  assert.equal(parts[0].format, 'docx')
  assert.equal(parts[1].status, 'blocked')
  assert.match(parts[1].note, /Nobody on the team can file XLSX or PDF/)
})

test('the parallel limit and one-task-per-person are respected', () => {
  const parts = [1, 2, 3, 4, 5].map((i) => ({ id: `p${i}`, status: 'todo', assigneeId: i === 4 ? 'a' : `x${i}` }))
  assert.deepEqual(nextParts(parts, 3).map((p) => p.id), ['p1', 'p2', 'p3'])
  parts[0].status = 'working'
  assert.deepEqual(nextParts(parts, 3).map((p) => p.id), ['p2', 'p3'])
  const same = [{ id: 'a', status: 'todo', assigneeId: 'z' }, { id: 'b', status: 'todo', assigneeId: 'z' }]
  assert.deepEqual(nextParts(same, 4).map((p) => p.id), ['a'])
})

test('the limit setting falls back safely', () => {
  assert.equal(limitOf({}), 4)
  assert.equal(limitOf({ parallelLimit: 2 }), 2)
  assert.equal(limitOf({ parallelLimit: 99 }), 8)
  assert.equal(limitOf({ parallelLimit: 0 }), 4)
  assert.equal(limitOf({ parallelLimit: 'x' }), 4)
})

test('the merged line names who made what and what is missing', () => {
  const parts = [
    { label: 'Invitation', format: 'pdf', assigneeId: 'p', status: 'done' },
    { label: 'Fee statement', format: 'xlsx', assigneeId: 'b', status: 'failed', note: 'The document could not be made.' },
  ]
  assert.equal(jobFinished(parts), true)
  assert.equal(jobLine(parts, (id) => ({ p: 'Pia', b: 'Bo' })[id]), '1 of 2 documents ready: Invitation (PDF, Pia). Not made: Fee statement (The document could not be made.).')
  assert.equal(pickMaker([none], 'pdf', [], 'n'), undefined)
})
