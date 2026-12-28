import assert from 'node:assert/strict'
import test from 'node:test'
import { collectEvents, keyOf, parseDate, weeksFrom } from '../src/lib/calendarEvents.js'

const ref = new Date(2026, 11, 28, 10) // Monday 28 December 2026

test('dates written in cards are read', () => {
  assert.equal(keyOf(parseDate('2027-01-12', ref)), '2027-01-12')
  assert.equal(keyOf(parseDate('12 January 2027', ref)), '2027-01-12')
  assert.equal(keyOf(parseDate('Tue 5 January 2027 (proposed)', ref)), '2027-01-05')
  assert.equal(keyOf(parseDate('Jan 20, 2027', ref)), '2027-01-20')
  assert.equal(keyOf(parseDate('May 20', ref)), '2027-05-20') // May 2026 is long past, so the next May
  assert.equal(keyOf(parseDate('3 Jan', ref)), '2027-01-03') // long before, so next year
  assert.equal(parseDate('Week 2 (date to be confirmed)', ref), null)
  assert.equal(parseDate('To be confirmed', ref), null)
  assert.equal(parseDate('31 February 2027', ref), null)
})

test('four weeks start on the Monday of last week', () => {
  const days = weeksFrom(ref)
  assert.equal(days.length, 28)
  assert.equal(keyOf(days[0]), '2026-12-21')
  assert.equal(keyOf(days[7]), '2026-12-28')
  assert.equal(keyOf(days[27]), '2027-01-17')
  assert.equal(days[0].getDay(), 1)
})

test('events come from event dates, closes, milestones and the content calendar', () => {
  const days = weeksFrom(ref)
  const deals = [
    { id: 'E1', title: 'Leadership workshop', company: 'Acme', eventDate: '2027-01-05', stage: 'Seats selling' },
    { id: 'P1', title: 'Proposal', company: 'Cedar', expectedClose: '2027-01-14', stage: 'Proposal sent', milestones: [{ label: 'Kick-off', date: '10 January 2027' }, { label: 'Far', date: '2027-06-01' }] },
    { id: 'P2', title: 'Done', company: 'Old', expectedClose: '2027-01-14', stage: 'Signed' },
    { id: 'C1', title: 'Campaign', company: 'Standards HQ', files: [{ kind: 'content-calendar', spec: { sections: [{ table: { head: ['Date', 'Platform', 'Topic'], rows: [['Tue 5 January 2027 (proposed)', 'LinkedIn', 'Selling'], ['Week 2', 'Instagram', 'x']] } }] } }] },
  ]
  const ev = collectEvents(deals, days)
  const by = (k) => ev.filter((e) => e.kind === k)
  assert.equal(by('event')[0].key, '2027-01-05')
  assert.equal(by('close').length, 1)
  assert.equal(by('milestone').length, 1) // the far one is out of the four weeks
  assert.equal(by('post').length, 1)
  assert.equal(by('post')[0].label, 'LinkedIn: Selling')
})

test('reads a saved date-and-time as its day', async () => {
  const { parseDate, keyOf } = await import('../src/lib/calendarEvents.js')
  assert.equal(keyOf(parseDate('2027-01-14T12:00:00.000Z', new Date(2026, 11, 29))), '2027-01-14')
})
