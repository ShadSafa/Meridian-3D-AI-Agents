import assert from 'node:assert/strict'
import test from 'node:test'
import { formatFor, specFromText, titleFor } from '../src/lib/deliverable.js'

test('title is the job without the order words', () => {
  assert.equal(titleFor('Create a unified email signature template for all the staff'), 'Unified email signature template for all the staff')
  assert.equal(titleFor('Write the onboarding checklist. Include IT and HR steps.'), 'Onboarding checklist')
  assert.equal(titleFor('creating a unified email signature'), 'Unified email signature')
  assert.equal(titleFor('   '), 'Delegated job')
})

test('file type follows the words, Word by default', () => {
  assert.equal(formatFor('create an email signature'), 'docx')
  assert.equal(formatFor('build a tracker spreadsheet'), 'xlsx')
  assert.equal(formatFor('make a slide deck for the launch'), 'pptx')
  assert.equal(formatFor('a one page PDF flyer'), 'pdf')
})

test('the rep text becomes headed sections with lines kept', () => {
  const text = '**Standards email signature**\n\n[Full name]\n[Job title]\nStandards\n\n---\n\n**Usage notes**\n\n- Replace every placeholder.\n- No images.'
  const spec = specFromText(text, { title: 'Email signature', client: 'Standards', by: 'Leen' })
  assert.equal(spec.sections.length, 2)
  assert.deepEqual(spec.sections[0].paragraphs, ['[Full name]', '[Job title]', 'Standards'])
  assert.deepEqual(spec.sections[1].bullets, ['Replace every placeholder.', 'No images.'])
  assert.equal(spec.subtitle, 'Prepared by Leen')
  assert.equal(specFromText('Just a line').sections[0].heading, 'Draft')
})
