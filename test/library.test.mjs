import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// Pure matching logic, tested on its own.
const { matchCourse } = await import('../src/lib/courses.js')
const courses = JSON.parse(readFileSync(new URL('../examples/standards/courses.json', import.meta.url), 'utf8'))

test('the course catalogue has outlines for every course', () => {
  assert.ok(courses.length > 100)
  for (const c of courses) {
    assert.ok(c.title && c.category, c.id)
    assert.ok(c.objectives.length > 0 && c.outlines.length > 0, `${c.title} needs objectives and outlines`)
  }
})

test('a card title finds its catalogue course', () => {
  assert.equal(matchCourse(courses, 'Business Writing Skills, in-house cohort')?.title, 'Business Writing Skills')
  assert.equal(matchCourse(courses, 'Certified Business Trainer, Level 1')?.title, 'Certified Business Trainer')
  assert.equal(matchCourse(courses, 'Presentation Design and Delivery, public session')?.title, 'Presentation Design and Delivery')
})

test('a similar but different course is not matched', () => {
  assert.notEqual(matchCourse(courses, 'Competency-based Recruitment, 2 days')?.title, 'Competency-based Management')
  assert.equal(matchCourse(courses, 'Underwater basket weaving'), null)
})
