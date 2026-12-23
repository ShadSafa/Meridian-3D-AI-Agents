import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { creditLateWins } from '../src/salesCredit.js'

const pack = JSON.parse(fs.readFileSync(new URL('../src/packs/standards.json', import.meta.url), 'utf8'))
const wonOf = (p) => p.stages.find((s) => s.kind === 'won').id

test('the main pipeline and the pipelines marked sales count toward the totals', () => {
  const sales = [pack.pipeline, ...pack.pipelines.filter((p) => p.sales)]
  assert.deepEqual(pack.pipelines.filter((p) => p.sales).map((p) => p.id), ['consultancy-sales', 'enrollments'])
  const finished = pack.pipelines.filter((p) => !p.sales).map(wonOf)
  assert.ok(finished.includes('Proposal ready'), 'a finished proposal is work, not a sale')
  assert.ok(finished.includes('Payment collected'), 'a collected invoice would count the same sale twice')
  assert.ok(sales.length === 3)
})

test('cards finished earlier are credited once', () => {
  const opts = { isWon: (s) => ['WON', 'Consultancy signed'].includes(s), mainWon: 'WON' }
  const members = [{ id: 'a', sales: 100, deals: 1 }, { id: 'b', sales: 0, deals: 0 }]
  const deals = [
    { id: '1', stage: 'Consultancy signed', ownerId: 'a', value: 4500 },
    { id: '2', stage: 'Consultancy signed', ownerId: 'a', value: 1000, winCredit: 1000 },
    { id: '3', stage: 'WON', ownerId: 'b', value: 700 },
    { id: '4', stage: 'Proposal ready', ownerId: 'b', value: 900 },
  ]
  const once = creditLateWins(members, deals, opts)
  assert.deepEqual(once.members.map((m) => [m.sales, m.deals]), [[4600, 2], [0, 0]])
  assert.equal(once.deals[0].winCredit, 4500)
  assert.equal(once.deals[2].winCredit, undefined, 'the main pipeline was always credited')
  const twice = creditLateWins(once.members, once.deals, opts)
  assert.deepEqual(twice.members.map((m) => [m.sales, m.deals]), [[4600, 2], [0, 0]])
})
