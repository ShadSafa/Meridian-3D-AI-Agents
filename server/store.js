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
let workspace = readJson('workspace.json')
const listeners = new Set()

export const getWorkspace = () => workspace

export function validWorkspace(data) {
  return Boolean(data) && typeof data === 'object' && Array.isArray(data.members) && Array.isArray(data.deals) && (data.emails === undefined || Array.isArray(data.emails)) && (data.approvals === undefined || Array.isArray(data.approvals)) && (data.agentLog === undefined || Array.isArray(data.agentLog)) && typeof (data.settings ?? {}) === 'object'
}

// Saves when the caller saw the latest revision; otherwise returns the latest so
// the client can take it.
export function putWorkspace(data, baseRev, by, client = '') {
  if (!validWorkspace(data)) throw Object.assign(new Error('Invalid workspace.'), { status: 400 })
  const current = workspace?.rev ?? 0
  if (Number(baseRev) !== current) return { ok: false, workspace }
  const { members, deals, emails = [], settings = {}, approvals = [], agentLog = [] } = data
  workspace = { rev: current + 1, updatedAt: Date.now(), updatedBy: by, data: { members, deals, emails, settings, approvals: approvals.slice(0, 50), agentLog: agentLog.slice(0, 40) } }
  writeJson('workspace.json', workspace)
  for (const fn of listeners) fn({ rev: workspace.rev, by, client })
  return { ok: true, workspace }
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
