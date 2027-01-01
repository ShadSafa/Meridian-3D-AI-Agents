import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mhq-db-'))
// A workspace.json from before SQLite: the first start takes it over.
fs.writeFileSync(path.join(dir, 'workspace.json'), JSON.stringify({ rev: 7, updatedAt: 1000, updatedBy: 'old', data: { members: [{ id: 'a' }], deals: [{ id: 'D1' }], emails: [], settings: {} } }))
process.env.DATA_DIR = dir
const store = await import('../server/store.js')

const ws = (n) => ({ members: [{ id: 'a' }], deals: Array.from({ length: n }, (_, i) => ({ id: `D${i}` })), settings: { n } })

test('takes over an old workspace.json and keeps it as a backup', () => {
  assert.equal(store.storageKind(), 'sqlite')
  assert.equal(store.getWorkspace().rev, 7)
  assert.equal(store.getWorkspace().data.deals[0].id, 'D1')
  assert.ok(fs.existsSync(path.join(dir, 'workspace.json.migrated')))
  assert.ok(!fs.existsSync(path.join(dir, 'workspace.json')))
})
test('saves new versions and refuses a stale one', () => {
  assert.equal(store.putWorkspace(ws(2), 7, 'ann').ok, true)
  assert.equal(store.getWorkspace().rev, 8)
  const stale = store.putWorkspace(ws(3), 7, 'bob')
  assert.equal(stale.ok, false)
  assert.equal(stale.workspace.rev, 8)
  assert.throws(() => store.putWorkspace({ nope: 1 }, 8, 'x'), /Invalid/)
})
test('lists versions and restores an old one as the newest', () => {
  store.putWorkspace(ws(5), 8, 'ann')
  const list = store.listRevisions()
  assert.deepEqual(list.map((r) => r.rev), [9, 8, 7])
  assert.equal(list[0].deals, 5)
  let told = null
  const off = store.onWorkspaceChange((e) => (told = e))
  const out = store.restoreRevision(8, 'boss')
  off()
  assert.equal(out.rev, 10)
  assert.equal(store.getWorkspace().data.deals.length, 2)
  assert.equal(store.listRevisions()[0].note, 'Restored version 8')
  assert.equal(told.rev, 10)
  assert.equal(told.client, '') // every browser takes it
  assert.throws(() => store.restoreRevision(999, 'boss'), /no longer kept/)
})
test('a restore point is named and kept', () => {
  const r = store.markRestorePoint('Before the import', 'boss')
  assert.equal(r.rev, 10)
  assert.equal(store.listRevisions()[0].note, 'Before the import')
})
test('the history survives a restart', async () => {
  const again = await import(`../server/store.js?again`)
  assert.equal(again.getWorkspace().rev, 10)
})
test('thinning keeps recent, hourly, daily and named versions', () => {
  const now = Date.UTC(2027, 0, 20, 12, 0)
  const rows = []
  for (let i = 0; i < 200; i++) rows.push({ rev: 1000 - i, at: now - i * 10 * 60_000, note: null }) // every 10 minutes, newest first
  rows.push({ rev: 5, at: now - 100 * 86_400_000, note: null }, { rev: 4, at: now - 100 * 86_400_000, note: 'Named' })
  const keep = store.keepList(rows, now)
  assert.ok(keep.has(1000) && keep.has(981)) // the newest 20
  assert.ok(keep.size < 60) // 200 versions thinned down
  assert.ok(keep.has(4)) // named: kept for ever
  assert.ok(!keep.has(5)) // older than 90 days and unnamed
})
