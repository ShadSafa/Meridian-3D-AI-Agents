import test from 'node:test'
import assert from 'node:assert/strict'
import { DAY } from '../src/ceoWatch.js'
import { amountOf, commissionRows, partnerTotals, rateOf } from '../src/commissions.js'

const now = 100 * DAY
const d = (id, stage, extra = {}) => ({ id, stage, value: 10000, partner: 'Acme Partners', commissionRate: '10', ...extra })
const rows = (deals, collected = {}) => commissionRows({ deals, isOpen: (s) => s === 'OPEN', isSalesWon: (s) => s === 'WON', collectedAt: (x) => collected[x.id] ?? 0, now })

test('rate and amount', () => {
  assert.equal(rateOf({ commissionRate: '12.5%' }), 12.5)
  assert.equal(rateOf({ commissionRate: '' }), 0)
  assert.equal(rateOf({ commissionRate: '150' }), 0)
  assert.equal(amountOf(d('a', 'OPEN', { commissionRate: '12.5' })), 1250)
})
test('statuses follow the sale and the payment', () => {
  const r = rows([d('o', 'OPEN'), d('m', 'OPEN', { commissionRate: '' }), d('h', 'WON'), d('due', 'WON'), d('late', 'WON'), d('p', 'WON', { commissionPaidAt: 1 }), d('x', 'LOST'), { id: 'n', stage: 'WON', value: 1 }], { due: now - 2 * DAY, late: now - 20 * DAY })
  const s = Object.fromEntries(r.map((x) => [x.deal.id, x.status]))
  assert.deepEqual(s, { o: 'open', m: 'missing', h: 'hold', due: 'due', late: 'due', p: 'paid' })
  assert.deepEqual(r.filter((x) => x.late).map((x) => x.deal.id), ['late'])
})
test('totals per partner', () => {
  const t = partnerTotals(rows([d('a', 'WON'), d('b', 'WON'), d('c', 'OPEN'), d('m', 'OPEN', { commissionRate: '' })], { a: now - DAY }))
  assert.deepEqual(t, [{ partner: 'Acme Partners', cards: 4, open: 1000, hold: 1000, due: 1000, paid: 0, missing: 1 }])
})
