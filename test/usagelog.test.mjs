import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'usagelog-'))
const usage = await import('../server/usage.js')

test('every call is logged with when, who, task, activity and cost, newest first', () => {
  usage.resetUsage()
  usage.setPrices({ 'test-model': { in: 3, out: 15 } }, 0)
  const meta = usage.cleanMeta({ agent: 'rep', job: 'deal', who: 'Nour', task: 'Hardees: Supervisor course', activity: 'Qualifying the enquiry' })
  usage.record({ ...meta, model: 'test-model', input: 1000, output: 100 }, 1000)
  usage.record({ ...meta, model: 'test-model', failed: true, error: 'boom' }, 2000)
  usage.record({ agent: 'coach', who: 'Compass', model: 'unknown-model', input: 5, output: 5 }, 3000)
  const log = usage.callLog()
  assert.equal(log.length, 3)
  assert.deepEqual(log.map((c) => c.at), [3000, 2000, 1000])
  const first = log[2]
  assert.equal(first.who, 'Nour')
  assert.equal(first.task, 'Hardees: Supervisor course')
  assert.equal(first.activity, 'Qualifying the enquiry')
  assert.ok(Math.abs(first.cost - 0.0045) < 1e-9)
  assert.equal(log[1].failed, true)
  assert.equal(log[1].cost, 0)
  assert.equal(log[0].cost, null)
})

test('the log is saved to disk and keeps only the latest entries', () => {
  usage.resetUsage()
  usage.setPrices({ m: { in: 1, out: 1 } }, 0)
  for (let i = 0; i < usage.LOG_MAX + 250; i++) usage.record({ model: 'm', who: 'x', input: 1, output: 1 }, i)
  assert.equal(usage.callLog(usage.LOG_MAX).length, usage.LOG_MAX)
  usage.flush()
  const saved = JSON.parse(fs.readFileSync(path.join(process.env.DATA_DIR, 'usage-log.json'), 'utf8'))
  assert.ok(saved.length <= usage.LOG_MAX + 200)
  assert.equal(saved.at(-1).at, usage.LOG_MAX + 249)
})
