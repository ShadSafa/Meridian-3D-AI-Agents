import assert from 'node:assert/strict'
import test from 'node:test'
import { isSignatureJob, linesOf, officesOf, signatureSpec, taglineFor, wantsEveryone } from '../src/lib/signature.js'

const theme = { company: 'STANDARDS HRC', brand: 'Standards', web: 'www.standards-hrc.com', headingFont: 'Montserrat', bodyFont: 'Garet', footer: 'STANDARDS · Work today. A better tomorrow. · standards-hrc.com', address: ['Beirut HQ (Verdun, 7th floor)', 'Doha | Dubai | NYC', '+961 1 790 435 | +961 81 774 208', 'info@standards-hrc.com', 'standards-hrc.com'] }

test('recognises signature jobs and who they are for', () => {
  assert.ok(isSignatureJob('Create a unified email signature template for all the staff'))
  assert.ok(!isSignatureJob('Write a welcome email'))
  assert.ok(wantsEveryone('template for all the staff'))
  assert.ok(!wantsEveryone('a signature for Hana'))
})

test('tagline from the order, else from the footer; offices without phones or web', () => {
  assert.equal(taglineFor('and the tagline "Work today. A better tomorrow."', ''), 'Work today. A better tomorrow.')
  assert.equal(taglineFor('no tagline here', theme.footer), 'Work today. A better tomorrow.')
  assert.deepEqual(officesOf(theme.address), ['Beirut HQ (Verdun, 7th floor)', 'Doha | Dubai | NYC'])
})

test('the document has the template, one per active person, and the how-to', () => {
  const members = [{ name: 'Hana Saad', role: 'Trainer', active: true }, { name: 'Old', role: 'X', active: false }]
  const spec = signatureSpec({ task: 'email signature for all staff', title: 'Signature', by: 'Yara', theme, members })
  assert.deepEqual(spec.sections.map((s) => s.heading), ['Signature template', 'One for each person', 'How to use it'])
  assert.equal(spec.sections[1].signatures.length, 1)
  assert.equal(spec.sections[1].signatures[0].name, 'Hana Saad')
  assert.ok(linesOf(spec.sections[0].signatures[0]).includes('W: www.standards-hrc.com'))
  assert.equal(signatureSpec({ task: 'an email signature', title: 'S', theme, members }).sections.length, 2)
})

test('an older text version counts as a signature document, and a remark can change the tagline', async () => {
  const { isSignatureSpec, taglineInRemarks } = await import('../src/lib/signature.js')
  assert.ok(isSignatureSpec({ title: 'Unified email signature template for all the staff', sections: [{ heading: 'x', paragraphs: ['[Full name]'] }] }))
  assert.ok(!isSignatureSpec({ title: 'Proposal', sections: [] }))
  assert.equal(taglineInRemarks(['Use the logo', 'The tagline should be "Learn. Lead."']), 'Learn. Lead.')
  assert.equal(taglineInRemarks(['Use "Garet" for the body']), undefined)
})
