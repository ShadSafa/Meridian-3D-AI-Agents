// Thin client for the local Ollama server, reached through the Vite proxy.
const BASE = '/ollama'

export async function detectModel() {
  const res = await fetch(`${BASE}/api/tags`)
  if (!res.ok) throw new Error(`Ollama responded ${res.status}`)
  const { models = [] } = await res.json()
  const names = models.map((m) => m.name)
  const preferred = import.meta.env.VITE_OLLAMA_MODEL
  if (preferred && names.includes(preferred)) return preferred
  return names.find((n) => !/embed/i.test(n)) ?? null
}

// Loads the model into memory so the first real question answers quickly.
export function warmUp(model) {
  return fetch(`${BASE}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, keep_alive: '30m' }),
  }).catch(() => {})
}

// A small local model answers one request at a time, so requests wait in a
// queue. Higher priority jumps ahead: your commands and meetings (2) before
// Nova's coaching (1) before the reps' background work (0).
const jobs = []
let running = false

function pump() {
  if (running || !jobs.length) return
  jobs.sort((a, b) => b.priority - a.priority || a.order - b.order)
  const job = jobs.shift()
  running = true
  job
    .run()
    .then(job.resolve, job.reject)
    .finally(() => {
      running = false
      pump()
    })
}

let order = 0
export function ollamaChat({ model, messages, tools, options, format, priority = 1 }) {
  return new Promise((resolve, reject) => {
    const run = async () => {
      const res = await fetch(`${BASE}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, messages, tools, options, format, stream: false, keep_alive: '30m' }),
      })
      if (!res.ok) throw new Error(`Ollama responded ${res.status}`)
      const data = await res.json()
      return data.message ?? { content: '' }
    }
    jobs.push({ run, resolve, reject, priority, order: order++ })
    pump()
  })
}
