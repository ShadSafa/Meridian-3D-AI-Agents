import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { CameraControls } from '@react-three/drei'
import { Box3, Vector3 } from 'three'
import { useStore } from '../store'
import { cameraApi } from './cameraApi'

// camera-controls action codes (see CameraControls.ACTION).
const ACTION = { ROTATE: 1, SCREEN_PAN: 4, DOLLY: 16, TOUCH_ROTATE: 64, TOUCH_DOLLY_SCREEN_PAN: 8192 }
const BOUNDS = new Box3(new Vector3(-9.5, -1, -6), new Vector3(9.5, 3, 6))

const keys = new Set()
const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '')

// A strategy-game camera: drag to rotate, right-drag (or two fingers) to pan,
// scroll to zoom, WASD / arrow keys to move, Q / E to turn, + / - to zoom.
export default function CameraRig() {
  const ref = useRef()
  const selectedId = useStore((s) => s.selectedId)
  const gl = useThree((s) => s.gl)

  // Zoomed in on the wall, a click anywhere but the calendar or the screen zooms back out.
  useEffect(() => {
    const el = gl.domElement
    let from = null
    const down = (e) => (from = [e.clientX, e.clientY])
    const click = (e) => {
      const dragged = from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 6
      // The scene's own click handlers run first; this runs after them.
      setTimeout(() => (dragged ? cameraApi.clickAway(true) : cameraApi.clickAway()), 0)
    }
    el.addEventListener('pointerdown', down)
    el.addEventListener('click', click)
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('click', click)
    }
  }, [gl])

  useEffect(() => {
    const c = ref.current
    c.mouseButtons.left = ACTION.ROTATE
    c.mouseButtons.right = ACTION.SCREEN_PAN
    c.mouseButtons.middle = ACTION.DOLLY
    c.mouseButtons.wheel = ACTION.DOLLY
    c.touches.one = ACTION.TOUCH_ROTATE
    c.touches.two = ACTION.TOUCH_DOLLY_SCREEN_PAN
    c.setBoundary(BOUNDS)
    cameraApi.attach(c)
    c.addEventListener('sleep', cameraApi.remember)

    const down = (e) => {
      if (typing() || e.metaKey || e.ctrlKey) return
      const k = e.key.toLowerCase()
      if (['w', 'a', 's', 'd', 'q', 'e', '+', '=', '-', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        keys.add(k)
        if (k.startsWith('arrow')) e.preventDefault()
      }
    }
    const up = (e) => keys.delete(e.key.toLowerCase())
    const clear = () => keys.clear()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', clear)
    return () => {
      c.removeEventListener('sleep', cameraApi.remember)
      cameraApi.attach(null)
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', clear)
    }
  }, [])

  // Zoom in on the selected rep; zoom back out when the card is closed.
  const previous = useRef(null)
  useEffect(() => {
    if (selectedId) cameraApi.focus(selectedId)
    else if (previous.current) cameraApi.unfocus()
    previous.current = selectedId
  }, [selectedId])

  useFrame((_, delta) => {
    if (!keys.size) return
    const c = ref.current
    const dt = Math.min(delta, 0.05)
    const speed = (c.distance * 0.3 + 2) * dt
    const has = (...k) => k.some((x) => keys.has(x))
    if (has('w', 'arrowup')) c.forward(speed, false)
    if (has('s', 'arrowdown')) c.forward(-speed, false)
    if (has('a', 'arrowleft')) c.truck(-speed, 0, false)
    if (has('d', 'arrowright')) c.truck(speed, 0, false)
    if (has('q')) c.rotate(-1.1 * dt, 0, false)
    if (has('e')) c.rotate(1.1 * dt, 0, false)
    if (has('+', '=')) c.dolly(c.distance * 1.6 * dt, false)
    if (has('-')) c.dolly(-c.distance * 1.6 * dt, false)
  })

  return (
    <CameraControls
      ref={ref}
      makeDefault
      minDistance={5}
      maxDistance={30}
      minPolarAngle={0.35}
      maxPolarAngle={1.2}
      minAzimuthAngle={-1}
      maxAzimuthAngle={2}
      smoothTime={0.42}
      draggingSmoothTime={0.16}
      azimuthRotateSpeed={0.8}
      polarRotateSpeed={0.6}
      dollySpeed={1.2}
      truckSpeed={1.4}
      dollyToCursor
    />
  )
}
