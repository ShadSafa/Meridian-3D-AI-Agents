import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { applyEdits, newPipelineId, newStep, pipelinesOf, startPipeline, validate } from '../src/pipelineEdits.js'

const load = () => JSON.parse(fs.readFileSync(new URL('../src/packs/standards.json', import.meta.url), 'utf8'))
const ctxFor = (pack, id, def) => ({
  names: new Set(pack.roster.map((m) => m.name)),
  otherIds: new Set(pipelinesOf(pack).filter((p) => p.id !== id).flatMap((p) => p.def.stages.map((s) => s.id))),
  kinds: { proposal: { formats: ['pptx', 'docx', 'pdf'] }, 'handoff-summary': { formats: ['md', 'docx', 'pdf'] } },
  cards: {},
  before: pipelinesOf(pack).find((p) => p.id === id).def.stages.map((s) => s.id),
  def,
})

test('unchanged pipelines validate', () => {
  const pack = load()
  for (const p of pipelinesOf(pack)) {
    const kinds = Object.fromEntries(Object.keys(pack.docTemplates).concat(['proposal', 'invitation', 'attendees', 'statement', 'summary']).map((k) => [k, { formats: ['md', 'pdf', 'docx', 'xlsx', 'pptx'] }]))
    assert.deepEqual(validate(p.def, { ...ctxFor(pack, p.id, p.def), kinds }), [], p.id)
  }
})

test('edits are laid over the pack: steps, people, documents and order', () => {
  const pack = load()
  const def = pipelinesOf(pack).find((p) => p.id === 'proposals').def
  def.stages[0].label = 'Brief review'
  def.stages[0].by = ['Hana']
  const extra = newStep('Client call', new Set())
  def.stages.splice(1, 0, extra)
  def.docs['Quality check'] = [{ kind: 'proposal', format: 'pdf', gate: true }]
  delete def.docs.Drafting
  applyEdits(pack, { pipelines: { proposals: def } })
  const p = pack.pipelines.find((x) => x.id === 'proposals')
  assert.equal(p.stages[0].label, 'Brief review')
  assert.equal(p.stages[1].id, 'Client call')
  assert.deepEqual(pack.docs.auto['Quality check'], [{ kind: 'proposal', format: 'pdf', gate: true }])
  assert.equal(pack.docs.auto.Drafting, undefined)
  assert.equal(pack.docs.auto['Lead qualified'].length, 1) // other pipelines untouched
})

test('the main pipeline is edited through pack.stages', () => {
  const pack = load()
  const def = pipelinesOf(pack).find((p) => p.id === pack.pipeline.id).def
  def.name = 'Accounts'
  def.stages[0].label = 'First contact'
  applyEdits(pack, { pipelines: { [pack.pipeline.id]: def } })
  assert.equal(pack.pipeline.name, 'Accounts')
  assert.equal(pack.stages[0].label, 'First contact')
})

test('validation catches broken pipelines', () => {
  const pack = load()
  const base = () => pipelinesOf(pack).find((p) => p.id === 'proposals').def
  let def = base()
  def.stages = def.stages.filter((s) => s.kind !== 'won')
  assert.match(validate(def, ctxFor(pack, 'proposals', def)).join(), /one finished step/)
  def = base()
  def.stages = def.stages.filter((s) => s.kind !== 'lost')
  assert.match(validate(def, ctxFor(pack, 'proposals', def)).join(), /at least one closed step/)
  def = base()
  def.stages[0].by = ['Nobody']
  assert.match(validate(def, ctxFor(pack, 'proposals', def)).join(), /Nobody is not on the team/)
  def = base()
  def.stages[0].job.prompt = ''
  assert.match(validate(def, ctxFor(pack, 'proposals', def)).join(), /AI task/)
  def = base()
  def.stages.splice(1, 0, { ...def.stages[0], id: 'Training qualification' })
  assert.match(validate(def, ctxFor(pack, 'proposals', def)).join(), /already used by another pipeline/)
  def = base()
  const c = ctxFor(pack, 'proposals', def)
  def.stages = def.stages.filter((s) => s.id !== 'Outline')
  assert.match(validate(def, { ...c, cards: { Outline: 2 } }).join(), /still has 2 card/)
  def = base()
  def.docs.Drafting = [{ kind: 'proposal', format: 'xlsx' }]
  assert.match(validate(def, ctxFor(pack, 'proposals', def)).join(), /cannot be made as xlsx/)
})

test('new step ids are unique', () => {
  assert.equal(newStep('Check', new Set(['Check'])).id, 'Check 2')
})

