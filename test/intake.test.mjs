import test from 'node:test'
import assert from 'node:assert/strict'
import { amountIn, channelsIn, classify, clientIn, periodIn, readRequest, subjectIn } from '../src/intake.js'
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

test('each kind of request finds its pipeline', () => {
  const id = (t) => classify(t, pack.pipelines)?.pipeline.id ?? null
  assert.equal(id('Find 20 HR directors in KSA and build a lead list'), 'leads')
  assert.equal(id('Invoice Al Futaim for the first instalment, 40000 USD'), 'finance')
  assert.equal(id('Find a trainer for negotiation skills in Arabic'), 'trainers')
  assert.equal(id('Research and draft a course on conflict management'), 'rnd')
  assert.equal(id('Open a public cohort in Dubai in March'), 'events')
  assert.equal(id('How are we doing today?'), null)
})

test('an invoice request gives the client and the amount', () => {
  assert.equal(clientIn('Invoice Al Futaim for the first instalment'), 'Al Futaim')
  assert.equal(clientIn('Invoice "Jaidah Group" 12k'), 'Jaidah Group')
  assert.equal(amountIn('first instalment, $12,500 due in March'), 12500)
  assert.equal(amountIn('12.5k USD'), 12500)
  assert.equal(amountIn('40000 usd'), 40000)
  assert.equal(amountIn('Q1 2027 plan'), 0)
})
