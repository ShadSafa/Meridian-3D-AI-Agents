import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { buildMap } from '../scripts/pipeline-map.mjs'

// docs/PIPELINE-MAP.md is generated from the Standards pack. If this fails, run `npm run map` and commit the file.
test('docs/PIPELINE-MAP.md is up to date with the Standards pack', () => {
  const pack = JSON.parse(fs.readFileSync(new URL('../src/packs/standards.json', import.meta.url), 'utf8'))
  const file = fs.readFileSync(new URL('../docs/PIPELINE-MAP.md', import.meta.url), 'utf8')
  assert.equal(file.trim(), buildMap(pack).trim(), 'Pipeline map is out of date: run `npm run map`')
})
