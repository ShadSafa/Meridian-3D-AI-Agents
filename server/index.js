// One small server per client deployment: serves the built dashboard (dist/)
// and the /api routes. No dependencies; needs Node 22+.
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { chat, clearSaved, publicStatus, saveConfig } from './llm.js'

const PORT = Number(process.env.PORT ?? 3000)
const DIST = path.resolve(process.env.DIST_DIR ?? 'dist')
const ADMIN_TOKEN = process.env.ADMIN_TOKEN ?? ''
const ACCESS_PASSWORD = process.env.ACCESS_PASSWORD ?? ''
const RATE_PER_MIN = Number(process.env.RATE_LIMIT_PER_MIN ?? 90)
const DAILY_LIMIT = Number(process.env.LLM_DAILY_CALL_LIMIT ?? 5000)

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2' }

const safeEqual = (a, b) => {
  const x = Buffer.from(String(a))
  const y = Buffer.from(String(b))
  return x.length === y.length && crypto.timingSafeEqual(x, y)
}

const send = (res, status, body, headers = {}) => {
  const json = typeof body !== 'string'
  res.writeHead(status, { 'content-type': json ? 'application/json' : 'text/plain', 'cache-control': 'no-store', ...headers })
  res.end(json ? JSON.stringify(body) : body)
}

async function readJson(req, limit = 1_000_000) {
  let size = 0
  const chunks = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) throw Object.assign(new Error('Request too large'), { status: 413 })
    chunks.push(chunk)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString() || '{}')
  } catch {
    throw Object.assign(new Error('Invalid JSON'), { status: 400 })
  }
}

// ---- abuse limits for the (unauthenticated) chat route ----
const hits = new Map()
let day = new Date().toDateString()
let dayCalls = 0
function allowChat(ip) {
  if (new Date().toDateString() !== day) {
    day = new Date().toDateString()
    dayCalls = 0
  }
  if (dayCalls >= DAILY_LIMIT) return false
  const now = Date.now()
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000)
  if (recent.length >= RATE_PER_MIN) return false
  recent.push(now)
  hits.set(ip, recent)
  dayCalls++
  return true
}

const isAdmin = (req) => {
  const token = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '')
  return Boolean(ADMIN_TOKEN) && safeEqual(token, ADMIN_TOKEN)
}

function basicAuthOk(req) {
  if (!ACCESS_PASSWORD) return true
  const [scheme, value] = (req.headers.authorization ?? '').split(' ')
  if (scheme !== 'Basic' || !value) return false
  const password = Buffer.from(value, 'base64').toString().split(':').slice(1).join(':')
  return safeEqual(password, ACCESS_PASSWORD)
}

async function api(req, res, url) {
  if (req.method === 'GET' && url.pathname === '/api/healthz') return send(res, 200, { ok: true })
  if (req.method === 'GET' && url.pathname === '/api/llm/status') {
    const { keyHint, baseUrl, providers, label, ...pub } = publicStatus()
    // Visitors only learn whether AI is on. Admins see the full picture.
    return send(res, 200, isAdmin(req) ? { ...pub, label, keyHint, baseUrl, providers, admin: true } : { ...pub, label, adminEnabled: Boolean(ADMIN_TOKEN) })
  }
  if (req.method === 'POST' && url.pathname === '/api/llm/chat') {
    const ip = req.socket.remoteAddress ?? 'unknown'
    if (!allowChat(ip)) return send(res, 429, { error: 'Too many AI requests. Try again shortly.' })
    return send(res, 200, await chat(await readJson(req)))
  }
  if (url.pathname.startsWith('/api/admin/')) {
    if (!ADMIN_TOKEN) return send(res, 404, { error: 'Admin is disabled (set ADMIN_TOKEN).' })
    if (!isAdmin(req)) return send(res, 401, { error: 'Invalid admin token.' })
    if (req.method === 'POST' && url.pathname === '/api/admin/llm') {
      saveConfig(await readJson(req))
      return send(res, 200, publicStatus())
    }
    if (req.method === 'DELETE' && url.pathname === '/api/admin/llm') {
      clearSaved()
      return send(res, 200, publicStatus())
    }
    if (req.method === 'POST' && url.pathname === '/api/admin/llm/test') {
      const out = await chat({ messages: [{ role: 'user', content: 'Reply with the single word: ready' }], options: { num_predict: 20 } })
      return send(res, 200, { ok: true, reply: out.content.slice(0, 80) })
    }
  }
  return send(res, 404, { error: 'Not found' })
}

function serveStatic(req, res, url) {
  let file = path.join(DIST, decodeURIComponent(url.pathname))
  if (!file.startsWith(DIST)) return send(res, 403, 'Forbidden')
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html')
  const ext = path.extname(file)
  const immutable = file.includes(`${path.sep}assets${path.sep}`)
  res.writeHead(200, { 'content-type': MIME[ext] ?? 'application/octet-stream', 'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-store' })
  fs.createReadStream(file).pipe(res)
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost')
    if (url.pathname === '/healthz' || url.pathname === '/api/healthz') return send(res, 200, 'ok')
    if (!basicAuthOk(req)) return send(res, 401, 'Authentication required', { 'www-authenticate': 'Basic realm="Meridian HQ"' })
    try {
      if (url.pathname.startsWith('/api/')) await api(req, res, url)
      else serveStatic(req, res, url)
    } catch (err) {
      // Never echo upstream details that could contain secrets beyond the provider's own message.
      if (!res.headersSent) send(res, err.status ?? 500, { error: err.message })
    }
  })
  .listen(PORT, () => console.log(`Meridian HQ listening on :${PORT}`))
