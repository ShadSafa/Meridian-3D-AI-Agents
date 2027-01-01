// One small server per client deployment: serves the built dashboard (dist/)
// and the /api routes. No dependencies; needs Node 22+.
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { authEnabled, clearCookie, createUser, deleteUser, listUsers, sessionCookie, sessionUser, updateUser, verifyLogin, verifyOwn } from './auth.js'
import { fetchDeals, hubspotCheck, hubspotInfo } from './hubspot.js'
import { ackEvents, adapterInfo, fetchSnapshot, onFeed, pendingEvents, pushEvents, sendCommand, webhookAllowed } from './adapter.js'
import { chat, clearSaved, publicStatus, resolveConfig, saveConfig } from './llm.js'
import { readBody, readFile, removeFile, saveFile, validId } from './files.js'
import { readEdits, saveEdit } from './pipelines.js'
import { MAX_TEMPLATE, integrationStatus, listTemplates, readTemplate, removeTemplate, saveTemplate, seedStarters, validTemplate } from './templates.js'
import { applyRecordChanges, claimLease, getRevision, getWorkspace, listRevisions, markRestorePoint, onWorkspaceChange, putWorkspace, records, restoreRevision, storageKind } from './store.js'
import { budgetStatus, callLog, flush as flushUsage, priceTable, setBudget, summary as usageSummary } from './usage.js'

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

// An admin is someone with the ADMIN_TOKEN, or a signed-in admin user.
const isAdmin = (req) => {
  const token = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '')
  if (Boolean(ADMIN_TOKEN) && safeEqual(token, ADMIN_TOKEN)) return true
  return sessionUser(req)?.role === 'admin'
}

// With no admin set up (no ADMIN_TOKEN and no login) this is a single-user install: anyone may set the budget.
const budgetEditable = (req) => isAdmin(req) || (!ADMIN_TOKEN && !authEnabled())

const secure = (req) => req.headers['x-forwarded-proto'] === 'https'
// Behind a reverse proxy (Traefik, nginx) every request arrives from the proxy, so the visitor's address is in
// X-Forwarded-For. Only trusted when TRUST_PROXY=1, because anyone can send that header to a server that faces the internet.
const clientIp = (req) => (process.env.TRUST_PROXY === '1' ? String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim() : '') || (req.socket.remoteAddress ?? 'unknown')

// Failed sign-ins per address and name: 8 in 10 minutes, then wait.
const fails = new Map()
function loginAllowed(key) {
  const now = Date.now()
  const recent = (fails.get(key) ?? []).filter((t) => now - t < 600_000)
  fails.set(key, recent)
  return recent.length < 8
}

// Open sessions that stream workspace changes to every browser.
const streams = new Set()
onWorkspaceChange((evt) => {
  for (const res of streams) res.write(`event: rev\ndata: ${JSON.stringify(evt)}\n\n`)
})
onFeed((evt) => {
  for (const res of streams) res.write(`event: feed\ndata: ${JSON.stringify(evt)}\n\n`)
})
setInterval(() => {
  for (const res of streams) res.write(': keep-alive\n\n')
}, 25_000).unref()

function basicAuthOk(req) {
  if (!ACCESS_PASSWORD) return true
  const [scheme, value] = (req.headers.authorization ?? '').split(' ')
  if (scheme !== 'Basic' || !value) return false
  const password = Buffer.from(value, 'base64').toString().split(':').slice(1).join(':')
  return safeEqual(password, ACCESS_PASSWORD)
}

