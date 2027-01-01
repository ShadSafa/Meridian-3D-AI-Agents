import test from 'node:test'
import assert from 'node:assert/strict'
import { bossesOf, reportsOf, scopeOf, wouldLoop } from '../src/lib/scope.js'

const members = [
  { id: 'n', name: 'Nourhane' },
  { id: 'a', name: 'A', reportsTo: 'n' },
  { id: 'b', name: 'B', reportsTo: 'a' },
  { id: 'c', name: 'C' },
  { id: 'm', name: 'Mariana', reportsTo: null },
  { id: 'd', name: 'D', reportsTo: 'm' },
]
test('a manager works on their rep and everyone below', () => {
  assert.deepEqual([...scopeOf({ role: 'manager', repId: 'n' }, members)].sort(), ['a', 'b', 'n'])
  assert.deepEqual([...scopeOf({ role: 'manager', repId: 'm' }, members)].sort(), ['d', 'm'])
})
test('admins, members and no login see everything', () => {
  assert.equal(scopeOf({ role: 'admin' }, members), null)
  assert.equal(scopeOf({ role: 'member' }, members), null)
  assert.equal(scopeOf(null, members), null)
})
test('a manager without a rep works on nothing yet', () => {
  assert.equal(scopeOf({ role: 'manager', repId: '' }, members).size, 0)
  assert.equal(scopeOf({ role: 'manager', repId: 'gone' }, members).size, 0)
})
test('loops are refused and cycles do not hang', () => {
  assert.ok(wouldLoop(members, 'n', 'b'))
  assert.ok(wouldLoop(members, 'n', 'n'))
  assert.ok(!wouldLoop(members, 'b', 'c'))
  const loop = [{ id: 'x', reportsTo: 'y' }, { id: 'y', reportsTo: 'x' }]
  assert.deepEqual([...reportsOf(loop, 'x')], ['y'])
  assert.deepEqual(bossesOf(loop, 'x'), ['y', 'x'])
})
test('lists the chain of bosses', () => {
  assert.deepEqual(bossesOf(members, 'b'), ['a', 'n'])
})
