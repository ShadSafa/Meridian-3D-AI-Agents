import test from 'node:test'
import assert from 'node:assert/strict'
import { amountHolders } from '../src/amounts.js'

const sales = (st) => ['Sale', 'Signed', 'ConsSale'].includes(st)

test('only the first sales card of a chain holds the amount', () => {
  const deals = [
    { id: 'L', stage: 'Lead' }, // not a sales card
    { id: 'S', stage: 'Signed', linkedFrom: 'L' }, // first sales card: holds
    { id: 'P', stage: 'Proposal ready', linkedFrom: 'S' }, // other pipeline: never summed anyway
    { id: 'C', stage: 'ConsSale', linkedFrom: 'P' }, // a sales card under a sales card: does not hold
    { id: 'X', stage: 'Sale' }, // another deal
  ]
  const { holders, parents } = amountHolders(deals, sales)
  assert.deepEqual([...holders].sort(), ['S', 'X'])
  assert.equal(parents.get('C'), 'S')
})

test('a loop in linkedFrom does not hang', () => {
  const { holders } = amountHolders([{ id: 'A', stage: 'Sale', linkedFrom: 'B' }, { id: 'B', stage: 'Proposal', linkedFrom: 'A' }], sales)
  assert.deepEqual([...holders], ["A"])
})
