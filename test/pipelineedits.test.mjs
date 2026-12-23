import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { applyEdits, newStep, pipelinesOf, validate } from '../src/pipelineEdits.js'

const load = () => JSON.parse(fs.readFileSync(new URL('../src/packs/standards.json', import.meta.url), 'utf8'))
const ctxFor = (pack, id, def) => ({
  names: new Set(pack.roster.map((m) => m.name)),
  otherIds: new Set(pipelinesOf(pack).filter((p) => p.id !== id).flatMap((p) => p.def.stages.map((s) => s.id))),
  kinds: { proposal: { formats: ['pptx', 'docx', 'pdf'] }, 'handoff-summary': { formats: ['docx', 'pdf'] } },
  cards: {},
  before: pipelinesOf(pack).find((p) => p.id === id).def.stages.map((s) => s.id),
  def,
})

test('unchanged pipelines validate', () => {
  const pack = load()
  for (const p of pipelinesOf(pack)) {
    const kinds = Object.fromEntries(Object.keys(pack.docTemplates).concat(['proposal', 'invitation', 'attendees', 'statement', 'summary']).map((k) => [k, { formats: ['pdf', 'docx', 'xlsx', 'pptx'] }]))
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
