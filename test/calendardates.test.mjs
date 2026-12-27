import assert from 'node:assert/strict'
import test from 'node:test'
import { periodOf, periodText, proposeDates } from '../src/docs/calendarDates.js'

test('the period is read from the text', () => {
  const p = periodOf('Social media campaign, Q1–Q2 2027 (LinkedIn)')
  assert.equal(p.start.toISOString().slice(0, 10), '2027-01-01')
  assert.equal(p.end.toISOString().slice(0, 10), '2027-06-30')
  assert.equal(periodText(p), 'January to June 2027')
  assert.equal(periodText(periodOf('launch in March 2027')), 'March 2027')
  assert.equal(periodOf('no dates here'), null)
})

test('dates are proposed per platform, one week apart, on that platform\'s weekday, and marked proposed', () => {
  const rows = [['To be confirmed', 'LinkedIn', 'A'], ['', 'LinkedIn', 'B'], ['Week 1 (date to be confirmed)', 'Instagram', 'C'], ['19 January 2027', 'Facebook', 'D'], ['', 'Facebook', 'E']]
  const out = proposeDates(rows, { text: 'Q1 2027', today: new Date('2026-12-28T10:00:00Z') })
  assert.equal(out[0][0], 'Tue 5 January 2027 (proposed)') // the first Monday of the period is 4 January
  assert.equal(out[1][0], 'Tue 12 January 2027 (proposed)')
  assert.equal(out[2][0], 'Wed 6 January 2027 (proposed)')
  assert.equal(out[3][0], '19 January 2027') // a real date stays
  assert.equal(out[4][0], 'Thu 7 January 2027 (proposed)')
  assert.equal(out[0][2], 'A')
})

test('with no period the first week starts after today; dates past the end of the campaign are left alone', () => {
  const out = proposeDates([['', 'LinkedIn']], { text: '', today: new Date('2026-12-28T10:00:00Z') })
  assert.equal(out[0][0], 'Tue 29 December 2026 (proposed)')
  const past = proposeDates([['', 'LinkedIn'], ['', 'LinkedIn'], ['', 'LinkedIn']], { text: 'January 2027', today: new Date('2026-12-28T10:00:00Z') })
  assert.equal(past[2][0], 'Tue 19 January 2027 (proposed)')
  const far = proposeDates(Array.from({ length: 6 }, () => ['', 'LinkedIn']), { text: 'January 2027', today: new Date('2026-12-28T10:00:00Z') })
  assert.equal(far[5][0], '')
})
