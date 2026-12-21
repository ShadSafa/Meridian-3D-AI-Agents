// LLM gateway core: picks the provider/key from saved admin settings or env,
// and translates the dashboard's chat format to Claude or any OpenAI-compatible
// API. The browser never sees an API key.
import fs from 'node:fs'
import path from 'node:path'
import { budgetStatus, cleanMeta, record, recordBlocked } from './usage.js'

const DATA_DIR = process.env.DATA_DIR ?? path.resolve('data')
const FILE = path.join(DATA_DIR, 'llm.json')

// id -> how to talk to it. "kind" is the wire format.
export const PROVIDERS = {
  anthropic: { label: 'Anthropic Claude', kind: 'anthropic', baseUrl: 'https://api.anthropic.com', model: 'claude-haiku-5-5', needsKey: true },
  openai: { label: 'OpenAI', kind: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', needsKey: true },
  openrouter: { label: 'OpenRouter', kind: 'openai', baseUrl: 'https://openrouter.ai/api/v1', model: 'anthropic/claude-haiku-5-5', needsKey: true },
  ollama: { label: 'Ollama (local)', kind: 'openai', baseUrl: 'http://host.docker.internal:11434/v1', model: 'qwen2.5:3b', needsKey: false },
  custom: { label: 'Custom (OpenAI-compatible)', kind: 'openai', baseUrl: '', model: '', needsKey: false },
}

function readSaved() {
  try {
    return JSON.parse(fs.readFileSync(FILE, 'utf8'))
  } catch {
    return null
  }
}

// Saved admin settings win over env, so a client can change provider and key
// from the dashboard without touching the server.
export function resolveConfig() {
  const saved = readSaved()
  const env = process.env
  const provider = saved?.provider || env.LLM_PROVIDER?.trim().toLowerCase() || (env.LLM_API_KEY || env.ANTHROPIC_API_KEY ? 'anthropic' : 'none')
  const preset = PROVIDERS[provider]
  if (!preset) return { provider: 'none', configured: false, source: 'none' }
  const apiKey = saved ? saved.apiKey : env.LLM_API_KEY || (provider === 'anthropic' ? env.ANTHROPIC_API_KEY : '')
  const baseUrl = (saved?.baseUrl || (!saved && env.LLM_BASE_URL) || preset.baseUrl).replace(/\/+$/, '')
  const model = saved?.model || (!saved && env.LLM_MODEL) || preset.model
  const configured = Boolean(model && baseUrl && (!preset.needsKey || apiKey))
  return { provider, kind: preset.kind, apiKey: apiKey || '', baseUrl, model, configured, source: saved ? 'saved' : 'env' }
}

// Models an agent may pick for itself (LLM_ALLOWED_MODELS, comma separated).
// Empty means every agent uses the office default, so a visitor can never
// point the client's key at a model nobody approved.
export function allowedModels() {
  return String(process.env.LLM_ALLOWED_MODELS ?? '').split(',').map((m) => m.trim()).filter(Boolean)
}

const pickModel = (asked, fallback) => (typeof asked === 'string' && allowedModels().includes(asked) ? asked : fallback)

export function publicStatus() {
  const c = resolveConfig()
  return {
    configured: c.configured,
    provider: c.provider,
    label: PROVIDERS[c.provider]?.label ?? 'None',
    model: c.model ?? null,
    baseUrl: c.baseUrl ?? null,
    source: c.source,
    keyHint: c.apiKey ? `…${c.apiKey.slice(-4)}` : null,
    models: allowedModels(),
    providers: Object.entries(PROVIDERS).map(([id, p]) => ({ id, label: p.label, model: p.model, baseUrl: p.baseUrl, needsKey: p.needsKey })),
  }
}

export function saveConfig({ provider, apiKey, model, baseUrl }) {
  if (!PROVIDERS[provider]) throw new Error('Unknown provider')
  const current = readSaved() ?? {}
  const next = {
    provider,
    // An empty key field keeps the existing key for the same provider.
    apiKey: apiKey ? String(apiKey).trim() : current.provider === provider ? (current.apiKey ?? '') : '',
    model: String(model ?? '').trim(),
    baseUrl: String(baseUrl ?? '').trim(),
  }
  fs.mkdirSync(DATA_DIR, { recursive: true })
  fs.writeFileSync(FILE, JSON.stringify(next), { mode: 0o600 })
}

export function clearSaved() {
  fs.rmSync(FILE, { force: true })
}

// ---- translation ----

const clampTokens = (n) => Math.min(4096, Math.max(16, Number(n) || 512))

function toAnthropic({ messages = [], tools, options = {} }, model) {
  const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n')
  const turns = []
  for (const m of messages) {
    if (m.role === 'system') continue
    const role = m.role === 'assistant' ? 'assistant' : 'user'
    const content = String(m.content ?? '')
    if (!content) continue
    // Claude needs alternating turns that start with the user.
    if (!turns.length && role === 'assistant') continue
    const last = turns[turns.length - 1]
    if (last?.role === role) last.content += `\n\n${content}`
    else turns.push({ role, content })
  }
  const body = { model, max_tokens: clampTokens(options.num_predict), messages: turns }
  if (system) body.system = system
  if (options.temperature != null) body.temperature = Math.min(1, Math.max(0, options.temperature))
  if (tools?.length) {
    body.tools = tools.map((t) => ({ name: t.function.name, description: t.function.description, input_schema: t.function.parameters }))
    body.tool_choice = { type: 'auto' }
  }
  // Research: let the model search the web (a Claude server tool). Only for requests that ask for it.
  if (options.webSearch && !tools?.length) body.tools = [{ type: 'web_search_20250305', name: 'web_search', max_uses: Math.min(5, Math.max(1, Number(options.webSearch) || 3)) }]
  return body
}

// The pages a web search found, once each.
function sourcesOf(blocks) {
  const seen = new Set()
  const out = []
  for (const b of blocks) {
    if (b.type !== 'web_search_tool_result' || !Array.isArray(b.content)) continue
    for (const r of b.content) {
      if (r?.type === 'web_search_result' && r.url && !seen.has(r.url)) {
        seen.add(r.url)
        out.push({ title: String(r.title ?? r.url).slice(0, 160), url: String(r.url) })
      }
    }
  }
  return out.slice(0, 10)
}

function fromAnthropic(data) {
  const blocks = data.content ?? []
  const u = data.usage ?? {}
  return {
    usage: { input: (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0), output: u.output_tokens ?? 0, searches: u.server_tool_use?.web_search_requests ?? 0 },
    sources: sourcesOf(blocks),
    content: blocks.filter((b) => b.type === 'text').map((b) => b.text).join(''),
    tool_calls: blocks.filter((b) => b.type === 'tool_use').map((b) => ({ function: { name: b.name, arguments: b.input ?? {} } })),
  }
}

function toOpenAI({ messages = [], tools, options = {} }, model, baseUrl) {
  const body = {
    model,
    messages: messages.map((m) => ({ role: m.role, content: String(m.content ?? '') })),
    temperature: options.temperature,
  }
  // OpenAI's newer models want max_completion_tokens; other servers want max_tokens.
  body[baseUrl.includes('api.openai.com') ? 'max_completion_tokens' : 'max_tokens'] = clampTokens(options.num_predict)
  if (tools?.length) body.tools = tools
  return body
}

function fromOpenAI(data) {
  const msg = data.choices?.[0]?.message ?? {}
  return { usage: { input: data.usage?.prompt_tokens ?? 0, output: data.usage?.completion_tokens ?? 0 }, content: msg.content ?? '', tool_calls: msg.tool_calls ?? [] }
}

async function post(url, headers, body) {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) })
  const text = await res.text()
  let data
  try {
    data = JSON.parse(text)
  } catch {
    data = null
  }
  return { ok: res.ok, status: res.status, data, text }
}

