import assert from 'node:assert/strict'
import test from 'node:test'
import JSZip from 'jszip'
import { fillTemplate, sectionText, templateTokens, varsOf } from '../src/docs/fromTemplate.js'

const spec = {
  client: 'Acme & Co',
  kind: 'Proposal',
  title: 'Proposal: Acme',
  subtitle: 'Presentation skills',
  meta: [['Reference', 'STA-1'], ['Prepared by', 'Hana, Proposals Manager'], ['Date', '1 May 2026']],
  sections: [
    { heading: 'Objectives', paragraphs: ['Be clear.'] },
    { heading: 'Fees', paragraphs: ['As agreed.'], table: { head: ['Item', 'Fee'], rows: [['Course', '$5,000']] } },
    { heading: 'Why us', bullets: ['Local', 'Proven'] },
  ],
}
const slide = (runs) => `<?xml version="1.0"?><p:sld xmlns:a="a" xmlns:p="p"><p:cSld><p:spTree><p:sp><p:txBody><a:p>${runs}</a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`
const run = (t) => `<a:r><a:rPr b="1"/><a:t>${t}</a:t></a:r>`

async function pptx() {
  const z = new JSZip()
  z.file('[Content_Types].xml', '<Types xmlns="t"><Override PartName="/ppt/slides/slide1.xml" ContentType="x"/></Types>')
  z.file('ppt/presentation.xml', '<p:presentation xmlns:p="p" xmlns:r="r"><p:sldIdLst><p:sldId id="256" r:id="rId1"/><p:sldId id="257" r:id="rId2"/></p:sldIdLst></p:presentation>')
  z.file('ppt/_rels/presentation.xml.rels', '<Relationships xmlns="r"><Relationship Id="rId1" Type="s" Target="slides/slide1.xml"/><Relationship Id="rId2" Type="s" Target="slides/slide2.xml"/></Relationships>')
  z.file('ppt/slides/slide1.xml', slide(run('For {{comp') + run('any}} on {{date}}')))
  z.file('ppt/slides/slide2.xml', slide(run('{{section_title}}: {{section_text}}')))
  z.file('ppt/slides/_rels/slide2.xml.rels', '<Relationships xmlns="r"><Relationship Id="rId1" Type="notesSlide" Target="../notesSlides/n.xml"/></Relationships>')
  return z.generateAsync({ type: 'uint8array' })
}

test('sectionText flattens paragraphs, bullets and tables', () => {
  assert.equal(sectionText(spec.sections[1]), 'As agreed.\nItem | Fee\nCourse | $5,000')
  assert.equal(sectionText(spec.sections[2]), '• Local\n• Proven')
})

test('varsOf exposes facts, meta lines and sections', () => {
  const v = varsOf(spec)
  assert.equal(v.company, 'Acme & Co')
  assert.equal(v.reference, 'STA-1')
  assert.equal(v.owner, 'Hana, Proposals Manager')
  assert.equal(v['section:why_us'], '• Local\n• Proven')
})

test('a PowerPoint template is filled, split tokens work and section slides repeat', async () => {
  const data = await pptx()
  assert.deepEqual(await templateTokens(data), ['company', 'date', 'section_text', 'section_title'])
  const out = await JSZip.loadAsync(await fillTemplate(data, 'pptx', spec))
  const slides = Object.keys(out.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
  assert.equal(slides.length, 4) // 1 title + 3 sections
  const s1 = await out.file('ppt/slides/slide1.xml').async('string')
  assert.match(s1, /For Acme &amp; Co on 1 May 2026/)
  const all = (await Promise.all(slides.map((n) => out.file(n).async('string')))).join('')
  assert.match(all, /Objectives: Be clear\./)
  assert.match(all, /Why us: • Local/)
  assert.doesNotMatch(all, /\{\{/)
  const pres = await out.file('ppt/presentation.xml').async('string')
  assert.equal((pres.match(/<p:sldId /g) ?? []).length, 4)
  const rels = await out.file('ppt/slides/_rels/slide3.xml.rels').async('string')
  assert.doesNotMatch(rels, /notesSlide/)
})

test('a Word template gets its tokens and {{sections}} filled', async () => {
  const z = new JSZip()
  const w = (t) => `<w:p><w:r><w:t>${t}</w:t></w:r></w:p>`
  z.file('word/document.xml', `<w:document xmlns:w="w"><w:body>${w('Dear {{company}}')}${w('{{sec') .replace('</w:t></w:r></w:p>', '</w:t></w:r><w:r><w:t>tions}}</w:t></w:r></w:p>')}${w('Ref {{reference}}')}</w:body></w:document>`)
  const out = await JSZip.loadAsync(await fillTemplate(await z.generateAsync({ type: 'uint8array' }), 'docx', spec))
  const xml = await out.file('word/document.xml').async('string')
  assert.match(xml, /Dear Acme &amp; Co/)
  assert.match(xml, /Ref STA-1/)
  assert.match(xml, />Objectives</)
  assert.match(xml, /Be clear\./)
  assert.doesNotMatch(xml, /\{\{/)
})
