import { Vector3 } from 'three'
import { STORAGE_KEY } from '../config'
import { LAYOUT } from '../data/team'
import { positions } from './nav'

const HOME = [5.8, 10.4, 13.6, 0.6, -0.2, 0.6]
const M = LAYOUT.meeting
let controls = null
// The views to return to after zooming in on a rep or after a meeting.
let saved = null
let beforeMeeting = null
// The view you left the camera in is remembered across refreshes (per browser).
// Zooming on a rep or a meeting is temporary and never saved.
const VIEW_KEY = () => `${STORAGE_KEY}:view`
const stored = () => {
  try {
    const v = JSON.parse(localStorage.getItem(VIEW_KEY()))
    return Array.isArray(v) && v.length === 6 && v.every(Number.isFinite) ? v : null
  } catch {
    return null
  }
}
const view = () => [...controls.getPosition(new Vector3()).toArray(), ...controls.getTarget(new Vector3()).toArray()]

export const cameraApi = {
  attach(c) {
    controls = c
    saved = null
    beforeMeeting = null
    c?.setLookAt(...(stored() ?? HOME), false)
  },
  // Called when the camera comes to rest: keep a free view for the next visit.
  remember() {
    if (!controls || saved || beforeMeeting) return
    try {
      localStorage.setItem(VIEW_KEY(), JSON.stringify(view().map((n) => Math.round(n * 1000) / 1000)))
    } catch {
      // Storage full or blocked: the default view is used next time.
    }
  },
  home() {
    saved = null
    try {
      localStorage.removeItem(VIEW_KEY())
    } catch {
      // Nothing saved to forget.
    }
    controls?.setLookAt(...HOME, true)
  },
  // Frame the meeting table, remembering the view to come back to afterwards.
  meeting() {
    if (!controls) return
    beforeMeeting ??= saved ?? view()
    saved = null
    controls.setLookAt(M.x - 2, 8.6, M.z + 9.2, M.x, 0.7, M.z, true)
  },
  leaveMeeting() {
    if (!controls) return
    const back = beforeMeeting ?? HOME
    beforeMeeting = null
    controls.setLookAt(...back, true)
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
    const view = saved ?? HOME
    saved = null
    controls.setLookAt(...view, true)
  },
}
