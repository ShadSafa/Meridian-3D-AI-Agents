import { Vector3 } from 'three'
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
    if (!saved) saved = view()
    controls.setLookAt(p.x + 1.5, 2.3, p.z + 3, p.x, 0.95, p.z, true)
  },
  // One click of the on-screen zoom buttons: a quarter of the current distance.
  zoom(direction) {
    if (controls) controls.dolly(direction * controls.distance * 0.25, true)
  },
  // Smoothly zoom back out to where the camera was before focus().
  unfocus() {
    if (!controls) return
    const view = saved ?? homeView()
    saved = null
    controls.setLookAt(...view, true)
  },
}
