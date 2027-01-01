import test from 'node:test'
import assert from 'node:assert/strict'
import { CHANNELS, DEFAULT_SOUND, RECIPES } from '../src/audio/recipes.js'

test('sounds are off by default and ambience is opt-in', () => {
  assert.equal(DEFAULT_SOUND.on, false)
  assert.equal(DEFAULT_SOUND.ambience, false)
})
test('every recipe has a channel and steps the audio engine can play', () => {
  for (const [name, r] of Object.entries(RECIPES)) {
    assert.ok(CHANNELS.includes(r.channel), `${name} channel`)
    assert.ok(r.steps.length > 0, name)
    for (const s of r.steps) {
      assert.ok(s.d > 0 && s.d < 1.5 && s.t >= 0 && s.g > 0 && s.g <= 1, `${name} timing and loudness`)
      if (s.peak) assert.ok(s.peak > 0.1 && s.peak < 0.9, `${name} swell peak`)
      if (s.noise) assert.ok(s.from > 0 && s.to > 0, `${name} noise band`)
      else assert.ok([].concat(s.f).every((f) => f > 20 && f < 12000), `${name} pitch`)
    }
  }
})
test('the sounds the app asks for exist', () => {
  for (const n of ['approval', 'win', 'approved', 'rejected', 'file', 'pop', 'blip', 'whoosh', 'whooshBack', 'click', 'key']) assert.ok(RECIPES[n], n)
})
