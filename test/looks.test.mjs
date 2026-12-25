import test from 'node:test'
import assert from 'node:assert/strict'
import { ACCESSORIES, BEARDS, DESK_ITEMS, EXTRAS, HAIR_STYLES, LOOK_PRESETS, OUTFITS, randomLook } from '../src/data/lookOptions.js'

const has = (list, k) => list.some(([key]) => key === k)

test('every preset uses options that exist', () => {
  for (const [name, p] of LOOK_PRESETS) {
    assert.ok(has(OUTFITS, p.outfit), `${name} outfit`)
    assert.ok(has(HAIR_STYLES, p.hair), `${name} hair`)
    assert.ok(has(BEARDS, p.beard ?? ''), `${name} beard`)
    assert.ok(!p.accessory || has(ACCESSORIES, p.accessory), `${name} accessory`)
    for (const e of p.extras ?? []) assert.ok(has(EXTRAS, e), `${name} extra ${e}`)
  }
})
test('a random look is always valid and never gives a hijab a beard', () => {
  for (let i = 0; i < 300; i++) {
    const l = randomLook()
    assert.ok(has(OUTFITS, l.outfit) && has(HAIR_STYLES, l.hair) && has(BEARDS, l.beard))
    assert.ok(!l.accessory || has(ACCESSORIES, l.accessory))
    if (l.hair === 'hijab') assert.equal(l.beard, '')
    for (const e of l.extras) assert.ok(has(EXTRAS, e))
  }
  assert.ok(has(DESK_ITEMS, ''))
})
