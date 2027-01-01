import { Vector3 } from 'three'
import { playSfx } from '../audio/sfx'
import { positions } from './nav'

// Straight on and centred: the whole office, facing forward, every time the page opens.
const FACTORY = [0, 12, 20.5, 0, -0.5, 0.3]
const KEY = 'meridian.homeView'
// The default view: the one the user saved with "Save view", else the factory view.
const homeView = () => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (Array.isArray(v) && v.length === 6 && v.every(Number.isFinite)) return v
  } catch {
    /* fall back to the factory view */
  }
  return FACTORY
}
let controls = null
// The views to return to after zooming in on a rep.
let saved = null
// The wall with the calendar and the AI workforce screen: its centre, and the size to fit (frames included).
const WALLS = {
  calendar: { x: 7.225, y: 2.75, z: -6, w: 5.25, h: 2.2, lift: 0.6 },
  // The revenue chart on the back wall, outside the glass office: nothing in the way, so no lift.
  chart: { x: -3.2, y: 2.7, z: -6, w: 7.3, h: 3.8, lift: 0.25 },
}
let onWall = false // which one is zoomed on: 'calendar', 'chart' or false
let wallTouched = false
const view = () => [...controls.getPosition(new Vector3()).toArray(), ...controls.getTarget(new Vector3()).toArray()]

export const cameraApi = {
  attach(c) {
    controls = c
    saved = null
    c?.setLookAt(...homeView(), false)
  },
  // The page always opens on the centred view, so nothing is remembered between visits.
  remember() {},
  home() {
    saved = null
    onWall = false
    controls?.setLookAt(...homeView(), true)
  },
  // Keep what the camera shows now as the view the office opens on (and Reset returns to).
  saveHome() {
    if (!controls) return false
    try {
      localStorage.setItem(KEY, JSON.stringify(view().map((n) => Math.round(n * 1000) / 1000)))
      return true
    } catch {
      return false
    }
  },
  // Back to the built-in centred view.
  clearHome() {
    try {
      localStorage.removeItem(KEY)
    } catch {
      /* nothing saved */
    }
    controls?.setLookAt(...FACTORY, true)
  },
  focus(id) {
    const p = positions[id]
    if (!p || !controls) return
    onWall = false
    if (!saved) saved = view()
    controls.setLookAt(p.x + 1.5, 2.3, p.z + 3, p.x, 0.95, p.z, true)
  },
  // Straight on to the calendar and the screen beside it, so both are centred and square to the camera.
  focusWall(which = 'calendar') {
    if (!controls) return
    const w = WALLS[which]
    playSfx('whoosh')
    if (!saved) saved = view()
    onWall = which
    const cam = controls.camera
    const t = Math.tan((cam.fov * Math.PI) / 360)
    const dist = Math.max((w.h * 1.2) / 2 / t, (w.w * 1.1) / 2 / (t * (cam.aspect || 1.6)))
    // A little above the glass wall's top rail, which would otherwise cut across the bottom of the screens.
    controls.setLookAt(w.x, w.y + w.lift, w.z + dist, w.x, w.y, w.z, true)
  },
  wallFocused: () => onWall,
  // A click that landed on the calendar or the screen: it is not a click outside them.
  touchWall() {
    wallTouched = true
  },
  // A click anywhere else, while zoomed in on the wall: zoom back out.
  clickAway(dragged = false) {
    const inside = wallTouched
    wallTouched = false
    if (onWall && !inside && !dragged) cameraApi.unfocus()
  },
  // One click of the on-screen zoom buttons: a quarter of the current distance.
  zoom(direction) {
    if (controls) controls.dolly(direction * controls.distance * 0.25, true)
  },
  // Smoothly zoom back out to where the camera was before focus().
  unfocus() {
    if (!controls) return
    const view = saved ?? homeView()
    if (onWall) playSfx('whooshBack')
    saved = null
    onWall = false
    controls.setLookAt(...view, true)
  },
}
