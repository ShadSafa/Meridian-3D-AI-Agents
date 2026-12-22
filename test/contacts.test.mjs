import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanContact, findByCompany, saveContact, seedContacts } from '../src/contacts.js'

test('the book starts from the demo accounts and the companies on cards, without duplicates', () => {
  const list = seedContacts({
    companies: [{ name: 'Acme', contact: 'Ann Lee', phone: '1' }],
    deals: [
      { company: 'acme', updatedAt: 5 },
      { company: 'Hardees', contact: 'Sam Roe', email: 's@h.com', country: 'KSA', updatedAt: 9 },
      { company: 'Hardees', contact: 'Old', updatedAt: 1 },
    ],
    emailOf: (n) => `x@${n.toLowerCase()}.co`,
  })
  assert.deepEqual(list.map((c) => c.name), ['Acme', 'Hardees'])
  assert.equal(list[0].email, 'x@acme.co')
  assert.equal(list[1].contact, 'Sam Roe') // the newest card wins
  assert.equal(list[1].country, 'KSA')
})

test('contacts can be added, found by company and replaced', () => {
  let list = []
  const a = cleanContact({ contact: '  Dana ', name: ' Medline ', email: 'd@m.com' })
  assert.equal(a.contact, 'Dana')
  list = saveContact(list, a)
  list = saveContact(list, { ...a, phone: '555' })
  assert.equal(list.length, 1)
  assert.equal(list[0].phone, '555')
  assert.equal(findByCompany(list, 'medline').id, a.id)
  assert.equal(findByCompany(list, 'Nobody'), undefined)
})
