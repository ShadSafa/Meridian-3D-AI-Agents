import test from 'node:test'
import assert from 'node:assert/strict'
import { orgTree } from '../src/lib/orgTree.js'

const members = [{ id: 'm' }, { id: 'n' }, { id: 'a', reportsTo: 'n' }, { id: 'b', reportsTo: 'a' }, { id: 'z', reportsTo: 'gone' }]
test('builds the tree from reportsTo', () => {
  const t = orgTree(members)
  assert.deepEqual(t.map((r) => r.m.id), ['m', 'n', 'z'])
  assert.deepEqual(t[1].kids.map((k) => k.m.id), ['a'])
  assert.deepEqual(t[1].kids[0].kids.map((k) => k.m.id), ['b'])
})
test('a loop in the data shows everyone once and does not hang', () => {
  const t = orgTree([{ id: 'x', reportsTo: 'y' }, { id: 'y', reportsTo: 'x' }])
  const all = []
  const walk = (n) => (all.push(n.m.id), n.kids.forEach(walk))
  t.forEach(walk)
  assert.deepEqual(all.sort(), ['x', 'y'])
})
