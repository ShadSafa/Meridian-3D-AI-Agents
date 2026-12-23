import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseOrder, looksLikeOrder, pickTopics, splitFees } from '../src/orders.js'

const pack = JSON.parse(readFileSync(new URL('../src/packs/standards.json', import.meta.url)))
const geo = { countries: pack.countries, aliases: pack.countryAliases }
const courses = JSON.parse(readFileSync(new URL('../examples/standards/courses.json', import.meta.url)))
const list = Array.isArray(courses) ? courses : courses.courses
const ORDER = 'Prepare a Consultation proposal to a new client in KSA.  It is called "al Futaim Group"  the contact person is "Faisal el Fahed".  The group needs a set of 3 corporate trainings related to employees soft skills and sales skills.  Suggest 3 trainings for them covering their needs and prepare the corresponding proposals pricing them for agreed budget of 120,000 USD for all of them.'

test('reads the order', () => {
  const o = parseOrder(ORDER, geo)
  assert.equal(o.client, 'Al Futaim Group')
  assert.equal(o.contact, 'Faisal el Fahed')
  assert.equal(o.country, 'KSA')
  assert.equal(o.count, 3)
  assert.equal(o.budget, 120000)
  assert.equal(o.kind, 'training')
  assert.match(o.theme, /soft skills and sales skills/)
  assert.ok(looksLikeOrder(ORDER, geo))
})
test('a plain question is not an order', () => {
  assert.equal(looksLikeOrder('How is Nour doing with proposals?', geo), false)
})
test('picks courses for both parts of the theme', () => {
  const t = pickTopics(list, 'employees soft skills and sales skills', 3)
  assert.equal(t.length, 3)
  assert.equal(new Set(t).size, 3)
  assert.ok(t.some((x) => /sales|selling/i.test(x)))
  assert.ok(t.some((x) => !/sales|selling/i.test(x)))
})
test('fees add up', () => {
  const f = splitFees(120000, 3)
  assert.equal(f.reduce((a, b) => a + b, 0), 120000)
  assert.deepEqual(splitFees(100000, 3), [33300, 33300, 33400])
})
