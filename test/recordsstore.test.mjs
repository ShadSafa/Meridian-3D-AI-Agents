import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mhq-rec-'))
fs.writeFileSync(path.join(process.env.DATA_DIR, 'workspace.json'), JSON.stringify({ rev: 4, updatedAt: 1, updatedBy: 'x', data: { members: [{ id: 'm1' }], deals: [{ id: 1, stage: 'Lead' }], settings: {} } }))
const store = await import('../server/store.js')

test('an existing workspace.json is imported into the record tables', () => {
  assert.equal(store.records.get('deal', 1).data.stage, 'Lead')
  assert.equal(store.getWorkspace().rev, 4)
})

test('saving the whole workspace updates the records', () => {
  const ws = store.getWorkspace()
  const data = { ...ws.data, deals: [{ id: 1, stage: 'Won' }, { id: 2, stage: 'Lead' }] }
  assert.ok(store.putWorkspace(data, ws.rev, 'Nour').ok)
  assert.equal(store.records.get('deal', 1).data.stage, 'Won')
  assert.equal(store.records.get('deal', 2).rev, 1)
})

test('a record edit becomes the next workspace version', () => {
  const before = store.getWorkspace().rev
  const out = store.applyRecordChanges([{ kind: 'deal', id: '2', baseRev: 1, set: { stage: 'Lost' } }], 'Hady', 'c1')
  assert.ok(out.results[0].ok)
  assert.equal(out.rev, before + 1)
  assert.equal(store.getWorkspace().data.deals.find((d) => d.id === 2).stage, 'Lost')
  // an edit that changes nothing does not create a version
  store.applyRecordChanges([{ kind: 'deal', id: '2', baseRev: 2, set: { stage: 'Lost' } }], 'Hady')
  assert.equal(store.getWorkspace().rev, before + 1)
})

test.after(() => fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true }))
