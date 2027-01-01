// File storage for the shared workspace: a JSON file in DATA_DIR, written
// atomically. One deployment serves one client, so a file is plenty; swap this
// module for SQLite or Postgres if a client outgrows it.
import fs from 'node:fs'
import path from 'node:path'

export const DATA_DIR = process.env.DATA_DIR ?? path.resolve('data')

export function readJson(name, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), 'utf8'))
  } catch {
    return fallback
  }
}

export function writeJson(name, value) {
  fs.mkdirSync(DATA_DIR, { recursive: true })
  const file = path.join(DATA_DIR, name)
  const tmp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(value), { mode: 0o600 })
  fs.renameSync(tmp, file)
}

// ---- the shared workspace: { rev, updatedAt, updatedBy, data } ----
// Kept in SQLite (DATA_DIR/meridian.db) with every saved version, so a bad change can be rolled back. Each version is
// stored compressed; old ones are thinned out (see prune). If this Node has no built-in SQLite the old single JSON file
// is used instead, without history.
import zlib from 'node:zlib'

let db = null
try {
  const { DatabaseSync } = await import('node:sqlite')
  fs.mkdirSync(DATA_DIR, { recursive: true })
  db = new DatabaseSync(path.join(DATA_DIR, 'meridian.db'))
  db.exec('PRAGMA journal_mode = WAL')
  db.exec('PRAGMA synchronous = NORMAL')
  db.exec(`CREATE TABLE IF NOT EXISTS workspace_revs (
    rev INTEGER PRIMARY KEY, at INTEGER NOT NULL, by TEXT, client TEXT, note TEXT,
    deals INTEGER, members INTEGER, bytes INTEGER, data BLOB NOT NULL)`)
} catch (err) {
  db = null
  console.warn(`SQLite is not available (${err.message}); the workspace is stored in workspace.json without history.`)
}
export const storageKind = () => (db ? 'sqlite' : 'file')
import { createRecords } from './records.js'
export const records = db ? createRecords(db) : null

const pack = (data) => zlib.gzipSync(JSON.stringify(data))
const unpack = (blob) => JSON.parse(zlib.gunzipSync(blob).toString('utf8'))
const countOf = (d) => ({ deals: d.deals?.length ?? 0, members: d.members?.length ?? 0 })