// One call to the provider. Resolves to the reply plus the model used and its token counts.
async function send(request, c) {
  let upstream
  const model = pickModel(request.model, c.model)
  if (c.kind === 'anthropic') {
    const headers = { 'x-api-key': c.apiKey, 'anthropic-version': '2023-06-01' }
    const body = toAnthropic(request, model)
    upstream = await post(`${c.baseUrl}/v1/messages`, headers, body)
    // Some models reject a temperature: retry once without it.
    if (upstream.status === 400 && body.temperature != null && /temperature/i.test(upstream.text)) {
      delete body.temperature
      upstream = await post(`${c.baseUrl}/v1/messages`, headers, body)
    }
    // Web search not allowed for this key or model: answer without it, and say so.
    if (!upstream.ok && body.tools?.[0]?.type === 'web_search_20250305') {
      delete body.tools
      upstream = await post(`${c.baseUrl}/v1/messages`, headers, body)
      if (upstream.ok) return { model, ...fromAnthropic(upstream.data), searched: false }
    }
    // A long search turn can pause; carry on up to three times, adding what has been said so far.
    let total = upstream.ok ? fromAnthropic(upstream.data) : null
    for (let i = 0; i < 3 && upstream.ok && upstream.data?.stop_reason === 'pause_turn'; i++) {
      body.messages = [...body.messages, { role: 'assistant', content: upstream.data.content }]
      upstream = await post(`${c.baseUrl}/v1/messages`, headers, body)
      if (!upstream.ok) break
      const more = fromAnthropic(upstream.data)
      total = { ...more, content: `${total.content}${more.content}`, sources: [...total.sources, ...more.sources], usage: { input: total.usage.input + more.usage.input, output: total.usage.output + more.usage.output, searches: total.usage.searches + more.usage.searches } }
    }
    if (upstream.ok) return { model, ...total, searched: Boolean(body.tools) }
  } else {
    const headers = c.apiKey ? { authorization: `Bearer ${c.apiKey}` } : {}
    upstream = await post(`${c.baseUrl}/chat/completions`, headers, toOpenAI(request, model, c.baseUrl))
    if (upstream.ok) return { model, ...fromOpenAI(upstream.data) }
  }
  const detail = upstream.data?.error?.message ?? upstream.data?.error ?? upstream.text.slice(0, 200)
  throw Object.assign(new Error(`Provider error ${upstream.status}: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`), { status: 502, model })
}

