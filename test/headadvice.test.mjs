import assert from 'node:assert/strict'
import test from 'node:test'
import { mergeAdvice, parseAdvice, ruleAdvice } from '../src/headAdviceCore.js'

const allowed = { 'rates.dayRate': 'Consultant day rate (For example USD 1,200 per day)', 'rates.tax': 'Tax or VAT (x)', 'meddpicc.champion': 'Champion (x)' }

test('the AI answer is read safely: only empty fields of the card, no placeholders', () => {
  const raw = 'Sure! ```json\n' + JSON.stringify({
    verdict: 'hold',
    summary: 'Day rate and tax are empty.',
    next: ['Add the day rate', 'Add tax', 'Ask the client for a champion', 'a fourth action'],
    suggest: [
      { field: 'rates.dayRate', value: 'USD 1,200 per day', why: 'typical senior consultant rate' },
      { field: 'rates.dayRate', value: 'USD 999', why: 'duplicate' },
      { field: 'rates.expenses', value: 'at cost', why: 'not an empty field of this card' },
      { field: 'rates.tax', value: '[VAT here]', why: 'placeholder' },
      { field: 'meddpicc.champion', value: 'To confirm: who in HR wants this?', why: 'only the client knows' },
    ],
  }) + '\n```'
  const a = parseAdvice(raw, allowed)
  assert.equal(a.verdict, 'hold')
  assert.equal(a.next.length, 3)
  assert.deepEqual(a.suggest.map((s) => s.field), ['rates.dayRate', 'meddpicc.champion'])
  assert.equal(a.suggest[0].label, 'Consultant day rate (For example USD 1,200 per day)')
  assert.equal(parseAdvice('not json', allowed), null)
  assert.equal(parseAdvice('{"verdict":"approve"}', allowed), null)
  assert.equal(parseAdvice('{"verdict":"maybe","summary":"ok"}', allowed).verdict, 'info')
})

test('without AI: what is missing, what to check, what comes next', () => {
  const hold = ruleAdvice({ step: 'Margin review', next: 'With sales', expects: [], missing: ['Tax or VAT'], approval: true })
  assert.equal(hold.verdict, 'hold')
  assert.match(hold.summary, /Still empty: Tax or VAT/)
  const ok = ruleAdvice({ step: 'Consultancy closing', next: 'Consultancy signed', expects: ['Kickoff handoff'], missing: [], approval: true })
  assert.equal(ok.verdict, 'approve')
  assert.match(ok.rep, /Kickoff handoff/)
  assert.equal(ruleAdvice({ step: 'X', missing: [] }).verdict, 'info')
})

test('the status line, your part and the rep\'s part are fixed sentences', () => {
  const ok = ruleAdvice({ step: 'Research', next: 'Drafting', expects: [], missing: [], dwell: '2 hours', sla: '3 to 5 business days', owner: 'Mohammed' })
  assert.equal(ok.status, 'On track · Research, 2 hours of 3 to 5 business days')
  assert.equal(ok.tone, 'ok')
  assert.deepEqual(ok.you, [])
  assert.equal(ok.rep, 'Mohammed moves it to "Drafting" when this step is done.')
  const late = ruleAdvice({ step: 'Research', next: 'Drafting', missing: ['Tax or VAT (x)'], overdue: '3 days', dwell: '6 days', sla: '3 days', owner: '' })
  assert.equal(late.tone, 'late')
  assert.match(late.status, /^Late · Research, 6 days of 3 days/)
  assert.deepEqual(late.you, ['Give the card an owner.', 'Fill in: Tax or VAT.', 'Find out what it is waiting for at "Research".'])
  assert.match(ruleAdvice({ step: 'Released', closed: true }).status, /^Finished/)
})

test('the AI adds to the fixed part without replacing it, and vague steps are dropped', () => {
  const built = ruleAdvice({ step: 'Research', next: 'Drafting', missing: ['Tax or VAT'], dwell: '1 day', owner: 'Rana' })
  const ai = parseAdvice(JSON.stringify({ verdict: 'info', summary: 'Tax is empty.', you: ['Review the draft', 'Ask the client for the VAT number', 'Fill in: Tax or VAT.'], rep: 'Rana sends the VAT question to the client.', detail: 'Long reasoning.' }), {})
  assert.deepEqual(ai.you, ['Ask the client for the VAT number', 'Fill in: Tax or VAT.'])
  const m = mergeAdvice(built, ai)
  assert.equal(m.status, built.status)
  assert.deepEqual(m.you, ['Fill in: Tax or VAT.', 'Ask the client for the VAT number'])
  assert.equal(m.rep, 'Rana sends the VAT question to the client.')
  assert.equal(mergeAdvice(built, null), built)
})
