import test from 'node:test'
import assert from 'node:assert/strict'
import { parseNewProposal } from '../src/lib/newProposal.js'

test('reads a full new-proposal order', () => {
  const r = parseNewProposal('Create a new proposal for Gulf Logistics, "HR for Non-HR Managers", assign it to Nourhane, value 9500, training date 2027-01-14, expected close 2027-01-07.')
  assert.deepEqual(r, { name: 'Nourhane', company: 'Gulf Logistics', title: 'HR for Non-HR Managers', value: '9500', event_date: '2027-01-14', expected_close: '2027-01-07' })
})
test('works without a title, value or dates, and with curly quotes', () => {
  assert.equal(parseNewProposal('Create a new proposal for Cedar Bank assign it to Karim').company, 'Cedar Bank')
  const r = parseNewProposal('Create a new proposal for Beirut Retail Group, “Performance Management” workshop, assign it to Leen, value 15000, expected close 2027-01-04.')
  assert.equal(r.title, 'Performance Management')
  assert.equal(r.event_date, '')
  assert.equal(r.expected_close, '2027-01-04')
})
test('ignores other messages', () => {
  assert.equal(parseNewProposal('Show me the pipeline'), null)
  assert.equal(parseNewProposal('Create a proposal for Acme'), null)
})
