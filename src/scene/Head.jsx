import { useLayoutEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { HEAD } from '../data/team'
import { getState, openAgentMenu, setState, useStore } from '../store'
import { SpeechBody } from './Character'
import Chibi from './Chibi'
import { dampAngle, headRoute, headSeat, HEAD_SEAT, meetingSeat, positions, walking } from './nav'
import { applyPose, blink } from './poses'
import { useLabelReady } from './useLabelReady'

const SPEED = 2.2

// Neon, the AI head of sales. Works from the glass office, chairs meetings,
// and briefs reps who are sent to the office.
export default function Head() {
  const group = useRef()
  const rig = useRef(null)
  const nav = useRef(null)
  const bubble = useStore((s) => s.head.bubble)
  const busy = useStore((s) => s.head.busy)
  const labelReady = useLabelReady()

  useLayoutEffect(() => {
    group.current.position.set(headSeat.x, 0, headSeat.z)
    positions[HEAD.id] = group.current.position
    nav.current = { at: 'office', path: [], yaw: 0 }
    return () => delete positions[HEAD.id]
  }, [])

  useFrame((state, delta) => {
    const g = group.current
    const n = nav.current
    const dt = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime + 3.3
    const s = getState()
    const goal = s.meeting ? 'meeting' : 'office'
    if (!n.path.length && goal !== n.at) {
      n.path = headRoute(n.at, goal)
      n.at = goal
      walking.add(HEAD.id)
    }

    let pose
    if (n.path.length) {
      const wp = n.path[0]
      const dx = wp.x - g.position.x
      const dz = wp.z - g.position.z
      const dist = Math.hypot(dx, dz)
      if (dist > 0.01) n.yaw = Math.atan2(dx, dz)
      if (dist <= SPEED * dt) {
        g.position.set(wp.x, 0, wp.z)
        n.path.shift()
        if (!n.path.length) walking.delete(HEAD.id)
      } else {
        g.position.x += (dx / dist) * SPEED * dt
        g.position.z += (dz / dist) * SPEED * dt
      }
      pose = 'walk'
    } else if (n.at === 'meeting') {
      n.yaw = meetingSeat(HEAD_SEAT).yaw
      pose = s.head.bubble ? 'meetingTalk' : 'meeting'
    } else {
      // Face a rep who came to the office, otherwise the screen.
      const visitor = s.members.find((m) => m.visiting && positions[m.id] && !walking.has(m.id))
      const p = visitor && positions[visitor.id]
      n.yaw = p ? Math.atan2(p.x - g.position.x, p.z - g.position.z) * 0.6 : 0
      pose = s.head.bubble ? 'talk' : 'type'
    }
    g.rotation.y = dampAngle(g.rotation.y, n.yaw, 8, dt)
    applyPose(rig.current, pose, t, dt)
    blink(rig.current, t)
  })

  return (
    <group
      ref={group}
      onClick={(e) => {
        e.stopPropagation()
        setState({ novaOpen: true })
      }}
      onContextMenu={(e) => {
        e.stopPropagation()
        if (e.delta > 6) return // a right-drag pan, not a click
        e.nativeEvent.preventDefault()
        openAgentMenu({ x: e.nativeEvent.clientX, y: e.nativeEvent.clientY, kind: 'head', id: HEAD.id })
      }}
      onPointerOver={(e) => {
        e.stopPropagation()
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        document.body.style.cursor = ''
      }}
    >
      <Chibi look={HEAD.look} ref={rig} scale={1.08} />
      {labelReady && (
        <Html position={[0, bubble ? 2.15 : 1.9, 0]} center zIndexRange={bubble ? [14, 0] : [10, 0]} style={{ pointerEvents: 'none' }}>
          {bubble ? (
            <SpeechBody text={bubble} who={`${HEAD.name} · AI Head`} />
          ) : (
            <div className="tag head">
              <i />
              <b>{HEAD.name}</b>
              <span>{busy ? 'Thinking…' : 'AI Head'}</span>
            </div>
          )}
        </Html>
      )}
    </group>
  )
}
