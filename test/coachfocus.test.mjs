import assert from 'node:assert/strict'
import test from 'node:test'
import { coachFocus } from '../src/coachFocus.js'

const DAY = 24 * 60 * 60 * 1000
const now = Date.UTC(2026, 11, 20)
const member = { id: 'm1' }
const steps = {
  Discovery: { open: true, label: 'Diagnostic discovery', pos: 0.3, missing: ['Economic buyer', 'Champion'], nextLabel: 'Co-design' },
  Quiet: { open: true, label: 'Proposal', pos: 0.5, missing: [], nextLabel: 'Negotiation' },
  Closing: { open: true, label: 'Closing', pos: 0.85, missing: [], nextLabel: 'Signed' },
  Waiting: { open: true, label: 'With sales', pos: 0.6, waits: true, missing: [] },
  Won: { open: false },
}
const info = (d) => steps[d.stage]
const card = (id, stage, extra = {}) => ({ id, stage, ownerId: 'm1', company: `Co ${id}`, value: 5000, contact: 'x', updatedAt: now - DAY, createdAt: now - 30 * DAY, ...extra })

test('the coach picks the most useful action on the rep\'s own cards', () => {
  const deals = [card('a', 'Discovery'), card('b', 'Quiet', { updatedAt: now - 9 * DAY }), card('c', 'Closing'), card('d', 'Waiting', { updatedAt: now - 20 * DAY }), card('e', 'Won'), card('f', 'Closing', { ownerId: 'someone else' })]
  const out = coachFocus({ member, deals, now, info, money: (n) => `$${n}` })
  assert.equal(out[0].kind, 'missing')
  assert.match(out[0].text, /Co a.*Economic buyer and Champion are still empty/)
  assert.equal(out[1].kind, 'closing')
  assert.match(out[1].text, /Co c \(\$5000\).*move it to "Signed"/)
  assert.equal(out[2].kind, 'stalled')
  assert.match(out[2].text, /Co b has sat at "Proposal" for 9 days/)
  assert.ok(!out.some((x) => x.dealId === 'd' || x.dealId === 'e' || x.dealId === 'f'), 'waiting, closed and other people\'s cards are left out')
})

test('a card sent back with remarks, or without a contact, is called out; nothing to say gives an empty list', () => {
  const sent = card('g', 'Quiet', { files: [{ title: 'Proposal: Acme', status: 'changes' }] })
  assert.equal(coachFocus({ member, deals: [sent], now, info })[0].kind, 'sent-back')
  const none = card('h', 'Discovery', { contact: '', email: '' })
  assert.ok(coachFocus({ member, deals: [{ ...none }], now, info: () => ({ ...steps.Discovery, missing: [] }) }).some((x) => x.kind === 'contact'))
  assert.deepEqual(coachFocus({ member, deals: [], now, info }), [])
})

test('each pipeline words its own advice', () => {
  const now = Date.now()
  const old = now - 9 * 86400000
  const member = { id: 'm1' }
  const card = { id: 'X1', ownerId: 'm1', title: 'Invoice 7', company: '', createdAt: old, updatedAt: old, history: [], stage: 's' }
  const words = { stalled: '{who} has sat at "{label}" for {days} days. Chase the payment.' }
  const mine = coachFocus({ member, deals: [card], now, info: () => ({ open: true, label: 'Sent', pos: 0.7, words }) })
  assert.deepEqual(mine.map((o) => o.kind), ['stalled'])
  assert.equal(mine[0].text, 'Invoice 7 has sat at "Sent" for 9 days. Chase the payment.')
})
