import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mhq-search-'))
process.env.LLM_PROVIDER = 'anthropic'
process.env.LLM_API_KEY = 'test-key'
const usage = await import('../server/usage.js')
const { chat } = await import('../server/llm.js')
const realFetch = globalThis.fetch
const table = { 'claude-haiku-5-5': { in: 1, out: 5 } }
const ask = { messages: [{ role: 'user', content: 'Research Azadea' }], options: { webSearch: 3, num_predict: 900 }, meta: { agent: 'rep', who: 'Ziad', job: 'deal' } }

const result = (over = {}) => ({
  ok: true,
  status: 200,
  text: async () =>
    JSON.stringify({
      stop_reason: 'end_turn',
      content: [
        { type: 'server_tool_use', name: 'web_search' },
        { type: 'web_search_tool_result', content: [{ type: 'web_search_result', url: 'https://example.com/a', title: 'A' }, { type: 'web_search_result', url: 'https://example.com/a', title: 'A again' }, { type: 'web_search_result', url: 'https://example.com/b', title: 'B' }] },
        { type: 'text', text: 'Azadea is a retail group.' },
      ],
      usage: { input_tokens: 1000, output_tokens: 200, server_tool_use: { web_search_requests: 2 } },
      ...over,
    }),
})

test('a research call asks for the web search tool, and returns the pages found', async () => {
  usage.resetUsage()
  usage.setPrices(table, 0.01)
  let sent
  globalThis.fetch = async (_url, init) => ((sent = JSON.parse(init.body)), result())
  const out = await chat(ask)
  assert.equal(sent.tools[0].type, 'web_search_20250305')
  assert.equal(sent.max_tokens, 900)
  assert.equal(out.searched, true)
  assert.deepEqual(out.sources.map((s) => s.url), ['https://example.com/a', 'https://example.com/b'], 'each page once')
  assert.equal(out.content, 'Azadea is a retail group.')
  const s = usage.summary()
  assert.equal(s.today.searches, 2)
  assert.ok(Math.abs(s.today.cost - (0.001 + 0.001 + 0.02)) < 1e-9, 'tokens plus two searches')
})

test('when web search is not allowed the question is answered without it, and says so', async () => {
  usage.resetUsage()
  const bodies = []
  globalThis.fetch = async (_url, init) => {
    const body = JSON.parse(init.body)
    bodies.push(body)
    if (body.tools) return { ok: false, status: 400, text: async () => '{"error":{"message":"web search is not enabled for this organization"}}' }
    return result({ content: [{ type: 'text', text: 'From general knowledge.' }], usage: { input_tokens: 10, output_tokens: 5 } })
  }
  const out = await chat(ask)
  assert.equal(out.searched, false)
  assert.equal(out.content, 'From general knowledge.')
  assert.equal(bodies.length, 2)
  assert.equal(bodies[1].tools, undefined)
})

test('a paused search turn is carried on and the text joined', async () => {
  usage.resetUsage()
  let n = 0
  globalThis.fetch = async () => (n++ === 0 ? result({ stop_reason: 'pause_turn', content: [{ type: 'text', text: 'Part one. ' }] }) : result({ content: [{ type: 'text', text: 'Part two.' }] }))
  const out = await chat(ask)
  assert.equal(out.content, 'Part one. Part two.')
  assert.equal(n, 2)
  globalThis.fetch = realFetch
})

test('a normal call does not ask for the tool', async () => {
  usage.resetUsage()
  let sent
  globalThis.fetch = async (_u, init) => ((sent = JSON.parse(init.body)), result({ content: [{ type: 'text', text: 'ok' }] }))
  await chat({ messages: [{ role: 'user', content: 'hi' }] })
  assert.equal(sent.tools, undefined)
  globalThis.fetch = realFetch
})
