import test from 'node:test'
import assert from 'node:assert/strict'
import { addMissingContacts } from '../src/contacts.js'

const book = [{ id: 'a', name: 'Acme', contact: '', email: 'x@acme.co', phone: '', country: '' }]

test('adds a company that is missing, with the card details', () => {
  const out = addMissingContacts(book, [{ company: 'Al Futaim Group', contact: 'Faisal el Fahed', country: 'KSA' }])
  assert.equal(out.length, 2)
  assert.deepEqual([out[1].name, out[1].contact, out[1].country], ['Al Futaim Group', 'Faisal el Fahed', 'KSA'])
  assert.ok(out[1].id)
})
test('fills only the blanks of an entry that exists, matching the name in any case', () => {
  const out = addMissingContacts(book, [{ company: 'ACME', contact: 'Sam', email: 'other@acme.co', country: 'UAE' }])
  assert.equal(out.length, 1)
  assert.deepEqual([out[0].contact, out[0].email, out[0].country], ['Sam', 'x@acme.co', 'UAE'])
})
test('returns the same list when nothing changes', () => {
  assert.equal(addMissingContacts(book, [{ company: 'Acme', email: 'y@acme.co' }, { company: '' }]), book)
})
