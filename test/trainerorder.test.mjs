import test from 'node:test'
import assert from 'node:assert/strict'
import { trainersInOrder } from '../src/lib/trainerOrder.js'

const list = [{ name: 'Adib Dorra' }, { name: 'Dana Amhaz' }, { name: 'Dr. Hady Safa' }, { name: 'Dina Chami', pinned: true }]
test('pinned first, then the CEO, then the rest in their order', () => {
  assert.deepEqual(trainersInOrder(list, ['Hady']).map((t) => t.name), ['Dina Chami', 'Dr. Hady Safa', 'Adib Dorra', 'Dana Amhaz'])
})
test('the default head name "CEO" does not reorder anything', () => {
  assert.deepEqual(trainersInOrder(list, ['CEO']).map((t) => t.name), ['Dina Chami', 'Adib Dorra', 'Dana Amhaz', 'Dr. Hady Safa'])
})
test('matches whole words only and leaves the saved list alone', () => {
  const l = [{ name: 'Hadyan Ali' }, { name: 'Dr. Hady Safa' }]
  assert.equal(trainersInOrder(l, ['Hady'])[0].name, 'Dr. Hady Safa')
  assert.equal(l[0].name, 'Hadyan Ali')
})
