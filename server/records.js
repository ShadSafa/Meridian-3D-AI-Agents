// Record tables: every card, rep, email, approval, log line and settings group is its own row with its own revision,
// and every edit is kept in a change log. Two people editing different records (or different fields of one record)
// no longer collide, and each record has a history.
//
//   records(kind, id, rev, pos, data, deleted, at, by)   one row per record
//   changes(seq, at, by, client, kind, id, op, rev, fields, before, after)   what happened, in order
//
// kinds: deal, member, email, approval, log (one per line) and setting (one per top-level settings key).
// The module takes an open SQLite handle, so tests can use an in-memory database.

export const KINDS = ['deal', 'member', 'email', 'approval', 'log', 'setting']
// Lists whose newest entry comes first in the app. Members are added at the end.
const FRONT = new Set(['deal', 'email', 'approval', 'log'])
const LIMITS = { approval: 50, log: 40 }

const WS_KEYS = { deal: 'deals', member: 'members', email: 'emails', approval: 'approvals', log: 'agentLog' }
// A settings group is stored as its own object so two people editing different keys merge; anything else is wrapped.
export const wrapSetting = (v) => (v && typeof v === 'object' && !Array.isArray(v) && !('__v' in v) ? v : { __v: v })
export const unwrapSetting = (d) => (d && Object.keys(d).length === 1 && '__v' in d ? d.__v : d)
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const fail = (status, message) => Object.assign(new Error(message), { status })

