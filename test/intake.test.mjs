import test from 'node:test'
import assert from 'node:assert/strict'
import { channelsIn, classify, periodIn, readRequest, subjectIn } from '../src/intake.js'
import pack from '../src/packs/standards.json' with { type: 'json' }

const ASK = 'Create a Social Media Marketing Campaign for the Corporate Training Programs of Standards to be rolled out during Quarter 1 and Quarter 2 of 2027 on LinkedIn, Instagram, and Facebook.'
const content = pack.pipelines.find((p) => p.id === 'content')

test('channels, period and subject are read from a campaign request', () => {
  assert.deepEqual(channelsIn(ASK), ['LinkedIn', 'Instagram', 'Facebook'])
  assert.equal(periodIn('rolled out in Q1 and Q2 of 2027'), 'Q1–Q2 2027')
  assert.equal(periodIn('from March to June 2027'), 'March–June 2027')
  assert.equal(subjectIn(ASK), 'Corporate Training Programs')
})

test('a campaign request goes to the content pipeline; unrelated text goes nowhere', () => {
  const hit = classify(ASK, pack.pipelines)
  assert.equal(hit?.pipeline.id, 'content')
  assert.equal(classify('Hello, how are the numbers today?', pack.pipelines), null)
  assert.equal(classify('Please push the Jaidah deal forward', pack.pipelines), null)
})

test('the card title says what, for what and when', () => {
  const r = readRequest(ASK, content)
  assert.equal(r.title, 'Social media campaign: Corporate Training Programs, Q1–Q2 2027 (LinkedIn, Instagram, Facebook)')
})
