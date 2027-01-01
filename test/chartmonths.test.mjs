import assert from 'node:assert/strict'
import test from 'node:test'
import { collectedByMonth, proposedByMonth, toSeries } from '../src/lib/chartMonths.js'

const now = new Date(2026, 11, 29)
const at = (y, m, d) => new Date(y, m, d, 12).getTime()

test('collected fees land in the month the card reached its paid step', () => {
  const deals = [
    { id: 'F1', value: 500, stage: 'Collected', history: [{ kind: 'stage', to: 'Collected', at: at(2026, 10, 3) }] },
    { id: 'F2', value: 300, stage: 'Collected', history: [{ kind: 'stage', to: 'Collected', at: at(2026, 11, 20) }] },
    { id: 'F3', value: 900, stage: 'Sent', history: [] },
  ]
  const out = collectedByMonth(deals, (d) => d.stage === 'Collected', now)
  assert.deepEqual(toSeries(out).slice(-2), [500, 300])
})

test('a card opened from a counted card is the same fee, not a second one', () => {
  const deals = [
    { id: 'P1', value: 24000, createdAt: at(2026, 11, 5) },
    { id: 'P2', value: 24000, createdAt: at(2026, 11, 6), linkedFrom: 'P1' },
    { id: 'P3', value: 9000, createdAt: at(2026, 9, 6) },
    { id: 'X', value: 5, createdAt: at(2026, 11, 6) },
  ]
  const out = proposedByMonth(deals, (d) => d.id !== 'X', now)
  const s = toSeries(out)
  assert.equal(s[11], 24000)
  assert.equal(s[9], 9000)
})

test('older than a year is left out', () => {
  assert.equal(toSeries(proposedByMonth([{ id: 'O', value: 1, createdAt: at(2025, 5, 1) }], () => true, now)).reduce((a, b) => a + b, 0), 0)
})

test('attendee payments land in the month they were paid, credited ones only', async () => {
  const { paymentsByMonth } = await import('../src/lib/chartMonths.js')
  const deals = [{ id: 'E1', attendees: [{ payments: [{ at: at(2026, 11, 2), amount: 400 }, { at: at(2026, 10, 2), amount: 100, credited: false }, { at: at(2026, 10, 9), amount: 250 }] }] }]
  const s = toSeries(paymentsByMonth(deals, now))
  assert.deepEqual([s[10], s[11]], [250, 400])
})

test('a chart moved back a month leaves out what happened after that month', () => {
  const now = new Date(2026, 5, 15) // the window ends May 2026
  const shifted = new Date(2026, 4, 1)
  const deals = [{ id: 'a', value: 100, createdAt: new Date(2026, 4, 10).getTime() }, { id: 'b', value: 50, createdAt: new Date(2026, 5, 2).getTime() }]
  assert.deepEqual(proposedByMonth(deals, () => true, shifted), { 0: 100 })
  assert.deepEqual(proposedByMonth(deals, () => true, now), { 0: 50, 1: 100 })
})
