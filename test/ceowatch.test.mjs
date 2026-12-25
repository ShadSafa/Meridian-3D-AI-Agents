import test from 'node:test'
import assert from 'node:assert/strict'
import { DAY, briefing, slaDays, stalledCards } from '../src/ceoWatch.js'

const now = 100 * DAY
const sla = { A: '3 to 7 business days', B: 'Ongoing', C: '24 to 48 hours' }
const deal = (id, stage, idleDays, extra = {}) => ({ id, stage, company: id, value: 1000, createdAt: 0, updatedAt: now - idleDays * DAY, ...extra })

test('reads step times', () => {
  assert.equal(slaDays('3 to 7 business days'), 7)
  assert.equal(slaDays('24 to 48 hours'), 2)
  assert.equal(slaDays('2 weeks'), 14)
  assert.equal(slaDays('Ongoing'), 0)
})
test('finds stalled cards, worst first, and leaves nudged ones alone', () => {
  const deals = [deal('x', 'A', 9), deal('y', 'A', 3), deal('z', 'C', 6), deal('n', 'A', 20, { ceoNudge: { at: now - DAY } }), deal('p', 'A', 30, { project: { status: 'running' } }), deal('o', 'B', 9)]
  const r = stalledCards({ deals, isOpen: () => true, slaOf: (s) => sla[s], now })
  assert.deepEqual(r.map((x) => x.deal.id), ['z', 'x', 'o'])
})
test('a card is never stalled before its step time', () => {
  assert.equal(stalledCards({ deals: [deal('y', 'A', 7)], isOpen: () => true, slaOf: (s) => sla[s], now }).length, 0)
})
test('briefing counts what needs the boss', () => {
  const deals = [deal('w', 'W', 1, { history: [{ kind: 'stage', to: 'W', at: now - 3600000 }] }), deal('c', 'LAST', 1, { createdAt: now - 3600000 })]
  const stalled = stalledCards({ deals: [deal('s', 'A', 12)], isOpen: () => true, slaOf: (s) => sla[s], now })
  const b = briefing({ deals, approvals: [{ id: 1 }], now, stalled, lastSteps: ['LAST'], wonStages: ['W'] })
  assert.match(b.headline, /2 things/)
  assert.ok(b.items.some((i) => /Won in the last day: w/.test(i.text)))
  assert.ok(b.items.some((i) => /at the last step/.test(i.text)))
  assert.ok(b.items.some((i) => i.dealId === 's'))
  assert.match(briefing({ deals: [], approvals: [], now, stalled: [], lastSteps: [], wonStages: [] }).headline, /Nothing/)
})

import { clientKey, duplicateSales, sameSale } from '../src/ceoWatch.js'

test('the same client name is matched loosely, and the same order twice is a duplicate', () => {
  assert.equal(clientKey('Al Futaim Group'), clientKey('al futaim, group '))
  const st = ['Open', 'Signed']
  const deals = [
    { id: 'A', company: 'Al Futaim Group', value: 120000, stage: 'Signed' },
    { id: 'B', company: 'Al Futaim group', value: 120000, stage: 'Open' },
    { id: 'C', company: 'Al Futaim Group', value: 120000, stage: 'Open', linkedFrom: 'A' },
    { id: 'D', company: 'Al Jaidah', value: 40000, stage: 'Open' },
    { id: 'E', company: 'Al Futaim Group', value: 5000, stage: 'Open' },
  ]
  assert.deepEqual(duplicateSales(deals, st).map((g) => g.map((d) => d.id)), [['A', 'B']])
  assert.equal(sameSale(deals, { client: 'AL FUTAIM GROUP', budget: 120000, stages: st })?.id, 'A')
  assert.equal(sameSale(deals, { client: 'Al Jaidah', budget: 90000, stages: st }), undefined)
})
