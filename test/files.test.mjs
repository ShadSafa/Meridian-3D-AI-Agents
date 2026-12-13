import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mhq-'))
const { saveFile, readFile, removeFile, validId } = await import('../server/files.js')

test('ids are checked before they touch the disk', () => {
  assert.equal(validId('fmxm04hcfyhl3vu'), true)
  for (const bad of ['', '../x', 'a/b', '.hidden', 'ab', 'x'.repeat(80)]) assert.equal(validId(bad), false, bad)
})

test('files round-trip and can be removed', () => {
  saveFile('testfile01', Buffer.from('hello'))
  assert.equal(readFile('testfile01').toString(), 'hello')
  removeFile('testfile01')
  assert.equal(readFile('testfile01'), null)
})