function insertRev({ rev, at, by, client = '', note = null, data }) {
  const blob = pack(data)
  const { deals, members } = countOf(data)
  db.prepare('INSERT INTO workspace_revs (rev, at, by, client, note, deals, members, bytes, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(rev, at, by, client, note, deals, members, blob.length, blob)
}

function loadLatest() {
  const row = db.prepare('SELECT rev, at, by, data FROM workspace_revs ORDER BY rev DESC LIMIT 1').get()
  return row ? { rev: row.rev, updatedAt: row.at, updatedBy: row.by, data: unpack(row.data) } : null
}

let workspace
if (db) {
  workspace = loadLatest()
  // First start with SQLite: take over the existing workspace.json, and keep that file as a backup.
  const old = readJson('workspace.json')
  if (!workspace && old?.data) {
    insertRev({ rev: old.rev ?? 1, at: old.updatedAt ?? Date.now(), by: old.updatedBy ?? 'import', note: 'Imported from workspace.json', data: old.data })
    try {
      fs.renameSync(path.join(DATA_DIR, 'workspace.json'), path.join(DATA_DIR, 'workspace.json.migrated'))
    } catch {
      /* leave it where it is */
    }
    workspace = loadLatest()
  }
} else workspace = readJson('workspace.json')
// First start with record tables: fill them from the current workspace.
if (records && workspace) records.syncFromWorkspace(workspace.data, records.isEmpty() ? 'import' : 'upgrade') // no-op when the tables already match
const listeners = new Set()

export const getWorkspace = () => workspace

export function validWorkspace(data) {
  return Boolean(data) && typeof data === 'object' && Array.isArray(data.members) && Array.isArray(data.deals) && (data.emails === undefined || Array.isArray(data.emails)) && (data.approvals === undefined || Array.isArray(data.approvals)) && (data.agentLog === undefined || Array.isArray(data.agentLog)) && typeof (data.settings ?? {}) === 'object'
}

const clean = (data) => {
  const { members, deals, emails = [], settings = {}, approvals = [], agentLog = [] } = data
  return { members, deals, emails, settings, approvals: approvals.slice(0, 50), agentLog: agentLog.slice(0, 40) }
}

function commit(data, current, by, client, note = null) {
  workspace = { rev: current + 1, updatedAt: Date.now(), updatedBy: by, data }
  if (db) {
    insertRev({ rev: workspace.rev, at: workspace.updatedAt, by, client, note, data })
    records?.syncFromWorkspace(data, by, client)
    prune()
  } else writeJson('workspace.json', workspace)
  for (const fn of listeners) fn({ rev: workspace.rev, by, client })
  return workspace
}

// Saves when the caller saw the latest revision; otherwise returns the latest so
// the client can take it.
export function putWorkspace(data, baseRev, by, client = '') {
  if (!validWorkspace(data)) throw Object.assign(new Error('Invalid workspace.'), { status: 400 })
  const current = workspace?.rev ?? 0
  if (Number(baseRev) !== current) return { ok: false, workspace }
  return { ok: true, workspace: commit(clean(data), current, by, client) }
}

// Edits to single records (see records.js). The whole workspace is rebuilt from the tables and saved as the next
// version, so browsers that still save the whole document stay in step.
export function applyRecordChanges(ops, by, client = '', allow) {
  if (!records) throw Object.assign(new Error('Record tables need SQLite.'), { status: 400 })
  const out = records.applyChanges(ops, { by, client, allow })
  if (out.results.some((r) => r.ok)) {
    const data = clean(records.snapshot())
    if (JSON.stringify(data) !== JSON.stringify(workspace?.data)) commit(data, workspace?.rev ?? 0, by, client)
  }
  return { ...out, rev: workspace?.rev ?? 0 }
}

// ---- history ----
// Kept: every version of the last 30 minutes, the newest 20, the last of each hour for 2 days, the last of each day for
// 90 days, and any version with a note (restore points, imports, restores). Everything else is deleted.
export function keepList(rows, now = Date.now()) {
  const keep = new Set(rows.slice(0, 20).map((r) => r.rev))
  const seen = new Set()
  for (const r of rows) {
    const age = now - r.at
    if (r.note || age < 30 * 60_000) keep.add(r.rev)
    const bucket = age < 48 * 3_600_000 ? `h${Math.floor(r.at / 3_600_000)}` : age < 90 * 86_400_000 ? `d${Math.floor(r.at / 86_400_000)}` : null
    if (bucket && !seen.has(bucket)) (seen.add(bucket), keep.add(r.rev)) // rows are newest first: the first of a bucket is its last version
  }
  return keep
}
let lastPrune = 0
function prune(force = false) {
  const now = Date.now()
  if (!force && now - lastPrune < 5 * 60_000) return
  lastPrune = now
  const rows = db.prepare('SELECT rev, at, note FROM workspace_revs ORDER BY rev DESC').all()
  const keep = keepList(rows, now)
  const drop = rows.filter((r) => !keep.has(r.rev))
  if (!drop.length) return
  db.exec('BEGIN')
  const del = db.prepare('DELETE FROM workspace_revs WHERE rev = ?')
  for (const r of drop) del.run(r.rev)
  db.exec('COMMIT')
}

export function listRevisions(limit = 200) {
  if (!db) return []
  return db.prepare('SELECT rev, at, by, note, deals, members, bytes FROM workspace_revs ORDER BY rev DESC LIMIT ?').all(limit)
}
export function getRevision(rev) {
  const row = db?.prepare('SELECT data FROM workspace_revs WHERE rev = ?').get(Number(rev))
  return row ? unpack(row.data) : null
}
// Takes an old version back as the newest one (so the restore can itself be undone) and tells every browser.
export function restoreRevision(rev, by) {
  const data = getRevision(rev)
  if (!data) throw Object.assign(new Error('That version is no longer kept.'), { status: 404 })
  return commit(clean(data), workspace?.rev ?? 0, by, '', `Restored version ${rev}`)
}
// Marks the current version as a named restore point that is never thinned out.
export function markRestorePoint(note, by) {
  if (!db || !workspace) throw Object.assign(new Error('History needs SQLite.'), { status: 400 })
  const text = String(note ?? '').trim().slice(0, 80) || `Restore point by ${by}`
  db.prepare('UPDATE workspace_revs SET note = ? WHERE rev = ?').run(text, workspace.rev)
  return { rev: workspace.rev, note: text }
}

export function onWorkspaceChange(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

// ---- who runs the AI agents ----
// Every open browser could run the agents, which would do the work once per
// visitor. A short lease picks one browser to be the runner.
let lease = { id: '', until: 0 }
export function claimLease(id) {
  const now = Date.now()
  if (!lease.id || lease.until < now || lease.id === id) lease = { id, until: now + 25_000 }
  return lease.id === id
}
