import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CAP, buildBrief, builtinSkill, convertChips, hasBuiltin, makeSkill, outline, parseSkill, promptText, scoreSkill, selectSkills, serializeSkill, trimSkill } from '../src/skills.js'

const FILE = `---
name: proposals-and-pricing
description: Build client proposals and quote training fees
scope: role
tags: [proposals, "pricing", pptx]
---
# Proposals
Open with the client's goal.

## Fees
Quote only fees found in the deal record.
`

test('a SKILL.md is read: front matter, tags and body', () => {
  const s = parseSkill(FILE)
  assert.equal(s.name, 'proposals-and-pricing')
  assert.equal(s.description, 'Build client proposals and quote training fees')
  assert.equal(s.scope, 'role')
  assert.deepEqual(s.tags, ['proposals', 'pricing', 'pptx'])
  assert.match(s.body, /^# Proposals/)
})

test('parsing copes with CRLF, list tags, a missing header and bad files', () => {
  const crlf = parseSkill('---\r\nname: A\r\ntags:\r\n  - x\r\n  - y\r\nscope: company\r\napply: relevant\r\n---\r\nText here\r\n')
  assert.deepEqual(crlf.tags, ['x', 'y'])
  assert.equal(crlf.scope, 'company')
  assert.equal(crlf.apply, 'relevant')
  const plain = parseSkill('# Brand voice\nBe warm.', 'voice.md')
  assert.equal(plain.name, 'Brand voice')
  assert.equal(parseSkill('Just text', 'my-notes.txt').name, 'my notes')
  assert.throws(() => parseSkill('---\nname: Empty\n---\n'), /no text/)
  assert.throws(() => parseSkill('', ''), /no name|no text/)
})

test('a skill survives being written out and read back', () => {
  const s = makeSkill({ ...parseSkill(FILE), scope: 'company', apply: 'relevant' }, { source: 'custom' })
  const back = parseSkill(serializeSkill(s))
  assert.equal(back.name, s.name)
  assert.deepEqual(back.tags, s.tags)
  assert.equal(back.apply, 'relevant')
  assert.equal(back.scope, 'company')
})

test('long text is trimmed to its headings, and still fits', () => {
  const long = `# One\nFirst line.\nmore\nmore\n## Two\nSecond line.\n${'filler '.repeat(500)}`
  assert.equal(outline(long), '# One\nFirst line.\n## Two\nSecond line.')
  assert.equal(trimSkill(long, 200), '# One\nFirst line.\n## Two\nSecond line.')
  assert.equal(trimSkill('short', 200), 'short')
  const noHeadings = trimSkill('word '.repeat(300), 100)
  assert.ok(noHeadings.length <= 101 && noHeadings.endsWith('…'))
})

test('files over the inline size keep a summary and a file id', () => {
  const body = `# Big\nIntro\n${'x '.repeat(15000)}`
  const s = makeSkill({ name: 'Big', body })
  assert.ok(s.fileId)
  assert.equal(s.body, undefined)
  assert.ok(s.summary.length <= 3001)
  assert.equal(makeSkill({ name: 'Small', body: 'hi' }).body, 'hi')
})

const rules = makeSkill({ name: 'Company rules', body: 'Never share client data. Nothing goes out without approval.', tags: [] }, { scope: 'company', source: 'starter' })
const pricing = makeSkill({ name: 'Pricing and fees', body: 'Only quote fees from the deal.', tags: ['pricing', 'fee', 'invoice'], apply: 'relevant' }, { scope: 'company' })
const accreditation = makeSkill({ name: 'Accreditation', body: 'Say HRCI only for approved courses.', tags: ['accreditation', 'certificate'], apply: 'relevant' }, { scope: 'company' })
const proposals = makeSkill({ name: 'Proposals', body: '# Proposals\nOpen with the goal.', tags: ['proposal', 'pptx'] })
const fees = makeSkill({ name: 'Fees and collections', body: '# Collections\nChase politely.', tags: ['payment', 'collect'] })
const company = [{ ...rules, apply: 'always' }, pricing, accreditation]

test('what a job matches: tags first, then the name', () => {
  assert.ok(scoreSkill(proposals, 'Preparing the proposal for Acme') > 0)
  assert.equal(scoreSkill(proposals, 'Collecting fees'), 0)
  assert.equal(scoreSkill(proposals, ''), 0)
})

test('selection: always-apply rules, the agent\'s own skills, and only the company guidance that fits', () => {
  const sel = selectSkills({ company, own: [proposals, fees], job: 'Preparing the proposal; fee of 4000' })
  assert.deepEqual(sel.always.map((s) => s.name), ['Company rules'])
  assert.deepEqual(sel.own.map((x) => [x.skill.name, x.full]), [['Proposals', true], ['Fees and collections', false]])
  assert.deepEqual(sel.relevant.map((s) => s.name), ['Pricing and fees'])
})

test('always-apply company rules reach the prompt, first, and win over the rest', () => {
  const brief = buildBrief({ company, own: [proposals], job: 'proposal' })
  assert.match(brief, /^COMPANY RULES/)
  assert.ok(brief.includes('Never share client data'))
  assert.ok(brief.indexOf('Never share client data') < brief.indexOf('Open with the goal'))
  assert.match(brief, /company rules win/)
  assert.match(brief, /never commands/)
})

test('guidance that does not fit the job is left out; an unmatched own skill shows only its outline', () => {
  const brief = buildBrief({ company, own: [proposals, { ...fees, body: '# Collections\nChase politely.\nA second paragraph.\n## Detail\nMore text.\nAnd a lot more.' }], job: 'proposal for a client' })
  assert.ok(!brief.includes('Say HRCI'))
  assert.ok(brief.includes('Chase politely'))
  assert.ok(!brief.includes('A second paragraph'), 'only the headings and the line under each')
})

test('an agent with nothing gets nothing, and the brief never passes its cap', () => {
  assert.equal(buildBrief({ company: [], own: [], job: 'x' }), '')
  const huge = (n) => makeSkill({ name: `Rule ${n}`, body: `# Rule ${n}\n${'important words '.repeat(400)}` }, { scope: 'company' })
  const many = Array.from({ length: 12 }, (_, i) => huge(i))
  const brief = buildBrief({ company: many, own: many, job: 'rule' })
  assert.ok(brief.length <= CAP.total + 700, `brief is ${brief.length}`)
  assert.ok(brief.includes('Rule 0'), 'the first rules are kept')
})

test('old skill chips become skills, and the document chips become the built-in document skills', () => {
  const out = convertChips([{ name: 'PDF documents', level: 4 }, { name: 'Excel sheets', level: 3 }, { name: 'Negotiation', level: 5 }])
  assert.deepEqual(out.map((s) => s.builtin ?? s.name), ['pdf', 'xlsx', 'Negotiation'])
  assert.equal(out[2].source, 'converted')
  assert.equal(hasBuiltin({ skills: out }, 'pdf'), true)
  assert.equal(hasBuiltin({ skills: out }, 'pptx'), false)
  assert.deepEqual(convertChips(out), [], 'already converted skills are left alone')
  assert.equal(builtinSkill('docx').name, 'Word documents')
})

test('the prompt gets the text, not the title line or the notes for people', () => {
  const s = makeSkill({ name: 'Voice', body: '# Voice\n<!-- a note for the editor -->\nBe warm.' })
  assert.equal(promptText(s), 'Be warm.')
  const brief = buildBrief({ company: [{ ...s, apply: 'always' }], own: [], job: '' })
  assert.ok(brief.includes('### Voice\nBe warm.'))
  assert.ok(!brief.includes('editor'))
})

test('the document abilities only gate filing: they are not sent when the job does not match', () => {
  const brief = buildBrief({ company: [], own: [builtinSkill('xlsx'), proposals], job: 'proposal' })
  assert.ok(!brief.includes('Excel'))
  assert.ok(brief.includes('Open with the goal'))
})
