import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mhq-usage-'))
process.env.LLM_PROVIDER = 'anthropic'
process.env.LLM_API_KEY = 'test-key'
const usage = await import('../server/usage.js')
const { chat } = await import('../server/llm.js')

const table = { 'claude-haiku-5-5': { in: 1, out: 5 }, 'claude-opus-5-5': { in: 5, out: 25 } }

test('cost is tokens times the model price, per million', () => {
  assert.equal(usage.costOf('claude-haiku-5-5', 1_000_000, 1_000_000, table), 6)
  assert.equal(usage.costOf('claude-haiku-5-5', 2000, 500, table), 0.0045)
  assert.equal(usage.costOf('anthropic/claude-opus-5-5', 1_000_000, 0, table), 5, 'a provider prefix is ignored')
  assert.equal(usage.costOf('claude-haiku-5-5-20260101', 1_000_000, 0, table), 1, 'a dated name matches its family')
  assert.equal(usage.costOf('mystery-model', 1000, 1000, table), null, 'an unpriced model has no cost')
})

test('budget thresholds: warn at 80%, stop or keep going at 100%', () => {
  const b = (monthly, atLimit) => ({ monthly, atLimit })
  assert.equal(usage.budgetState(b(0, 'stop'), 99).state, 'off')
  assert.equal(usage.budgetState(b(10, 'stop'), 7.9).state, 'ok')
  assert.equal(usage.budgetState(b(10, 'stop'), 8).state, 'warn')
  assert.equal(usage.budgetState(b(10, 'stop'), 9.99).state, 'warn')
  assert.equal(usage.budgetState(b(10, 'stop'), 10).state, 'stopped')
  assert.equal(usage.budgetState(b(10, 'warn'), 12).state, 'over')
})

test('what the dashboard sends is whitelisted', () => {
  assert.deepEqual(usage.cleanMeta({ agent: 'hady', job: 'chat', who: 'Hady' }), { agent: 'hady', job: 'chat', who: 'Hady', task: '', activity: '' })
  assert.deepEqual(usage.cleanMeta({ agent: 'boss', job: 'x|y', who: 'a|b\nc' }), { agent: 'other', job: 'other', who: 'a b c', task: '', activity: '' })
  assert.deepEqual(usage.cleanMeta(undefined), { agent: 'other', job: 'other', who: '', task: '', activity: '' })
})

test('old days lose the agent name but keep their totals', () => {
  const now = Date.parse('2026-12-16T12:00:00')
  const row = (day, who) => ({ day, model: 'm', agent: 'rep', who, job: 'deal', calls: 1, input: 10, output: 5, failed: 0, cost: 0.5, unpriced: 0 })
  const out = usage.compact({ a: row('2026-01-01', 'Mariana'), b: row('2026-01-01', 'Hady'), c: row('2026-12-15', 'Mariana') }, now)
  const rows = Object.values(out)
  assert.equal(rows.length, 2)
  const old = rows.find((r) => r.day === '2026-01-01')
  assert.equal(old.calls, 2)
  assert.equal(old.cost, 1)
  assert.equal(old.who, '')
  assert.equal(rows.find((r) => r.day === '2026-12-15').who, 'Mariana')
})

const reply = (input, output) => ({ ok: true, status: 200, text: async () => JSON.stringify({ content: [{ type: 'text', text: 'hi' }], usage: { input_tokens: input, output_tokens: output } }) })
const realFetch = globalThis.fetch

test('a call is counted from the provider reply, with agent and job', async () => {
  usage.resetUsage()
  usage.setPrices(table)
  globalThis.fetch = async () => reply(1000, 200)
  const out = await chat({ messages: [{ role: 'user', content: 'x' }], meta: { agent: 'rep', who: 'Mariana', job: 'email' } })
  assert.equal(out.content, 'hi')
  assert.equal(out.usage, undefined, 'token counts stay on the server')
  const s = usage.summary()
  assert.equal(s.today.calls, 1)
  assert.equal(s.today.input, 1000)
  assert.equal(s.month.output, 200)
  assert.equal(s.byAgent[0].name, 'rep')
  assert.equal(s.byJob[0].name, 'email')
  assert.ok(Math.abs(s.today.cost - 0.002) < 1e-9)
})

test('a failed call is counted as failed', async () => {
  usage.resetUsage()
  globalThis.fetch = async () => ({ ok: false, status: 500, text: async () => '{"error":{"message":"boom"}}' })
  await assert.rejects(() => chat({ messages: [{ role: 'user', content: 'x' }] }), /boom/)
  const s = usage.summary()
  assert.equal(s.failed.count, 1)
  assert.match(s.failed.last.message, /boom/)
})

test('at 100% with stop on, no call reaches the provider and the caller gets a 402 to fall back on', async () => {
  usage.resetUsage()
  usage.setPrices(table)
  usage.setBudget({ monthly: 0.001, atLimit: 'stop' })
  let calls = 0
  globalThis.fetch = async () => (calls++, reply(1_000_000, 0))
  await chat({ messages: [{ role: 'user', content: 'x' }] }) // spends $1, over the budget
  assert.equal(usage.budgetStatus().state, 'stopped')
  await assert.rejects(
    () => chat({ messages: [{ role: 'user', content: 'x' }] }),
    (err) => err.status === 402 && err.budget === true,
  )
  assert.equal(calls, 1, 'the second call never left the server')
  assert.equal(usage.summary().blocked, 1)
})

test('at 100% with warn on, calls keep going', async () => {
  usage.resetUsage()
  usage.setPrices(table)
  usage.setBudget({ monthly: 0.001, atLimit: 'warn' })
  let calls = 0
  globalThis.fetch = async () => (calls++, reply(1_000_000, 0))
  await chat({ messages: [{ role: 'user', content: 'x' }] })
  await chat({ messages: [{ role: 'user', content: 'x' }] })
  assert.equal(calls, 2)
  assert.equal(usage.budgetStatus().state, 'over')
})

test('the totals survive a restart', async () => {
  usage.resetUsage()
  usage.setPrices(table)
  globalThis.fetch = async () => reply(500, 100)
  await chat({ messages: [{ role: 'user', content: 'x' }], meta: { agent: 'coach', job: 'coach', who: 'Nova' } })
  usage.flush()
  const saved = JSON.parse(fs.readFileSync(path.join(process.env.DATA_DIR, 'usage.json'), 'utf8'))
  assert.equal(Object.values(saved.buckets)[0].input, 500)
  globalThis.fetch = realFetch
})