test('handoffs, waiting steps and words are checked and applied', () => {
  const pack = load()
  const base = () => pipelinesOf(pack).find((p) => p.id === 'proposals').def
  let def = base()
  def.stages[0].opens = [{ stage: 'Nowhere', by: ['Hana'] }]
  assert.match(validate(def, ctxFor(pack, 'proposals', def)).join(), /does not exist/)
  def = base()
  def.stages[0].opens = [{ stage: 'Invoice due', by: [] }]
  assert.match(validate(def, ctxFor(pack, 'proposals', def)).join(), /choose who takes the card/)
  def = base()
  def.stages[0].waits = true
  assert.match(validate(def, ctxFor(pack, 'proposals', def)).join(), /choose which step to go to/)
  def = base()
  def.terms = { ...def.terms, item: ' ' }
  assert.match(validate(def, ctxFor(pack, 'proposals', def)).join(), /what one card is called/)
  def = base()
  def.stages.find((s) => s.id === 'Proposal ready').opens = [{ stage: 'Invoice due', by: ['Jad'], titlePrefix: 'Invoice: ' }]
  def.terms = { item: 'brief', items: 'briefs', valueLabel: null }
  assert.deepEqual(validate(def, ctxFor(pack, 'proposals', def)), [])
  applyEdits(pack, { pipelines: { proposals: def } })
  const p = pack.pipelines.find((x) => x.id === 'proposals')
  assert.equal(p.terms.item, 'brief')
  assert.equal(p.stages.find((s) => s.id === 'Proposal ready').opens[0].by[0], 'Jad')
})

test('a new pipeline can be blank or a copy, and is added after the shipped ones', () => {
  const pack = load()
  const all = pipelinesOf(pack)
  const taken = new Set(all.flatMap((p) => p.def.stages.map((s) => s.id)))
  const blank = startPipeline('Partnerships', null, taken, 'CEO')
  assert.equal(blank.stages.map((s) => s.kind).join(), 'open,won,lost')
  assert.deepEqual(validate(blank, { names: new Set(pack.roster.map((m) => m.name)), otherIds: taken, otherNames: all.map((p) => p.def.name), kinds: {}, before: [] }), [])
  assert.match(validate(blank, { names: new Set(pack.roster.map((m) => m.name)), otherIds: taken, otherNames: ['partnerships'], kinds: {}, before: [] }).join(), /already has this name/)

  const src = all.find((p) => p.id === 'consultancy').def
  const copy = startPipeline('Advisory', src, taken, 'CEO')
  const ids = copy.stages.map((s) => s.id)
  assert.equal(new Set([...ids, ...taken]).size, ids.length + taken.size, 'no step id is shared with another pipeline')
  const waiting = copy.stages.find((s) => s.waits)
  assert.ok(ids.includes(waiting.onParentWon) && ids.includes(waiting.onParentLost), 'waiting steps follow the copied ids')
  assert.deepEqual(Object.keys(copy.docs).filter((k) => !ids.includes(k)), [])

  assert.equal(newPipelineId('Public Sector & Gov!', new Set(['public-sector-gov'])), 'public-sector-gov-2')
  applyEdits(pack, { pipelines: { advisory: copy } })
  const made = pack.pipelines.at(-1)
  assert.equal(made.id, 'advisory')
  assert.equal(made.created, true)
  assert.equal(made.stages.length, src.stages.length)
  assert.ok(Object.keys(pack.docs.auto).some((k) => ids.includes(k)))
})

test('editing a pipeline made in the app keeps it', () => {
  const pack = load()
  const taken = new Set(pipelinesOf(pack).flatMap((p) => p.def.stages.map((s) => s.id)))
  const made = startPipeline('Partnerships', null, taken, 'CEO')
  applyEdits(pack, { pipelines: { partnerships: made } })
  // the editor starts from what the pack holds, adds a step and saves
  const def = pipelinesOf(pack).find((p) => p.id === 'partnerships').def
  assert.equal(def.created, true)
  def.stages.splice(1, 0, newStep('Second step', taken))
  const again = load()
  applyEdits(again, { pipelines: { partnerships: def } })
  assert.equal(again.pipelines.at(-1).stages.length, 4)
  // a save made before this fix lost the flag: it is still found
  delete def.created
  const old = load()
  applyEdits(old, { pipelines: { partnerships: def } })
  assert.equal(old.pipelines.at(-1).id, 'partnerships')
})

test('saved edits that still use the head agent\'s old name are brought up to date', () => {
  const pack = load()
  assert.equal(pack.head.name, 'CEO')
  const def = pipelinesOf(pack).find((p) => p.id === 'finance').def
  def.lead = 'Hady'
  def.about = 'Approved by Dr. Hady Safa. Hady checks the margin; ask Dr. Hady.'
  def.stages[0].job.fallback = 'Will be confirmed by Hady.'
  applyEdits(pack, { pipelines: { finance: def } })
  const p = pack.pipelines.find((x) => x.id === 'finance')
  assert.equal(p.lead, 'CEO')
  assert.equal(p.about, 'Approved by the CEO. CEO checks the margin; ask the CEO.')
  assert.equal(p.stages[0].job.fallback, 'Will be confirmed by CEO.')
})

test('saved edits that still use a renamed rep\'s old name follow the new name', () => {
  const pack = load()
  const boss = pack.roster.find((m) => m.aka?.includes('Mariana'))
  assert.ok(boss, 'the sales director is renamed in the pack')
  const def = pipelinesOf(pack).find((p) => p.id === 'finance').def
  def.lead = 'Mariana'
  def.team = ['Jad', 'Mariana']
  def.stages[0].by = ['Mariana']
  def.about = 'Over 10% needs Mariana and Hady.'
  applyEdits(pack, { pipelines: { finance: def } })
  const p = pack.pipelines.find((x) => x.id === 'finance')
  assert.equal(p.lead, boss.name)
  assert.deepEqual(p.team, ['Jad', boss.name])
  assert.deepEqual(p.stages[0].by, [boss.name])
  assert.equal(p.about, `Over 10% needs the ${boss.name} and CEO.`)
})