// One line per AI call in the server log (who and what, never the text), so you can watch where the spending comes from:
//   docker logs -f meridian-hq-standards | grep '\[ai\]'
function logCall(meta, usage, failed = false) {
  console.log(`[ai] ${new Date().toISOString()} ${meta.agent ?? 'other'}/${meta.job ?? 'other'} ${meta.who ?? ''} [${meta.task || '-'} / ${meta.activity || '-'}] in=${usage?.input ?? 0} out=${usage?.output ?? 0}${failed ? ' FAILED' : ''}`)
}

export async function chat(request) {
  const c = resolveConfig()
  if (!c.configured) throw Object.assign(new Error('No LLM provider configured'), { status: 503 })
  // Refuse the call when the budget is set to stop at 100% and is used up.
  if (budgetStatus().state === 'stopped') {
    recordBlocked()
    throw Object.assign(new Error('The monthly AI budget is used up, so the built-in assistant is answering. Raise the budget in Settings to continue.'), { status: 402, budget: true })
  }
  const meta = cleanMeta(request.meta)
  try {
    const { usage, model, ...reply } = await send(request, c)
    record({ ...meta, model, input: usage?.input, output: usage?.output, searches: usage?.searches })
    logCall(meta, usage)
    return reply
  } catch (err) {
    record({ ...meta, model: err.model ?? pickModel(request.model, c.model), failed: true, error: err.message })
    logCall(meta, null, true)
    throw err
  }
}
