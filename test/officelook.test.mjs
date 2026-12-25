import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_OFFICE, officeKey, officeOf, wallColors } from '../src/officeLook.js'

test('defaults fill in anything missing or unknown', () => {
  assert.deepEqual(officeOf({}), DEFAULT_OFFICE)
  const o = officeOf({ office: { floor: 'lava', wall: 'sage', decor: { rugs: true } } })
  assert.equal(o.floor, 'wood')
  assert.equal(o.wall, 'sage')
  assert.deepEqual(o.decor, { rugs: true, posters: false, plants: false })
})
test('the key changes with every choice', () => {
  const a = officeKey(officeOf({}))
  assert.notEqual(a, officeKey(officeOf({ office: { light: 'night' } })))
  assert.notEqual(a, officeKey(officeOf({ office: { decor: { plants: true } } })))
  assert.equal(wallColors('nope').wall, wallColors('warm').wall)
})
