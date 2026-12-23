import assert from 'node:assert/strict'
import test from 'node:test'
import { MEDDPICC, meddpiccCount, meddpiccLines, meddpiccMissing } from '../src/meddpicc.js'
import { RATES, ratesCount, ratesLines, ratesMissing } from '../src/rates.js'

test('rates: what is missing, counted and listed', () => {
  assert.equal(RATES.length, 5)
  assert.deepEqual(ratesMissing({}), ['Consultant day rate', 'Travel and expense terms', 'Tax or VAT'])
  const deal = { rates: { dayRate: ' USD 1,200 ', tax: '11% VAT', commission: '' } }
  assert.deepEqual(ratesMissing(deal), ['Travel and expense terms'])
  assert.equal(ratesCount(deal), 2)
  assert.deepEqual(ratesLines(deal), ['Consultant day rate: USD 1,200', 'Tax or VAT: 11% VAT'])
})

test('MEDDPICC: eight questions, three needed', () => {
  assert.equal(MEDDPICC.length, 8)
  assert.deepEqual(meddpiccMissing({ meddpicc: { champion: 'Head of HR' } }), ['Economic buyer', 'Identified pain'])
  assert.equal(meddpiccCount({ meddpicc: { champion: 'x', metrics: ' ' } }), 1)
  assert.deepEqual(meddpiccLines({ meddpicc: { pain: 'Turnover' } }), ['Identified pain: Turnover'])
})
