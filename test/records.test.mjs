import assert from 'node:assert/strict'
import test from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { createRecords } from '../server/records.js'

const fresh = () => createRecords(new DatabaseSync(':memory:'))
const ws = () => ({
  members: [{ id: 'm1', name: 'Karim' }, { id: 'm2', name: 'Nour' }],
  deals: [{ id: 2, title: 'B', stage: 'Lead' }, { id: 1, title: 'A', stage: 'Lead' }],
  emails: [], approvals: [{ id: 'a1', text: 'x' }], agentLog: [{ id: 9 }, { id: 8 }],
  settings: { brand: 'Standards', agents: { m1: { x: 1 } } },
})

test('import fills the tables and the snapshot matches, in order', () => {
  const r = fresh()
  assert.ok(r.isEmpty())
  r.syncFromWorkspace(ws(), 'import')
  assert.deepEqual(r.snapshot(), ws())
  assert.equal(r.get('deal', 1).rev, 1)
})

test('syncing the same workspace again makes no changes; a changed card makes exactly one', () => {
  const r = fresh()
  r.syncFromWorkspace(ws(), 'a')
  const s0 = r.seq()
  r.syncFromWorkspace(ws(), 'a')
  assert.equal(r.seq(), s0)
  const w = ws()
  w.deals[0].stage = 'Won'
  w.agentLog = []
  r.syncFromWorkspace(w, 'b')
  assert.equal(r.seq(), s0 + 3) // one deal edit + two log lines removed
  assert.equal(r.get('deal', 2).data.stage, 'Won')
  assert.deepEqual(r.snapshot().agentLog, [])
})

test('different records never collide', () => {
  const r = fresh()
  r.syncFromWorkspace(ws(), 'a')
  const out = r.applyChanges([
    { kind: 'deal', id: '1', baseRev: 1, set: { stage: 'Won' } },
    { kind: 'deal', id: '2', baseRev: 1, set: { stage: 'Lost' } },
  ])
  assert.ok(out.results.every((x) => x.ok))
  assert.equal(r.get('deal', 1).data.stage, 'Won')
})

test('same card, different fields: merged; same field: refused with the current record', () => {
  const r = fresh()
  r.syncFromWorkspace(ws(), 'a')
  assert.ok(r.applyChanges([{ kind: 'deal', id: '1', baseRev: 1, set: { stage: 'Won' } }]).results[0].ok)
  const merged = r.applyChanges([{ kind: 'deal', id: '1', baseRev: 1, set: { title: 'A2' } }]).results[0]
  assert.ok(merged.ok)
  assert.deepEqual([r.get('deal', 1).data.stage, r.get('deal', 1).data.title], ['Won', 'A2'])
  const clash = r.applyChanges([{ kind: 'deal', id: '1', baseRev: 1, set: { stage: 'Lost' } }]).results[0]
  assert.equal(clash.ok, false)
  assert.equal(clash.current.data.stage, 'Won')
})

test('create, delete, and unset', () => {
  const r = fresh()
  r.syncFromWorkspace(ws(), 'a')
  assert.ok(r.applyChanges([{ kind: 'deal', id: '3', baseRev: 0, data: { id: 3, title: 'C' } }]).results[0].ok)
  assert.equal(r.snapshot().deals[0].id, 3) // new cards go first
  r.applyChanges([{ kind: 'member', id: 'm3', baseRev: 0, data: { id: 'm3' } }])
  assert.equal(r.snapshot().members.at(-1).id, 'm3') // new reps go last
  r.applyChanges([{ kind: 'deal', id: '3', baseRev: 1, unset: ['title'] }])
  assert.equal('title' in r.get('deal', 3).data, false)
  assert.ok(r.applyChanges([{ kind: 'deal', id: '3', baseRev: 2, del: true }]).results[0].ok)
  assert.equal(r.get('deal', 3), null)
  assert.equal(r.applyChanges([{ kind: 'deal', id: '3', baseRev: 2, set: { x: 1 } }]).results[0].ok, false)
})

test('changesSince lets a browser catch up; allow() filters', () => {
  const r = fresh()
  r.syncFromWorkspace(ws(), 'a')
  const mark = r.seq()
  r.applyChanges([{ kind: 'deal', id: '1', baseRev: 1, set: { stage: 'Won' } }, { kind: 'deal', id: '2', baseRev: 1, set: { stage: 'Won' } }])
  const all = r.changesSince(mark)
  assert.equal(all.changes.length, 2)
  assert.equal(all.seq, r.seq())
  assert.equal(r.changesSince(mark, { allow: (c) => c.id === '2' }).changes.length, 1)
  const blocked = r.applyChanges([{ kind: 'deal', id: '1', baseRev: 2, set: { stage: 'Lost' } }], { allow: () => false })
  assert.equal(blocked.results[0].forbidden, true)
})

test('history and revert', () => {
  const r = fresh()
  r.syncFromWorkspace(ws(), 'a')
  r.applyChanges([{ kind: 'deal', id: '1', baseRev: 1, set: { stage: 'Won' } }], { by: 'Hady' })
  const h = r.history('deal', 1)
  assert.equal(h[0].by, 'Hady')
  assert.deepEqual(h[0].fields, ['stage'])
  r.revert('deal', 1, h[0].seq, { by: 'Admin' })
  assert.equal(r.get('deal', 1).data.stage, 'Lead')
  assert.equal(r.history('deal', 1).length, 3)
  assert.throws(() => r.revert('deal', 2, h[0].seq), /no longer kept/)
})
