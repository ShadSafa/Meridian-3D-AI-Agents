// Client for the Meridian LLM gateway (server/). The browser never sees an API
// key: the gateway holds it and talks to Claude (default) or to the client's
// own provider. See docs/LLM-PROVIDERS.md.
import { apiFetch } from '../lib/http'

const BASE = '/api/llm'

export async function getStatus() {
  const res = await apiFetch(`${BASE}/status`, { cache: 'no-store' })
  if (!res.ok) throw new Error(`Gateway responded ${res.status}`)
  return res.json()
}

// Returns the model name when the gateway has a working provider, else null.
export async function detectModel() {
  const status = await getStatus()
  return status.configured ? status.model : null
}

// Requests wait in a small queue so a burst of background work never delays
// a command you typed. Higher priority jumps ahead: your commands and
// meetings (2) before coaching (1) before the agents' background work (0).
const MAX_PARALLEL = 3
const jobs = []
let running = 0
let order = 0

function pump() {
  while (running < MAX_PARALLEL && jobs.length) {
    jobs.sort((a, b) => b.priority - a.priority || a.order - b.order)
    const job = jobs.shift()
    running++
    job
      .run()
      .then(job.resolve, job.reject)
      .finally(() => {
        running--
        pump()
      })
  }
}

// messages: [{ role: 'system' | 'user' | 'assistant', content }]
// tools:    [{ type: 'function', function: { name, description, parameters } }]
// model:    optional per-agent model (only honoured if the server allows it)
// meta:     { agent: rep | hady | coach, who: name, job: deal | email | coach | chat | document }, for the usage count
// options:  { temperature, num_predict }   (num_predict = max output tokens)
// Resolves to { content, tool_calls: [{ function: { name, arguments } }] }.
export function llmChat({ messages, tools, options, priority = 1, model, meta }) {
  return new Promise((resolve, reject) => {
    const run = async () => {
      const res = await apiFetch(`${BASE}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages, tools, options, model, meta }),
      })
      if (!res.ok) throw new Error(`Gateway responded ${res.status}`)
      return res.json()
    }
    jobs.push({ run, resolve, reject, priority, order: order++ })
    pump()
  })
}
