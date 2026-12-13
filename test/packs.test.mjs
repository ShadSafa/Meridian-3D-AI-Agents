// Checks every office pack has the structure the app relies on. Run with: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'

const dir = new URL('../src/packs/', import.meta.url)
const hairs = ['bob', 'curly', 'spiky', 'hijab', 'long', 'bun', 'short']

for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  const pack = JSON.parse(readFileSync(new URL(file, dir), 'utf8'))
  test(`pack ${file}`, () => {
    assert.equal(pack.id, file.replace('.json', ''))
    const open = pack.stages.filter((s) => s.kind === 'open')
    assert.ok(open.length >= 3)
    assert.equal(pack.stages.filter((s) => s.kind === 'won').length, 1)
    assert.equal(pack.stages.filter((s) => s.kind === 'lost').length, 1)
    assert.equal(new Set(pack.stages.map((s) => s.id)).size, pack.stages.length)
    for (const s of open) assert.ok(s.job?.prompt && s.job?.fallback, `${s.id} needs a job`)
    for (const s of pack.stages) assert.ok(s.email?.subject && s.email?.body, `${s.id} needs an email`)
    assert.ok(pack.roster.length >= 9 && pack.roster.length <= 16)
    assert.equal(new Set(pack.roster.map((r) => r.id)).size, pack.roster.length)
    for (const r of pack.roster) assert.ok(hairs.includes(r.hair), `${r.name} hair`)
    assert.ok(pack.companies.length >= 5 && pack.titles.length >= 5)
  })
}
