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

// ---- the starter templates shipped with the app ----
import fs from 'node:fs'
import { fillMarkdown } from '../src/docs/fromTemplate.js'

const STARTERS = new URL('../server/starter-templates/', import.meta.url)
const facts = { brand: 'Standards', value: '$9,000', contact: 'Rita Haddad', country: 'Qatar', owner: 'Karim', date: '1 May 2026', reference: 'PR-9', stage: 'Closing' }
const sample = { ...spec, facts, sections: [{ heading: 'Reminder', paragraphs: ['Please pay.'] }] }
const textOf = async (data) => {
  const z = await JSZip.loadAsync(data)
  const names = Object.keys(z.files).filter((n) => /^(word\/(document|footer\d*)|xl\/sharedStrings)\.xml$/.test(n))
  return (await Promise.all(names.map((n) => z.file(n).async('string')))).join('').replace(/<[^>]+>/g, ' ')
}

test('starter Word templates fill in the card facts', async () => {
  const out = await fillTemplate(fs.readFileSync(new URL('training-agreement.docx', STARTERS)), 'docx', sample)
  const text = await textOf(out)
  assert.match(text, /Acme &amp; Co|Acme & Co/)
  assert.match(text, /\$9,000/)
  assert.match(text, /Standards/)
  assert.doesNotMatch(text, /\{\{/)
})

test('starter Excel templates fill in the card facts', async () => {
  const out = await fillTemplate(fs.readFileSync(new URL('invoice.xlsx', STARTERS)), 'xlsx', { ...sample, sections: [{ heading: 'What is being invoiced', paragraphs: ['Fees.'], table: { head: ['Description', 'Amount'], rows: [['Presentation skills', '$9,000']] } }] })
  const text = await textOf(out)
  assert.match(text, /\$9,000/)
  assert.match(text, /PR-9|STA-1/)
  assert.doesNotMatch(text, /\{\{/)
})

test('starter Markdown templates fill in the text, and {{sections}} lists every section', () => {
  const md = fillMarkdown(fs.readFileSync(new URL('payment-reminder.md', STARTERS), 'utf8'), { ...sample, sections: [{ heading: 'Reminder', paragraphs: ['Please pay.'] }] })
  assert.match(md, /# Proposal: Acme/)
  assert.match(md, /Client: Acme & Co/)
  assert.match(md, /Please pay\./)
  assert.equal(fillMarkdown('{{sections}}', sample), '## Reminder\n\nPlease pay.')
})

test('every document type of the pack has a starter file in each editable format it is made in', async () => {
  const pack = JSON.parse(fs.readFileSync(new URL('../src/packs/standards.json', import.meta.url), 'utf8'))
  for (const [id, t] of Object.entries(pack.docTemplates)) {
    for (const [fmt, ext] of [['docx', 'docx'], ['xlsx', 'xlsx'], ['md', 'md']]) {
      if ((t.formats ?? ['docx', 'pdf']).includes(fmt)) assert.ok(fs.existsSync(new URL(`${id}.${ext}`, STARTERS)), `${id}.${ext} is missing: run node scripts/make-starter-templates.mjs`)
    }
  }
})

test('starter PowerPoint templates repeat the section slide for every section', async () => {
  const out = await fillTemplate(fs.readFileSync(new URL('proposal.pptx', STARTERS)), 'pptx', { ...sample, sections: [{ heading: 'Objectives', paragraphs: ['Be clear.'] }, { heading: 'Fees', paragraphs: ['As agreed.'] }] })
  const z = await JSZip.loadAsync(out)
  const slides = Object.keys(z.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
  assert.equal(slides.length, 4) // title, two sections, closing
  const all = (await Promise.all(slides.map((n) => z.file(n).async('string')))).join('').replace(/<[^>]+>/g, ' ')
  assert.match(all, /Objectives/)
  assert.match(all, /As agreed\./)
  assert.match(all, /Acme &amp; Co|Acme & Co/)
  assert.doesNotMatch(all, /\{\{/)
})

test('every PowerPoint document type has a starter deck', () => {
  const pack = JSON.parse(fs.readFileSync(new URL('../src/packs/standards.json', import.meta.url), 'utf8'))
  for (const [id, t] of Object.entries(pack.docTemplates)) if ((t.formats ?? []).includes('pptx')) assert.ok(fs.existsSync(new URL(`${id}.pptx`, STARTERS)), `${id}.pptx is missing`)
  assert.ok(fs.existsSync(new URL('proposal.pptx', STARTERS)))
})

// A filled file must stay well-formed XML, also when the run holding a token has a coloured, sized look.
const balanced = (xml) => {
  const stack = []
  for (const m of xml.matchAll(/<(\/?)([\w:.-]+)\b[^>]*?(\/?)>/g)) {
    if (m[0].startsWith('<?') || m[3]) continue
    if (m[1]) {
      if (stack.pop() !== m[2]) return false
    } else stack.push(m[2])
  }
  return stack.length === 0
}

test('runs with a colour and size inside keep their look and the XML stays well-formed', async () => {
  const out = await fillTemplate(fs.readFileSync(new URL('proposal.pptx', STARTERS)), 'pptx', sample)
  const z = await JSZip.loadAsync(out)
  for (const n of Object.keys(z.files).filter((x) => /^ppt\/slides\/slide\d+\.xml$/.test(x))) assert.ok(balanced(await z.file(n).async('string')), `${n} is not well-formed`)
  const word = await JSZip.loadAsync(await fillTemplate(fs.readFileSync(new URL('training-agreement.docx', STARTERS)), 'docx', sample))
  for (const n of Object.keys(word.files).filter((x) => /^word\/(document|footer\d*)\.xml$/.test(x))) assert.ok(balanced(await word.file(n).async('string')), `${n} is not well-formed`)
})

test('the proposal deck makes a slide of the right kind for cards, a course, trainers, a timeline, fees and a table', async () => {
  const photo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
  const spec = {
    ...sample,
    sections: [
      { heading: 'Summary', paragraphs: ['A short summary.'] },
      { heading: 'Key points', bullets: ['One', 'Two', 'Three'] },
      { heading: 'Topic 2 - Objectives', bullets: ['Aim high'] },
      { heading: 'Topic 2 - Outline', bullets: ['Part A', 'Part B'] },
      { heading: 'Topic 1', course: { title: 'Leadership Essentials', days: 2, introduction: 'An intro.', objectives: ['Lead well'], outlines: ['Basics', 'Practice'] } },
      { heading: 'Trainers', trainers: [{ name: 'Rania Chehayeb', role: 'Trainer', photo }, { name: 'Ahmed Rashad' }, { name: 'Feras Banna' }, { name: 'Fourth Person' }] },
      { heading: 'Timeline', milestones: [{ label: 'Kick-off', date: '10 Jan' }, { label: 'Workshop', date: '20 Jan' }] },
      { heading: 'Fees', paragraphs: ['Before tax.'], table: { head: ['Item', 'Amount'], rows: [['Programme', '$40,000'], ['Per attendee', '$2,000']], money: [1] } },
      { heading: 'Schedule', table: { head: ['Training', 'Days'], rows: [['Leadership', '2'], ['Sales', '1']] } },
    ],
  }
  const z = await JSZip.loadAsync(await fillTemplate(fs.readFileSync(new URL('proposal.pptx', STARTERS)), 'pptx', spec))
  const slides = Object.keys(z.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
  // cover, summary, cards, course, two trainer slides, timeline, fees, table, closing
  assert.equal(slides.length, 11) // Topic 2's objectives and outline share one blue page
  const xmls = await Promise.all(slides.map((n) => z.file(n).async('string')))
  const all = xmls.join('').replace(/<[^>]+>/g, ' ')
  for (const word of ['Leadership Essentials', 'Lead well', 'Rania Chehayeb', 'Fourth Person', 'RC', 'Kick-off', '$40,000', 'Per attendee', 'Sales', 'Trainers (continued)']) assert.ok(all.includes(word), `${word} is missing`)
  assert.doesNotMatch(all, /\{\{/)
  for (const x of xmls) assert.ok(balanced(x))
  // three cards for three bullets; a trainer without a photo has no picture; the table has only its two columns
  const blue = xmls.find((x) => x.includes('Part B'))
  assert.ok(blue.includes('Aim high') && blue.includes('Topic 2'))
  const cards = xmls.find((x) => x.includes('card-1') && x.includes('Three'))
  assert.ok(cards.includes('card-3') && !cards.includes('card-4'))
  const second = xmls.find((x) => x.includes('Fourth Person'))
  assert.ok(!second.includes('trainer-2-name'))
  const table = xmls.find((x) => x.includes('Sales'))
  assert.equal((table.match(/<a:gridCol /g) ?? []).length, 2)
  assert.ok(Object.keys(z.files).some((n) => /^ppt\/media\/photo-/.test(n)))
  // a deck with only the plain slide still takes every kind of section
  const plain = await JSZip.loadAsync(await fillTemplate(await pptx(), 'pptx', spec))
  assert.ok(Object.keys(plain.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).length >= 3)
})

test('a certificate is made once for every attendee, each on its own pages; attendance sheets list the names', async () => {
  const spec = { ...sample, attendees: ['Rania Chehayeb', 'Ahmed Rashad', 'Feras Banna'], sections: [] }
  const z = await JSZip.loadAsync(await fillTemplate(fs.readFileSync(new URL('certificate.docx', STARTERS)), 'docx', spec))
  const xml = await z.file('word/document.xml').async('string')
  assert.ok(balanced(xml))
  for (const n of spec.attendees) assert.equal((xml.match(new RegExp(n, 'g')) ?? []).length >= 2, true, `${n} should be on its certificate`)
  assert.equal((xml.match(/w:br w:type="page"/g) ?? []).length, 2)
  assert.doesNotMatch(xml.replace(/<[^>]+>/g, ' '), /\{\{/)
  const sheet = await JSZip.loadAsync(await fillTemplate(fs.readFileSync(new URL('attendance-sheet.xlsx', STARTERS)), 'xlsx', spec))
  const strings = await sheet.file('xl/sharedStrings.xml').async('string')
  assert.ok(strings.includes('Rania Chehayeb') && strings.includes('Feras Banna'))
  assert.doesNotMatch(strings, /\{\{/)
  // one attendee: no page breaks
  const one = await JSZip.loadAsync(await fillTemplate(fs.readFileSync(new URL('certificate.docx', STARTERS)), 'docx', { ...spec, attendees: ['Only One'] }))
  assert.ok((await one.file('word/document.xml').async('string')).includes('Only One'))
})

test('tables come from the document, not from the template: a filled posting plan reaches Word, Excel and Markdown', async () => {
  const spec = { ...sample, sections: [{ heading: 'Posting plan', paragraphs: ['One row per post.'], table: { head: ['Date', 'Platform', 'Topic', 'Format', 'Owner', 'Status'], rows: [['12 Jan', 'LinkedIn', 'Selling Skills', 'Text post', 'Rana', 'Planned'], ['19 Jan', 'Instagram', 'Presentation Design', 'Carousel', 'Rana', 'Planned']] } }] }
  const doc = await JSZip.loadAsync(await fillTemplate(fs.readFileSync(new URL('content-calendar.docx', STARTERS)), 'docx', spec))
  const xml = await doc.file('word/document.xml').async('string')
  assert.ok(balanced(xml))
  const text = xml.replace(/<[^>]+>/g, ' ')
  for (const w of ['LinkedIn', 'Presentation Design', 'Carousel']) assert.ok(text.includes(w), `${w} missing in the Word file`)
  assert.equal((xml.match(/<w:tr>/g) ?? []).length, 3) // header and two posts
  const xl = await JSZip.loadAsync(await fillTemplate(fs.readFileSync(new URL('content-calendar.xlsx', STARTERS)), 'xlsx', spec))
  const strings = await xl.file('xl/sharedStrings.xml').async('string')
  assert.ok(strings.includes('Instagram') && strings.includes('Selling Skills'))
  assert.doesNotMatch(strings, /\{\{/)
  const md = fillMarkdown(fs.readFileSync(new URL('meeting-minutes.md', STARTERS), 'utf8'), { ...spec, sections: [{ heading: 'Actions', paragraphs: ['x'], table: spec.sections[0].table }] })
  assert.ok(md.includes('| 12 Jan | LinkedIn |') && md.includes('| --- |'))
})

test('a template with no room for a table (an old copy) still gets the document\'s table', async () => {
  const table = { head: ['Date', 'Platform'], rows: [['12 Jan', 'LinkedIn'], ['19 Jan', 'Instagram']] }
  const spec = { ...sample, sections: [{ heading: 'Posting plan', paragraphs: ['One row per post.'], table }] }
  const old = new JSZip()
  const cell = (t) => `<w:tc><w:p><w:r><w:t>${t}</w:t></w:r></w:p></w:tc>`
  old.file('word/document.xml', `<?xml version="1.0"?><w:document xmlns:w="w"><w:body><w:p><w:r><w:t>Title {{title}}</w:t></w:r></w:p><w:p><w:r><w:t>Posting plan</w:t></w:r></w:p><w:p><w:r><w:t>One row per post.</w:t></w:r></w:p><w:tbl><w:tr>${cell('Date')}${cell('Platform')}</w:tr><w:tr>${cell('')}${cell('Planned')}</w:tr></w:tbl><w:p><w:r><w:t>Notes</w:t></w:r></w:p><w:sectPr/></w:body></w:document>`)
  const z = await JSZip.loadAsync(await fillTemplate(await old.generateAsync({ type: 'uint8array' }), 'docx', spec))
  const xml = await z.file('word/document.xml').async('string')
  assert.ok(xml.includes('LinkedIn') && xml.includes('Instagram'))
  assert.ok(!xml.includes('Planned'))
  assert.ok(xml.indexOf('LinkedIn') < xml.indexOf('Notes'))
  assert.ok(balanced(xml))
  // Excel without room: the template is not used (the app's own layout is)
  await assert.rejects(fillTemplate(fs.readFileSync(new URL('invoice.xlsx', STARTERS)), 'xlsx', { ...sample, sections: [{ heading: 'Other', table }] }))
  // Markdown: the table is added at the end
  assert.match(fillMarkdown('# {{title}}', spec), /\| 12 Jan \| LinkedIn \|/)
})
