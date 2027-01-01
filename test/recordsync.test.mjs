import assert from 'node:assert/strict'
import test from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { createRecords } from '../server/records.js'
import { allOps, applyIncoming, applyResults, recordsToWorkspace, syncedFrom } from '../src/lib/recordSync.js'

const ws0 = () => ({
  members: [{ id: 'm1', name: 'Karim' }],
  deals: [{ id: 2, title: 'B', stage: 'Lead' }, { id: 1, title: 'A', stage: 'Lead' }],
  emails: [], approvals: [], agentLog: [{ id: 9 }],
  settings: { brand: 'Standards', agents: { m1: { x: 1 }, m2: { y: 1 } } },
})

// Two browsers and one server, using the real server module and the real client functions.
function browser(server) {
  const { records, seq } = server.all()
  const b = { ws: recordsToWorkspace(records), synced: syncedFrom(records), seq }
  b.push = () => {
    const ops = allOps(b.ws, b.synced)
    if (ops.length) applyResults(b.ws, b.synced, ops, server.applyChanges(ops, { by: 'x' }).results)
    const res = server.changesSince(b.seq)
    b.seq = res.seq
    applyIncoming(b.ws, b.synced, res.changes)
    return ops
  }
  return b
}
const setup = () => {
  const server = createRecords(new DatabaseSync(':memory:'))
  server.syncFromWorkspace(ws0(), 'import')
  return server
}

test('first load gives back the same data and nothing to send', () => {
  const server = setup()
  const a = browser(server)
  assert.deepEqual(a.ws, ws0())
  assert.equal(allOps(a.ws, a.synced).length, 0)
})

test('an edit sends only that field of that card', () => {
  const a = browser(setup())
  a.ws.deals[1].stage = 'Won'
  const ops = allOps(a.ws, a.synced)
  assert.deepEqual(ops, [{ kind: 'deal', id: '1', baseRev: 1, set: { stage: 'Won' } }])
})

test('two browsers editing different cards, and different fields of one card, keep both', () => {
  const server = setup()
  const a = browser(server)
  const b = browser(server)
  a.ws.deals[0].stage = 'Won' // card 2
  b.ws.deals[1].stage = 'Lost' // card 1
  a.push()
  b.push()
  a.push()
  assert.equal(b.ws.deals.find((d) => d.id === 2).stage, 'Won')
  assert.equal(a.ws.deals.find((d) => d.id === 1).stage, 'Lost')
  a.ws.deals[0].title = 'B!'
  b.ws.deals[0].stage = 'Lead2'
  b.push() // b saves first
  a.push() // a's title merges onto b's stage
  b.push()
  for (const x of [a, b]) assert.deepEqual([x.ws.deals[0].title, x.ws.deals[0].stage], ['B!', 'Lead2'])
})

test('the same field: the second save gives way, only for that card', () => {
  const server = setup()
  const a = browser(server)
  const b = browser(server)
  a.ws.deals[0].stage = 'Won'
  b.ws.deals[0].stage = 'Lost'
  b.ws.deals[1].title = 'A2'
  a.push()
  b.push()
  assert.equal(b.ws.deals[0].stage, 'Won') // gave way
  assert.equal(b.ws.deals[1].title, 'A2') // the other edit still went through
  a.push()
  assert.equal(a.ws.deals[1].title, 'A2')
})

test('edits to different settings keys (two reps) merge; new cards arrive first; deletes propagate', () => {
  const server = setup()
  const a = browser(server)
  const b = browser(server)
  a.ws.settings.agents = { ...a.ws.settings.agents, m1: { x: 2 } }
  b.ws.settings.agents = { ...b.ws.settings.agents, m2: { y: 2 } }
  a.ws.deals.unshift({ id: 3, title: 'C', stage: 'Lead' })
  b.ws.deals = b.ws.deals.filter((d) => d.id !== 1)
  a.push()
  b.push()
  a.push()
  for (const x of [a, b]) {
    assert.deepEqual(x.ws.settings.agents, { m1: { x: 2 }, m2: { y: 2 } })
    assert.deepEqual(x.ws.deals.map((d) => d.id), [3, 2])
  }
})

test('a refused delete or a record that is gone drops our copy', () => {
  const server = setup()
  const a = browser(server)
  const b = browser(server)
  a.ws.deals = a.ws.deals.filter((d) => d.id !== 1)
  a.push()
  b.ws.deals[1].stage = 'Won'
  b.push()
  assert.deepEqual(b.ws.deals.map((d) => d.id), [2])
})

test('unsent local edits survive incoming changes to other fields', () => {
  const server = setup()
  const a = browser(server)
  const b = browser(server)
  b.ws.deals[1].stage = 'Won'
  b.push()
  a.ws.deals[1].title = 'mine' // not sent yet
  const res = server.changesSince(a.seq)
  applyIncoming(a.ws, a.synced, res.changes)
  assert.deepEqual([a.ws.deals[1].title, a.ws.deals[1].stage], ['mine', 'Won'])
  a.seq = res.seq
  a.push()
  assert.equal(server.get('deal', 1).data.title, 'mine')
  assert.equal(server.get('deal', 1).data.stage, 'Won')
})
