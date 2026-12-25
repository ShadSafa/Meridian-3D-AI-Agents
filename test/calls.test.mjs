import test from 'node:test'
import assert from 'node:assert/strict'
import { availability, callStats, callsSince, isOnCall, makeCall, minutesLeft } from '../src/calls.js'

test('makeCall clamps minutes and falls back on a bad outcome', () => {
  const c = makeCall({ id: 'c1', at: 1, by: 'a', minutes: 900, outcome: 'zzz', note: '  hi ' })
  assert.equal(c.minutes, 120)
  assert.equal(c.outcome, 'connected')
  assert.equal(c.note, 'hi')
  assert.equal(makeCall({ id: 'c2', at: 1, by: 'a', minutes: 0, outcome: 'meeting' }).minutes, 1)
})

test('a rep is busy until callUntil', () => {
  const m = { id: 'a', callUntil: 10 * 60000 }
  assert.equal(isOnCall(m, 5 * 60000), true)
  assert.equal(minutesLeft(m, 5 * 60000), 5)
  assert.equal(isOnCall(m, 11 * 60000), false)
  assert.equal(isOnCall({ id: 'b' }, 0), false)
})

test('availability splits active members', () => {
  const ms = [{ id: 'a', callUntil: 100 }, { id: 'b' }, { id: 'c', active: false, callUntil: 100 }]
  const r = availability(ms, 50)
  assert.deepEqual(r.on.map((m) => m.id), ['a'])
  assert.deepEqual(r.free.map((m) => m.id), ['b'])
})

test('callStats counts answered calls and meetings per rep', () => {
  const deals = [
    { id: 'd1', company: 'X', calls: [makeCall({ id: '1', at: 5, by: 'a', minutes: 10, outcome: 'meeting' }), makeCall({ id: '2', at: 6, by: 'a', minutes: 2, outcome: 'no-answer' })] },
    { id: 'd2', company: 'Y', calls: [makeCall({ id: '3', at: 1, by: 'b', minutes: 4, outcome: 'voicemail' })] },
  ]
  const rows = callStats(deals, [{ id: 'a' }, { id: 'b' }, { id: 'c' }], 2)
  assert.equal(rows.length, 1)
  assert.deepEqual([rows[0].made, rows[0].answered, rows[0].meetings, rows[0].minutes, rows[0].rate], [2, 1, 1, 12, 50])
  assert.equal(callsSince(deals, 0).length, 3)
})
