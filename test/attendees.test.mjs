import { test } from 'node:test'
import assert from 'node:assert/strict'
import { attendeeStats, attendeeSummary, attendeesCsv, parseAttendees, payState } from '../src/lib/attendees.js'

test('parses pasted lines', () => {
  const list = parseAttendees('Rita Haddad, rita@x.co, +961 3 555 010\nziad.khoury@x.co\nBad Line\nRita Again, RITA@x.co', [])
  assert.deepEqual(list.map((a) => a.name), ['Rita Haddad', 'Ziad Khoury', 'Bad Line'])
  assert.equal(list[0].phone, '+961 3 555 010')
})

test('skips existing emails', () => {
  assert.equal(parseAttendees('a@x.co', [{ email: 'A@x.co' }]).length, 0)
})

test('payment states and totals', () => {
  const deal = {
    seats: 2,
    attendees: [
      { rsvp: 'yes', fee: 100, payments: [{ amount: 100 }] },
      { rsvp: 'yes', fee: 100, payments: [{ amount: 40 }] },
      { rsvp: 'no', fee: 100, payments: [] },
      { rsvp: 'invited', fee: 100, waived: true, payments: [] },
      { rsvp: 'maybe', fee: 100, payments: [] },
    ],
  }
  assert.deepEqual(deal.attendees.map(payState), ['paid', 'partial', 'none', 'none', 'unpaid'])
  const s = attendeeStats(deal)
  assert.equal(s.expected, 300)
  assert.equal(s.collected, 140)
  assert.equal(s.outstanding, 160)
  assert.equal(s.full, true)
  assert.match(attendeeSummary(deal, (n) => `$${n}`), /5 invited: 2 confirmed of 2 seats/)
  assert.equal(attendeesCsv(deal).split('\n').length, 6)
})
