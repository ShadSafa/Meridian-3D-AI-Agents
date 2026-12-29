import assert from 'node:assert/strict'
import test from 'node:test'
import { contributorsOf, relatedJobs } from '../src/lib/jobTeam.js'

test('shows what a job was opened from and what it opened', () => {
  const deals = [
    { id: 'A', stage: 's' },
    { id: 'B', stage: 's', linkedFrom: 'A' },
    { id: 'C', stage: 's', linkedFrom: 'B' },
    { id: 'D', stage: 's', linkedFrom: 'A' },
  ]
  const r = relatedJobs(deals, deals[1])
  assert.deepEqual(r.ancestors.map((d) => d.id), ['A'])
  assert.deepEqual(r.children.map((c) => [c.deal.id, c.depth]), [['C', 1]])
  assert.deepEqual(relatedJobs(deals, deals[0]).children.map((c) => `${c.deal.id}${c.depth}`), ['B1', 'C2', 'D1'])
})

test('lists who did what, the owner first', () => {
  const members = [
    { id: 'nour', name: 'Nour', color: '#a', role: 'Key Account' },
    { id: 'hana', name: 'Hana', color: '#b', role: 'Proposals' },
  ]
  const deal = {
    ownerId: 'nour',
    history: [
      { kind: 'created', by: 'You', at: 1 },
      { kind: 'agent', by: 'Hana', title: 'Writing the proposal', at: 2 },
      { kind: 'agent', by: 'Hana', title: 'Checking the margin', at: 3 },
      { kind: 'stage', by: 'Nour', at: 4 },
      { kind: 'edit', by: 'import', at: 5 },
    ],
    files: [{ kind: 'proposal', version: 2, byId: 'hana', updatedAt: 6 }],
    coachTip: { at: 7 },
  }
  const out = contributorsOf(deal, members, { head: { name: 'CEO', color: '#c' }, coach: { name: 'Compass', color: '#d' }, docLabel: () => 'Proposal' })
  assert.equal(out[0].name, 'Nour')
  assert.deepEqual(out[0].did, ['Owns this job', 'Moved it 1 time'])
  const hana = out.find((p) => p.name === 'Hana')
  assert.ok(hana.did.includes('Wrote Proposal v2'))
  assert.ok(hana.did.some((t) => t.startsWith('2 working steps')))
  assert.ok(out.some((p) => p.name === 'Compass' && p.did[0] === 'Gave advice'))
  assert.ok(out.some((p) => p.name === 'You' && p.did[0] === 'Opened the card'))
  assert.equal(out.length, 4)
})
