import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { BoxGeometry, MathUtils } from 'three'
import { FLOOR_SEATS } from '../config'
import { LAYOUT } from '../data/team'
import { getState, useStore } from '../store'
import { Chair } from './Furniture'
import StaticBatch from './StaticBatch'
import { CHARCOAL, PALETTE, useAccent } from './materials'
import { HEAD_SEAT, MEETING_SEATS, meetingSeat } from './nav'

const M = LAYOUT.meeting
const TOP = 0.58
const R = M.tableRadius

// The meeting table, with a small live bar chart of everyone's sales on it.
export default function HoloTable() {
  const accent = useAccent()
  const roster = useStore((s) => s.members.slice(0, FLOOR_SEATS).map((m) => `${m.id}:${m.color}`).join(','))
  const seated = useMemo(() => (roster ? roster.split(',').map((r) => ({ id: r.split(':')[0], color: r.split(':')[1] })) : []), [roster])
  const spin = useRef()
  const bars = useRef([])
  const barGeometry = useMemo(() => new BoxGeometry(0.12, 1, 0.12).translate(0, 0.5, 0), [])

  useFrame((state, dt) => {
    spin.current.rotation.y += dt * 0.25
    const ms = getState().members.slice(0, FLOOR_SEATS)
    const max = Math.max(...ms.map((m) => m.target))
    bars.current.forEach((bar, i) => {
      if (!bar || !ms[i]) return
      bar.scale.y = MathUtils.damp(bar.scale.y, 0.06 + (ms[i].sales / max) * 0.75, 3, dt)
    })
  })

  return (
    <group position={[M.x, 0, M.z]}>
      <mesh rotation-x={-Math.PI / 2} position-y={0.004} receiveShadow>
        <circleGeometry args={[M.ringRadius + 0.4, 72]} />
        <meshStandardMaterial color={PALETTE.zone} roughness={0.95} />
      </mesh>

      <mesh position-y={0.03} castShadow>
        <cylinderGeometry args={[0.5, 0.6, 0.06, 32]} />
        <meshStandardMaterial color={CHARCOAL} roughness={0.4} />
      </mesh>
      <mesh position-y={0.3}>
        <cylinderGeometry args={[0.1, 0.12, 0.5, 20]} />
        <meshStandardMaterial color={CHARCOAL} roughness={0.4} />
      </mesh>
      <mesh position-y={TOP - 0.03} castShadow receiveShadow>
        <cylinderGeometry args={[R, R, 0.06, 64]} />
        <meshPhysicalMaterial color="#ffffff" roughness={0.18} clearcoat={1} clearcoatRoughness={0.15} />
      </mesh>
      <mesh position-y={TOP + 0.01}>
        <cylinderGeometry args={[0.62, 0.62, 0.02, 48]} />
        <meshStandardMaterial color="#f1f1f3" roughness={0.5} />
      </mesh>

      <group ref={spin} position-y={TOP + 0.02}>
        {seated.map((m, i) => {
          const a = (i / seated.length) * Math.PI * 2
          return (
            <mesh
              key={m.id}
              ref={(el) => {
                bars.current[i] = el
              }}
              geometry={barGeometry}
              position={[Math.sin(a) * 0.42, 0, Math.cos(a) * 0.42]}
              scale-y={0.01}
              castShadow
            >
              <meshStandardMaterial color={m.color} roughness={0.45} />
            </mesh>
          )
        })}
      </group>

      <StaticBatch key={`${roster}|${accent}`}>
      {Array.from({ length: MEETING_SEATS }, (_, i) => {
        const seat = meetingSeat(i)
        const color = i === HEAD_SEAT ? accent : (seated[i]?.color ?? '#d9d9de')
        return <Chair key={i} position={[seat.x - M.x, 0, seat.z - M.z]} yaw={seat.yaw} color={color} scale={i === HEAD_SEAT ? 1.12 : 1} />
      })}
      </StaticBatch>
    </group>
  )
}
