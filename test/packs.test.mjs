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
    assert.ok(pack.stages.filter((s) => s.kind === 'lost').length >= 1)
    assert.equal(new Set(pack.stages.map((s) => s.id)).size, pack.stages.length)
    for (const s of open) assert.ok(s.job?.prompt && s.job?.fallback, `${s.id} needs a job`)
    for (const s of pack.stages) if (s.email) assert.ok(s.email.subject && s.email.body, `${s.id} email needs a subject and body`)
    assert.ok(pack.roster.length >= 9 && pack.roster.length <= 19)
    assert.equal(new Set(pack.roster.map((r) => r.id)).size, pack.roster.length)
    for (const r of pack.roster) assert.ok(hairs.includes(r.hair), `${r.name} hair`)
    assert.ok(pack.companies.length >= 5 && pack.titles.length >= 5)
  })
}

// Packs with several pipelines: stage ids are unique across all of them, every pipeline can be finished,
// and the people and stages it names exist.
for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  const pack = JSON.parse(readFileSync(new URL(file, dir), 'utf8'))
  if (!pack.pipelines) continue
  test(`pack ${file}: pipelines`, () => {
    const names = new Set(pack.roster.map((r) => r.name))
    const all = [...pack.stages, ...pack.pipelines.flatMap((p) => p.stages)]
    assert.equal(new Set(all.map((s) => s.id)).size, all.length, 'stage ids must be unique across pipelines')
    assert.equal(new Set(pack.pipelines.map((p) => p.id)).size, pack.pipelines.length)
    for (const p of [{ ...pack.pipeline, stages: pack.stages }, ...pack.pipelines]) {
      assert.ok(p.stages.filter((s) => s.kind === 'open').length >= 2, `${p.id} needs open stages`)
      assert.equal(p.stages.filter((s) => s.kind === 'won').length, 1, `${p.id} needs one won stage`)
      assert.ok(p.stages.filter((s) => s.kind === 'lost').length >= 1, `${p.id} needs a lost stage`)
      for (const s of p.stages.filter((x) => x.kind === 'open' && !x.waits)) assert.ok(s.job?.prompt && s.job?.fallback, `${s.id} needs a job`)
      for (const n of p.team ?? []) assert.ok(names.has(n), `${p.id}: ${n} is not on the roster`)
    }
    for (const s of all) {
      for (const n of s.by ?? []) assert.ok(names.has(n), `${s.id} by ${n}`)
      for (const o of [].concat(s.opens ?? [])) {
        assert.ok(all.some((x) => x.id === o.stage), `${s.id} opens a missing stage ${o.stage}`)
        for (const n of o.by ?? []) assert.ok(names.has(n), `${s.id} opens for ${n}`)
      }
      if (s.waits) assert.ok(all.some((x) => x.id === s.onParentWon) && all.some((x) => x.id === s.onParentLost), `${s.id} waits needs both targets`)
    }
  })
}