export function createRecords(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS records (
    kind TEXT NOT NULL, id TEXT NOT NULL, rev INTEGER NOT NULL, pos REAL NOT NULL, data TEXT NOT NULL,
    deleted INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, by TEXT, PRIMARY KEY (kind, id))`)
  db.exec(`CREATE TABLE IF NOT EXISTS changes (
    seq INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, by TEXT, client TEXT, kind TEXT NOT NULL, id TEXT NOT NULL,
    op TEXT NOT NULL, rev INTEGER NOT NULL, fields TEXT, before TEXT, after TEXT)`)
  db.exec('CREATE INDEX IF NOT EXISTS changes_rec ON changes (kind, id, rev)')

  const q = {
    get: db.prepare('SELECT * FROM records WHERE kind = ? AND id = ?'),
    all: db.prepare('SELECT * FROM records WHERE deleted = 0 ORDER BY kind, pos'),
    insert: db.prepare('INSERT OR REPLACE INTO records (kind, id, rev, pos, data, deleted, at, by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'),
    minPos: db.prepare('SELECT MIN(pos) AS p FROM records WHERE kind = ?'),
    maxPos: db.prepare('SELECT MAX(pos) AS p FROM records WHERE kind = ?'),
    log: db.prepare('INSERT INTO changes (at, by, client, kind, id, op, rev, fields, before, after) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'),
    since: db.prepare('SELECT seq, at, by, client, kind, id, op, rev, after FROM changes WHERE seq > ? ORDER BY seq LIMIT ?'),
    fieldsSince: db.prepare('SELECT fields FROM changes WHERE kind = ? AND id = ? AND rev > ?'),
    history: db.prepare('SELECT seq, at, by, op, rev, fields, before, after FROM changes WHERE kind = ? AND id = ? ORDER BY seq DESC LIMIT ?'),
    seq: db.prepare("SELECT COALESCE(MAX(seq), 0) AS s FROM changes"),
    count: db.prepare('SELECT COUNT(*) AS n FROM records'),
  }
  const currentSeq = () => q.seq.get().s
  const rowOf = (kind, id) => q.get.get(kind, String(id))
  const view = (row) => ({ kind: row.kind, id: row.id, rev: row.rev, data: JSON.parse(row.data) })

  function nextPos(kind) {
    const p = FRONT.has(kind) ? q.minPos.get(kind).p : q.maxPos.get(kind).p
    return p == null ? 0 : FRONT.has(kind) ? p - 1 : p + 1
  }

  // Writes one change and the record it leaves behind. Caller has already decided it is allowed.
  function write({ kind, id, data, pos, deleted = false, fields = null }, by, client, now) {
    const row = rowOf(kind, id)
    const rev = (row?.rev ?? 0) + 1
    const before = row && !row.deleted ? row.data : null
    const after = deleted ? null : JSON.stringify(data)
    q.insert.run(kind, String(id), rev, pos ?? row?.pos ?? nextPos(kind), after ?? row?.data ?? '{}', deleted ? 1 : 0, now, by)
    q.log.run(now, by, client, kind, String(id), deleted ? 'del' : before ? 'put' : 'add', rev, fields ? JSON.stringify(fields) : null, before, after)
    return rev
  }

  const changedFields = (a, b) => [...new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])].filter((k) => !same(a?.[k], b?.[k]))

  function inTransaction(fn) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const out = fn()
      db.exec('COMMIT')
      return out
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  }

  // ops: { kind, id, baseRev, data }            create, or replace when the record is new to the caller
  //      { kind, id, baseRev, set, unset }      change some fields
  //      { kind, id, baseRev, del: true }       remove
  // A change goes through when nobody else changed the same fields since baseRev. Otherwise it is refused and the
  // current record is returned so the caller can show it.
  function applyChanges(ops, { by = '', client = '', allow = () => true } = {}) {
    if (!Array.isArray(ops) || ops.length > 500) throw fail(400, 'Send between 1 and 500 changes.')
    return inTransaction(() => {
      const now = Date.now()
      const results = ops.map((op) => {
        const { kind } = op
        const id = String(op.id ?? '')
        if (!KINDS.includes(kind) || !id) return { kind, id, ok: false, error: 'Unknown record.' }
        if (!allow(op)) return { kind, id, ok: false, error: 'Not allowed for your team.', forbidden: true }
        const row = rowOf(kind, id)
        const live = row && !row.deleted
        const base = Number(op.baseRev ?? 0)
        const current = live ? JSON.parse(row.data) : null
        const refuse = (why) => ({ kind, id, ok: false, error: why, current: live ? view(row) : null })
        if (op.del) {
          if (!live) return { kind, id, ok: true, rev: row?.rev ?? 0 }
          if (base !== row.rev) return refuse('Changed by someone else.')
          return { kind, id, ok: true, rev: write({ kind, id, data: current, deleted: true }, by, client, now) }
        }
        if (op.data !== undefined) {
          if (typeof op.data !== 'object' || op.data === null || Array.isArray(op.data)) return { kind, id, ok: false, error: 'Bad record.' }
          if (live && !same(current, op.data) && base !== row.rev) return refuse('Changed by someone else.')
          if (live && same(current, op.data)) return { kind, id, ok: true, rev: row.rev }
          return { kind, id, ok: true, rev: write({ kind, id, data: op.data, pos: op.pos, fields: live ? changedFields(current, op.data) : null }, by, client, now) }
        }
        if (!live) return refuse('That record is gone.')
        const set = op.set ?? {}
        const unset = op.unset ?? []
        const mine = [...Object.keys(set), ...unset]
        if (base !== row.rev) {
          // Somebody saved since the caller last looked: fine unless they touched the same fields.
          const theirs = new Set(q.fieldsSince.all(kind, id, base).flatMap((r) => (r.fields ? JSON.parse(r.fields) : ['*'])))
          if (theirs.has('*') || mine.some((f) => theirs.has(f))) return refuse('Someone changed the same thing.')
        }
        const next = { ...current, ...set }
        for (const f of unset) delete next[f]
        if (same(next, current)) return { kind, id, ok: true, rev: row.rev }
        return { kind, id, ok: true, rev: write({ kind, id, data: next, fields: changedFields(current, next) }, by, client, now) }
      })
      return { seq: currentSeq(), results }
    })
  }

  // Makes the tables match a whole workspace (used while the browser still saves the whole document, and for the first
  // import). Only records that differ produce changes.
  function syncFromWorkspace(ws, by = '', client = '') {
    return inTransaction(() => {
      const now = Date.now()
      const seen = new Set()
      const touch = (kind, id, data, pos) => {
        seen.add(`${kind}\u0000${id}`)
        const row = rowOf(kind, id)
        if (row && !row.deleted && same(JSON.parse(row.data), data)) {
          if (row.pos !== pos) q.insert.run(kind, row.id, row.rev, pos, row.data, 0, row.at, row.by)
          return
        }
        write({ kind, id, data, pos, fields: row && !row.deleted ? changedFields(JSON.parse(row.data), data) : null }, by, client, now)
      }
      for (const [kind, key] of Object.entries(WS_KEYS)) {
        const list = Array.isArray(ws[key]) ? ws[key] : []
        list.forEach((item, i) => {
          if (item && item.id !== undefined && item.id !== null) touch(kind, String(item.id), item, i)
        })
      }
      for (const [k, v] of Object.entries(ws.settings ?? {})) touch('setting', k, wrapSetting(v), 0)
      // Anything the workspace no longer has is gone.
      for (const row of q.all.all()) {
        if (!seen.has(`${row.kind}\u0000${row.id}`)) write({ kind: row.kind, id: row.id, data: JSON.parse(row.data), deleted: true }, by, client, now)
      }
      return currentSeq()
    })
  }

  // The current data in the shape of the old workspace document.
  function snapshot() {
    const out = { members: [], deals: [], emails: [], settings: {}, approvals: [], agentLog: [] }
    for (const row of q.all.all()) {
      if (row.kind === 'setting') out.settings[row.id] = unwrapSetting(JSON.parse(row.data))
      else out[WS_KEYS[row.kind]].push(JSON.parse(row.data))
    }
    out.approvals = out.approvals.slice(0, LIMITS.approval)
    out.agentLog = out.agentLog.slice(0, LIMITS.log)
    return out
  }

  return {
    isEmpty: () => q.count.get().n === 0,
    // Every live record with its revision, plus the change number to catch up from.
    all: () => ({ seq: currentSeq(), records: q.all.all().map(view) }),
    seq: currentSeq,
    get: (kind, id) => {
      const row = rowOf(kind, id)
      return row && !row.deleted ? view(row) : null
    },
    applyChanges,
    syncFromWorkspace,
    snapshot,
    // Everything that happened after `seq`, so a browser can catch up. { seq, changes: [{ kind, id, op, rev, data }] }
    changesSince(seq = 0, { limit = 1000, allow = () => true } = {}) {
      const rows = q.since.all(Number(seq) || 0, limit)
      const changes = rows.filter((r) => allow(r)).map((r) => ({ seq: r.seq, at: r.at, by: r.by, client: r.client, kind: r.kind, id: r.id, op: r.op, rev: r.rev, data: r.after ? JSON.parse(r.after) : null }))
      return { seq: rows.length ? rows[rows.length - 1].seq : currentSeq(), more: rows.length === limit, changes }
    },
    // The edits made to one record, newest first.
    history: (kind, id, limit = 50) => q.history.all(kind, String(id), limit).map((r) => ({ ...r, fields: r.fields ? JSON.parse(r.fields) : null, before: r.before ? JSON.parse(r.before) : null, after: r.after ? JSON.parse(r.after) : null })),
    // Puts a record back the way an earlier change left it (as a new change, so it can be undone too).
    revert(kind, id, seq, { by = '', client = '' } = {}) {
      const target = db.prepare('SELECT kind, id, before, after, op FROM changes WHERE seq = ?').get(Number(seq))
      if (!target || target.kind !== kind || target.id !== String(id)) throw fail(404, 'That change is no longer kept.')
      const row = rowOf(kind, id)
      const undoTo = target.before ? JSON.parse(target.before) : null
      return inTransaction(() => {
        const now = Date.now()
        if (!undoTo) {
          if (row && !row.deleted) write({ kind, id, data: JSON.parse(row.data), deleted: true }, by, client, now)
        } else write({ kind, id, data: undoTo, fields: row && !row.deleted ? changedFields(JSON.parse(row.data), undoTo) : null }, by, client, now)
        return { seq: currentSeq() }
      })
    },
  }
}