async function api(req, res, url) {
  if (req.method === 'GET' && url.pathname === '/api/healthz') return send(res, 200, { ok: true })

  // The outside system pushes events here. It has its own token, not a login.
  if (req.method === 'POST' && url.pathname === '/api/webhook') {
    if (!webhookAllowed(req)) return send(res, 401, { error: 'Bad or missing webhook token.' })
    const body = await readJson(req)
    return send(res, 200, pushEvents(Array.isArray(body) ? body : (body.events ?? [body])))
  }

  // ---- sign-in and sessions ----
  const user = sessionUser(req)
  if (req.method === 'GET' && url.pathname === '/api/session') return send(res, 200, { auth: authEnabled(), user, storage: 'server' })
  if (req.method === 'POST' && url.pathname === '/api/login') {
    const ip = clientIp(req)
    const body = await readJson(req)
    const key = `${ip}|${String(body.username ?? '').toLowerCase()}`
    if (!loginAllowed(key)) return send(res, 429, { error: 'Too many attempts. Try again in a few minutes.' })
    const found = verifyLogin(body.username, body.password)
    if (!found) {
      fails.get(key).push(Date.now())
      return send(res, 401, { error: 'Wrong username or password.' })
    }
    return send(res, 200, { user: found }, { 'set-cookie': sessionCookie(found, secure(req)) })
  }
  if (req.method === 'POST' && url.pathname === '/api/logout') return send(res, 200, { ok: true }, { 'set-cookie': clearCookie() })
  // Creating the first admin is what switches login on.
  if (req.method === 'POST' && url.pathname === '/api/setup') {
    if (authEnabled()) return send(res, 409, { error: 'Login is already set up.' })
    const created = createUser({ ...(await readJson(req)), role: 'admin' })
    return send(res, 200, { user: created }, { 'set-cookie': sessionCookie(created, secure(req)) })
  }

  if (authEnabled()) {
    if (!user) return send(res, 401, { error: 'Sign in required.', login: true })
    // A custom header on every change request keeps other sites from acting with the cookie.
    if (req.method !== 'GET' && req.headers['x-mhq'] !== '1') return send(res, 403, { error: 'Missing request header.' })
  }

  if (req.method === 'POST' && url.pathname === '/api/password') {
    const { current, next } = await readJson(req)
    if (!user || !verifyOwn(user.id, current)) return send(res, 403, { error: 'Your current password is wrong.' })
    updateUser(user.id, { password: next })
    return send(res, 200, { ok: true })
  }
  if (url.pathname === '/api/users' || url.pathname.startsWith('/api/users/')) {
    if (!isAdmin(req)) return send(res, 403, { error: 'Admins only.' })
    const id = url.pathname.split('/')[3]
    if (req.method === 'GET' && !id) return send(res, 200, { users: listUsers() })
    if (req.method === 'POST' && !id) return send(res, 200, { user: createUser(await readJson(req)) })
    if (req.method === 'PATCH' && id) return send(res, 200, { user: updateUser(id, await readJson(req)) })
    if (req.method === 'DELETE' && id) {
      if (id === user?.id) return send(res, 400, { error: "You can't remove your own account." })
      deleteUser(id)
      return send(res, 200, { ok: true })
    }
  }

  // ---- generated documents (binary files; the workspace keeps their details) ----
  if (url.pathname.startsWith('/api/files/')) {
    if (authEnabled() && !user) return send(res, 401, { error: 'Sign in first.' })
    const id = url.pathname.split('/')[3]
    if (!validId(id)) return send(res, 400, { error: 'Bad file id.' })
    if (req.method !== 'GET' && req.headers['x-mhq'] !== '1') return send(res, 403, { error: 'Missing request header.' })
    if (req.method === 'PUT') {
      saveFile(id, await readBody(req))
      return send(res, 200, { ok: true })
    }
    if (req.method === 'GET') {
      const data = readFile(id)
      if (!data) return send(res, 404, { error: 'No such file.' })
      const name = (url.searchParams.get('name') ?? 'document').replace(/[^\w .()-]/g, '_').slice(0, 120)
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': data.length, 'content-disposition': `attachment; filename="${name}"`, 'cache-control': 'no-store' })
      return res.end(data)
    }
    if (req.method === 'DELETE') {
      removeFile(id)
      return send(res, 200, { ok: true })
    }
  }

  // ---- pipeline edits (read by everyone signed in, written by admins) ----
  if (url.pathname === '/api/pipelines') {
    if (authEnabled() && !user) return send(res, 401, { error: 'Sign in first.' })
    if (req.method === 'GET') return send(res, 200, readEdits())
    if (req.method === 'PUT') {
      if (!budgetEditable(req)) return send(res, 403, { error: 'Only an admin can change pipelines.' })
      if (req.headers['x-mhq'] !== '1') return send(res, 403, { error: 'Missing request header.' })
      const body = await readJson(req, 400_000)
      return send(res, 200, saveEdit(body.id, body.def ?? null, user?.name ?? user?.username ?? 'admin'))
    }
  }

  // ---- templates folder and integration status ----
  if (url.pathname === '/api/integrations' && req.method === 'GET') {
    if (authEnabled() && !user) return send(res, 401, { error: 'Sign in first.' })
    return send(res, 200, integrationStatus())
  }
  if (url.pathname === '/api/templates' && req.method === 'GET') {
    if (authEnabled() && !user) return send(res, 401, { error: 'Sign in first.' })
    return send(res, 200, { templates: listTemplates() })
  }
  if (url.pathname.startsWith('/api/templates/')) {
    if (authEnabled() && !user) return send(res, 401, { error: 'Sign in first.' })
    const name = decodeURIComponent(url.pathname.slice('/api/templates/'.length))
    if (!validTemplate(name)) return send(res, 400, { error: 'Use a .pptx, .docx, .xlsx, .md or .pdf file with a simple name.' })
    if (req.method !== 'GET' && req.headers['x-mhq'] !== '1') return send(res, 403, { error: 'Missing request header.' })
    if (req.method === 'PUT') {
      saveTemplate(name, await readBody(req, MAX_TEMPLATE))
      return send(res, 200, { ok: true })
    }
    if (req.method === 'GET') {
      const data = readTemplate(name)
      if (!data) return send(res, 404, { error: 'No such template.' })
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': data.length, 'content-disposition': `attachment; filename="${name.replace(/[^\w .()-]/g, '_')}"`, 'cache-control': 'no-store' })
      return res.end(data)
    }
    if (req.method === 'DELETE') {
      removeTemplate(name)
      return send(res, 200, { ok: true })
    }
  }

  // ---- the shared workspace ----
  if (url.pathname === '/api/workspace') {
    if (req.method === 'GET') {
      const ws = getWorkspace()
      return ws ? send(res, 200, ws) : send(res, 200, { rev: 0, data: null })
    }
    if (req.method === 'PUT') {
      const body = await readJson(req, 8_000_000)
      const out = putWorkspace(body.data, body.rev, user?.name ?? 'someone', String(body.clientId ?? '').slice(0, 40))
      return out.ok ? send(res, 200, { rev: out.workspace.rev }) : send(res, 409, { error: 'Someone else saved first.', workspace: out.workspace })
    }
  }
  // ---- single records: changes since a point, edits, and one record's history ----
  if (url.pathname.startsWith('/api/records')) {
    if (authEnabled() && !user) return send(res, 401, { error: 'Sign in first.' })
    if (!records) return send(res, 400, { error: 'Record tables need SQLite.' })
    if (req.method === 'GET' && url.pathname === '/api/records/all') return send(res, 200, records.all())
    if (req.method === 'GET' && url.pathname === '/api/records/changes') return send(res, 200, records.changesSince(url.searchParams.get('since') ?? 0))
    if (req.method === 'GET' && url.pathname === '/api/records/history') return send(res, 200, { history: records.history(String(url.searchParams.get('kind')), String(url.searchParams.get('id')), 50) })
    if (req.method === 'POST' && url.pathname === '/api/records') {
      if (req.headers['x-mhq'] !== '1') return send(res, 403, { error: 'Missing request header.' })
      const body = await readJson(req, 8_000_000)
      return send(res, 200, applyRecordChanges(body.changes, user?.name ?? 'someone', String(body.clientId ?? '').slice(0, 40)))
    }
  }
  // ---- version history of the workspace (admins; or anyone on a single-user install) ----
  if (url.pathname === '/api/workspace/revisions' || url.pathname.startsWith('/api/workspace/revisions/') || url.pathname === '/api/workspace/restore' || url.pathname === '/api/workspace/snapshot') {
    if (authEnabled() && !user) return send(res, 401, { error: 'Sign in first.' })
    if (!budgetEditable(req)) return send(res, 403, { error: 'Only an admin can see or restore earlier versions.' })
    if (req.method !== 'GET' && req.headers['x-mhq'] !== '1') return send(res, 403, { error: 'Missing request header.' })
    if (req.method === 'GET' && url.pathname === '/api/workspace/revisions') return send(res, 200, { storage: storageKind(), current: getWorkspace()?.rev ?? 0, revisions: listRevisions() })
    if (req.method === 'GET') {
      const data = getRevision(url.pathname.split('/')[4])
      if (!data) return send(res, 404, { error: 'That version is no longer kept.' })
      const body = Buffer.from(JSON.stringify(data, null, 2))
      res.writeHead(200, { 'content-type': 'application/json', 'content-length': body.length, 'content-disposition': `attachment; filename="workspace-v${Number(url.pathname.split('/')[4])}.json"`, 'cache-control': 'no-store' })
      return res.end(body)
    }
    if (req.method === 'POST' && url.pathname === '/api/workspace/restore') {
      const out = restoreRevision((await readJson(req)).rev, user?.name ?? 'an admin')
      return send(res, 200, { rev: out.rev })
    }
    if (req.method === 'POST' && url.pathname === '/api/workspace/snapshot') return send(res, 200, markRestorePoint((await readJson(req)).note, user?.name ?? 'an admin'))
  }
  if (req.method === 'GET' && url.pathname === '/api/events') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive', 'x-accel-buffering': 'no' })
    res.write('retry: 3000\n\n')
    streams.add(res)
    req.on('close', () => streams.delete(res))
    return
  }
  // ---- HubSpot (read only, see server/hubspot.js) ----
  if (req.method === 'GET' && url.pathname === '/api/hubspot/status') {
    if (!hubspotInfo().configured) return send(res, 200, { configured: false })
    try {
      return send(res, 200, { configured: true, ...(await hubspotCheck()) })
    } catch (err) {
      return send(res, 200, { configured: true, ok: false, error: err.message })
    }
  }
  if (req.method === 'GET' && url.pathname === '/api/hubspot/deals') return send(res, 200, await fetchDeals())
  // ---- the connected system (see server/adapter.js) ----
  if (req.method === 'GET' && url.pathname === '/api/adapter') return send(res, 200, adapterInfo())
  if (req.method === 'GET' && url.pathname === '/api/adapter/snapshot') return send(res, 200, await fetchSnapshot())
  if (req.method === 'GET' && url.pathname === '/api/adapter/feed') return send(res, 200, { events: pendingEvents() })
  if (req.method === 'POST' && url.pathname === '/api/adapter/ack') return send(res, 200, { acked: ackEvents((await readJson(req)).seq) })
  if (req.method === 'POST' && url.pathname === '/api/adapter/command') return send(res, 200, await sendCommand(await readJson(req)))
  if (req.method === 'POST' && url.pathname === '/api/lease') {
    const { clientId } = await readJson(req)
    return send(res, 200, { leader: claimLease(String(clientId ?? '')) })
  }
  if (req.method === 'GET' && url.pathname === '/api/llm/status') {
    const { keyHint, baseUrl, providers, label, ...pub } = publicStatus()
    // Visitors only learn whether AI is on. Admins see the full picture.
    const budget = budgetStatus().state
    return send(res, 200, isAdmin(req) ? { ...pub, label, keyHint, baseUrl, providers, budget, admin: true } : { ...pub, label, budget, adminEnabled: Boolean(ADMIN_TOKEN) })
  }
  // Spend so far (an estimate). Anyone signed in may look; changing the budget
  // needs an admin once there is one (an ADMIN_TOKEN or a login).
  if (req.method === 'GET' && url.pathname === '/api/usage') return send(res, 200, { ...usageSummary(), prices: priceTable(), canEdit: budgetEditable(req) })
  if (req.method === 'GET' && url.pathname === '/api/usage/log') return send(res, 200, { estimate: true, calls: callLog(url.searchParams.get('limit')) })
  if (req.method === 'PUT' && url.pathname === '/api/usage/budget') {
    if (!budgetEditable(req)) return send(res, 403, { error: 'Only an admin can change the AI budget.' })
    setBudget(await readJson(req))
    return send(res, 200, usageSummary())
  }
  if (req.method === 'POST' && url.pathname === '/api/llm/chat') {
    const ip = clientIp(req)
    if (!allowChat(ip)) return send(res, 429, { error: 'Too many AI requests. Try again shortly.' })
    return send(res, 200, await chat(await readJson(req)))
  }
  if (url.pathname.startsWith('/api/admin/')) {
    if (!ADMIN_TOKEN && !authEnabled()) return send(res, 404, { error: 'Admin is disabled (set ADMIN_TOKEN or turn on login).' })
    if (!isAdmin(req)) return send(res, 401, { error: 'Admin access required.' })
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

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    flushUsage()
    process.exit(0)
  })
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost')
    if (url.pathname === '/healthz' || url.pathname === '/api/healthz') return send(res, 200, 'ok')
    if (url.pathname !== '/api/webhook' && !basicAuthOk(req)) return send(res, 401, 'Authentication required', { 'www-authenticate': 'Basic realm="Meridian HQ"' })
    try {
      if (url.pathname.startsWith('/api/')) await api(req, res, url)
      else serveStatic(req, res, url)
    } catch (err) {
      // Never echo upstream details that could contain secrets beyond the provider's own message.
      if (!res.headersSent) send(res, err.status ?? 500, { error: err.message })
    }
  })
  .listen(PORT, () => {
    console.log(`Meridian HQ listening on :${PORT}`)
    const added = seedStarters()
    if (added) console.log(`Added ${added} starter document templates to the templates folder.`)
    const ai = resolveConfig()
    if (!ai.configured) {
      // Help find a misplaced or misnamed .env (names only, never values).
      const here = process.cwd()
      const found = fs.readdirSync(here).filter((f) => /^\.env/i.test(f))
      console.log(`Looking for .env in ${here}: ${found.length ? `found ${found.join(', ')}` : 'no .env file there'}`)
      if (fs.existsSync(path.join(here, '.env'))) {
        const names = fs.readFileSync(path.join(here, '.env'), 'utf8').split(/\r?\n/).map((l) => l.replace(/^\s*export\s+/, '').match(/^\s*([A-Z_]+)\s*=\s*(\S?)/)).filter(Boolean).map((m) => `${m[1]}${m[2] ? '' : ' (empty)'}`)
        console.log(`.env has: ${names.join(', ') || 'no settings'}`)
      }
    }
    console.log(ai.configured ? `AI: ${ai.provider} (${ai.model}), key from ${ai.source === 'saved' ? 'Settings' : '.env'}` : `AI: not configured (${ai.provider === 'none' ? 'no LLM_API_KEY found in the environment or .env' : `${ai.provider} needs a key`}). Admin token ${ADMIN_TOKEN ? 'is set' : 'is NOT set'}.`)
  })
