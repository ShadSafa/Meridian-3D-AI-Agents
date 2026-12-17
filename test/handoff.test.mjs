import test from 'node:test'
import assert from 'node:assert/strict'
import { bestColleague, coverage, documentHelper, formatFromText, gapReport, kindFromText } from '../src/handoff.js'

const sk = (name, tags = [], builtin) => ({ id: name, name, tags, builtin })
const members = [
  { id: 'a', name: 'Ann', skills: [sk('Objection handling', ['objection'])] },
  { id: 'b', name: 'Bo', skills: [sk('Training proposals', ['proposal']), sk('PDF', [], 'pdf')] },
  { id: 'c', name: 'Cy', skills: [sk('Training proposals', ['proposal']), sk('PDF', [], 'pdf'), sk('Excel', [], 'xlsx')], working: { label: 'x' } },
  { id: 'd', name: 'Di', skills: [], active: false },
]

test('the best colleague is chosen by skill, then by who is free, then by load', () => {
  assert.equal(bestColleague({ members, job: 'write a proposal' }).name, 'Bo') // Bo and Cy tie on skill; Bo is free
  assert.equal(bestColleague({ members, job: 'write a proposal', exclude: ['b'] }).name, 'Cy')
  assert.equal(bestColleague({ members, format: 'xlsx' }).name, 'Cy')
  assert.equal(bestColleague({ members, format: 'docx' }), undefined)
  assert.equal(bestColleague({ members, job: 'cold calling', needMatch: true }), undefined)
  assert.notEqual(bestColleague({ members: members.slice(0, 3), job: '', exclude: ['a', 'b', 'c'] })?.name, 'Di')
})

test('a document the owner cannot file goes to someone who can', () => {
  assert.equal(documentHelper(members, members[1], 'pdf').name, 'Bo')
  assert.equal(documentHelper(members, members[0], 'pdf').name, 'Bo')
  assert.equal(documentHelper(members, members[0], 'pptx'), undefined)
})

test('coverage lists holders, thin spots and cards nobody matches', () => {
  const cov = coverage({ members, deals: [{ id: 'D1', company: 'X' }, { id: 'D2', company: 'Y' }], jobText: (d) => (d.id === 'D1' ? 'write a proposal' : 'bake bread') })
  assert.equal(cov.skills.find((s) => s.name === 'Training proposals').holders.length, 2)
  assert.deepEqual(cov.docs.find((d) => d.format === 'pdf').holders.map((h) => h.name), ['Bo', 'Cy'])
  assert.ok(cov.alone.includes('Objection handling') && cov.alone.includes('XLSX'))
  assert.deepEqual(cov.uncovered.map((u) => u.dealId), ['D2'])
  const text = gapReport(cov)
  assert.match(text, /Nobody can file PPTX, DOCX/)
  assert.match(text, /Only one person can file XLSX/)
  assert.match(text, /1 open card has work that no one's skills match \(Y\)/)
})

test('plain words are read as a document kind and format', () => {
  assert.equal(formatFromText('make me a PowerPoint for Acme'), 'pptx')
  assert.equal(formatFromText('an excel sheet'), 'xlsx')
  assert.equal(kindFromText('write the attendee list'), 'attendees')
  assert.equal(kindFromText('prepare a proposal'), 'proposal')
  assert.equal(kindFromText('hello'), undefined)
})
