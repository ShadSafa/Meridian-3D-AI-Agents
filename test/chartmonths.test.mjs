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

test('an invoice raised from a signed deal is not counted a second time', async () => {
  const { openedFrom } = await import('../src/lib/chartMonths.js')
  const deals = [
    { id: 'S1', stage: 'signed' },
    { id: 'P1', stage: 'handoff', linkedFrom: 'S1' },
    { id: 'F1', stage: 'collected', linkedFrom: 'P1' },
    { id: 'F2', stage: 'collected' },
  ]
  const signed = (d) => d.stage === 'signed'
  assert.equal(openedFrom(deals, deals[2], signed), true)
  assert.equal(openedFrom(deals, deals[3], signed), false)
})
