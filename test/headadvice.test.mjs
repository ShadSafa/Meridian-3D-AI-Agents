import assert from 'node:assert/strict'
import test from 'node:test'
import { parseAdvice, ruleAdvice } from '../src/headAdviceCore.js'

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
  assert.match(ok.next.join(' '), /Kickoff handoff/)
  assert.equal(ruleAdvice({ step: 'X', missing: [] }).verdict, 'info')
})
