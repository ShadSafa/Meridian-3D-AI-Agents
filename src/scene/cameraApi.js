import { Vector3 } from 'three'
import { LAYOUT } from '../data/team'
import { positions } from './nav'

// Straight on and centred: the whole office, facing forward, every time the page opens.
const HOME = [0, 12, 20.5, 0, -0.5, 0.3]
const M = LAYOUT.meeting
let controls = null
// The views to return to after zooming in on a rep or after a meeting.
let saved = null
let beforeMeeting = null
const view = () => [...controls.getPosition(new Vector3()).toArray(), ...controls.getTarget(new Vector3()).toArray()]

export const cameraApi = {
  attach(c) {
    controls = c
    saved = null
    beforeMeeting = null
    c?.setLookAt(...HOME, false)
  },
  // The page always opens on the centred view, so nothing is remembered between visits.
  remember() {},
  home() {
    saved = null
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
