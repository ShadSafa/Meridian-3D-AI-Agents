import test from 'node:test'
import assert from 'node:assert/strict'
import { fitOfSkill, parseDelegation, pickBySkill } from '../src/lib/delegateTask.js'

const reps = new Set(['Yara', 'Omar'])
const isRep = (n) => reps.has(n)

test('reads the task in a delegation', () => {
  assert.equal(parseDelegation('Delegate the job of creating the email signature').task, 'creating the email signature')
  assert.equal(parseDelegation('Please delegate creating the email signature to someone who has the skill').task, 'creating the email signature')
  assert.equal(parseDelegation('Get someone to design the LinkedIn banner').task, 'design the LinkedIn banner')
  assert.deepEqual(parseDelegation('Ask Yara to write the welcome note', isRep), { task: 'write the welcome note', rep: 'Yara' })
  assert.equal(parseDelegation('Who can create an email signature?').onlyAsk, true)
})
test('ignores other messages', () => {
  assert.equal(parseDelegation('Summarise the pipeline'), null)
  assert.equal(parseDelegation('Ask Gold to write the note', isRep), null)
  assert.equal(parseDelegation('Reassign Gold Coast to Omar'), null)
})
test('matches a task to the skill that covers it, including words only in the skill text', () => {
  const sig = { name: 'brand-collateral', description: 'Company branded templates', tags: ['brand'], body: '# Email signature\nUse the navy logo, name, role, phone and the website line.' }
  const fin = { name: 'invoicing', description: 'Invoices and payment reminders', tags: ['finance'], body: 'Invoice layout.' }
  assert.ok(fitOfSkill(sig, 'creating the email signature') >= 3)
  assert.ok(fitOfSkill(fin, 'creating the email signature') < 3)
  const members = [{ id: 'a', name: 'Jad', skills: [fin] }, { id: 'b', name: 'Yara', skills: [sig] }, { id: 'c', name: 'Omar', skills: [] }]
  const { best } = pickBySkill({ members, task: 'creating the email signature' })
  assert.equal(best.member.name, 'Yara')
  assert.equal(pickBySkill({ members, task: 'translate the contract into French' }).best, null)
})
test('prefers the less busy rep when skills fit equally', () => {
  const s = { name: 'email-signature', tags: ['signature'], body: '' }
  const members = [{ id: 'a', name: 'A', skills: [s], working: {} }, { id: 'b', name: 'B', skills: [s] }]
  assert.equal(pickBySkill({ members, task: 'email signature' }).best.member.name, 'B')
})
