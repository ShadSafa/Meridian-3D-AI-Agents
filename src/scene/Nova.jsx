import { PACK } from '../pack'
import { useLayoutEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { LAYOUT } from '../data/team'
import { getState, openAgentMenu, useStore } from '../store'
import { useAccent } from './materials'
import { dampAngle, positions } from './nav'
import { useLabelReady } from './useLabelReady'

const UP = new THREE.Vector3(0, 1, 0)
const goal = new THREE.Vector3()
const from = new THREE.Vector3()
const to = new THREE.Vector3()
const M = LAYOUT.meeting

const shell = <meshPhysicalMaterial color="#ffffff" roughness={0.18} clearcoat={1} clearcoatRoughness={0.08} />

// Nova, the floating AI coach. Patrols above the desks, flies to whoever it is
// coaching and projects a light beam on them, or hosts meetings at the table.
export default function Nova() {
  const accent = useAccent()
  const group = useRef()
  const ring = useRef()
  const eyes = useRef()
  const beam = useRef()
  const hands = useRef()
  const bubble = useStore((s) => s.nova.bubble)
  const labelReady = useLabelReady()
  const mode = useStore((s) => s.nova.mode)
  const target = useStore((s) => s.members.find((m) => m.id === s.nova.targetId))

  useLayoutEffect(() => {
    group.current.position.set(-2, 3, 0.2)
    positions.nova = group.current.position
  }, [])

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime
    const { nova } = getState()
    const g = group.current
    const p = nova.mode === 'guiding' ? positions[nova.targetId] : null

    if (p) goal.set(p.x + 0.75, 2.05, p.z + 0.65)
    else if (nova.mode === 'meeting') goal.set(M.x, 2.3, M.z)
    else goal.set(-3.2 + Math.sin(t * 0.19) * 5, 3.1, -0.4 + Math.sin(t * 0.38) * 2)
    const arrived = g.position.distanceTo(goal) < 0.35

    const k = 1 - Math.exp(-dt * 1.7)
    g.position.x += (goal.x - g.position.x) * k
    g.position.y += (goal.y + Math.sin(t * 2.2) * 0.08 - g.position.y) * k
    g.position.z += (goal.z - g.position.z) * k

    const look = p ?? (nova.mode === 'meeting' ? null : state.camera.position)
    const yaw = look ? Math.atan2(look.x - g.position.x, look.z - g.position.z) : t * 0.5
    g.rotation.y = dampAngle(g.rotation.y, yaw, 4, dt)

    ring.current.rotation.z += dt * 1.6
    ring.current.rotation.x = Math.PI / 2 + Math.sin(t * 0.9) * 0.25
    eyes.current.scale.y = t % 3.7 < 0.12 ? 0.15 : 1
    hands.current.position.y = Math.sin(t * 3) * 0.03

    const b = beam.current
    b.visible = Boolean(p && arrived)
    if (b.visible) {
      from.copy(g.position).y -= 0.45
      to.set(p.x, 1.25, p.z)
      const dir = from.sub(to)
      const length = dir.length()
      b.position.copy(to).addScaledVector(dir, 0.5)
      b.quaternion.setFromUnitVectors(UP, dir.normalize())
      b.scale.set(1, length, 1)
      b.material.opacity = 0.1 + Math.sin(t * 6) * 0.03
    }
  })

  return (
    <>
      <mesh ref={beam} visible={false}>
        <cylinderGeometry args={[0.05, 0.55, 1, 32, 1, true]} />
        <meshBasicMaterial color={accent} transparent opacity={0.12} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>

      <group
        ref={group}
        onContextMenu={(e) => {
          e.stopPropagation()
          if (e.delta > 6) return
          e.nativeEvent.preventDefault()
          openAgentMenu({ x: e.nativeEvent.clientX, y: e.nativeEvent.clientY, kind: 'coach', id: 'coach' })
        }}
      >
        <mesh castShadow>
          <sphereGeometry args={[0.34, 40, 28]} />
          {shell}
        </mesh>
        <mesh>
          <sphereGeometry args={[0.347, 40, 20, Math.PI / 2 - 0.85, 1.7, Math.PI / 2 - 0.42, 0.84]} />
          <meshStandardMaterial color="#0b1028" roughness={0.12} metalness={0.4} />
        </mesh>
        <group ref={eyes} position={[0, 0.03, 0]}>
          {[-1, 1].map((side) => (
            <mesh key={side} position={[side * 0.1, 0, 0.338]}>
              <capsuleGeometry args={[0.032, 0.05, 4, 10]} />
              <meshBasicMaterial color={accent} />
            </mesh>
          ))}
        </group>
        <mesh position={[0, -0.085, 0.335]} rotation-z={Math.PI}>
          <torusGeometry args={[0.045, 0.011, 8, 20, Math.PI]} />
          <meshBasicMaterial color={accent} />
        </mesh>
        {[-1, 1].map((side) => (
          <group key={side} position={[side * 0.335, 0, 0]} rotation-z={Math.PI / 2}>
            <mesh>
              <cylinderGeometry args={[0.085, 0.085, 0.07, 24]} />
              {shell}
            </mesh>
            <mesh position-y={side * -0.037}>
              <cylinderGeometry args={[0.055, 0.055, 0.01, 24]} />
              <meshBasicMaterial color={accent} />
            </mesh>
          </group>
        ))}
        <mesh position-y={0.42}>
          <cylinderGeometry args={[0.012, 0.012, 0.16, 8]} />
          <meshStandardMaterial color="#c4cad8" metalness={0.8} roughness={0.2} />
        </mesh>
        <mesh position-y={0.52}>
          <sphereGeometry args={[0.045, 16, 16]} />
          <meshBasicMaterial color={accent} />
        </mesh>
        <mesh ref={ring}>
          <torusGeometry args={[0.56, 0.012, 10, 80]} />
          <meshBasicMaterial color={accent} />
        </mesh>

        <mesh position-y={-0.42} scale={[1, 0.8, 1]} castShadow>
          <sphereGeometry args={[0.2, 28, 20]} />
          {shell}
        </mesh>
        <mesh position={[0, -0.4, 0.17]}>
          <circleGeometry args={[0.05, 20]} />
          <meshBasicMaterial color={accent} />
        </mesh>
        <group ref={hands}>
          {[-1, 1].map((side) => (
            <mesh key={side} position={[side * 0.33, -0.4, 0.05]} castShadow>
              <sphereGeometry args={[0.07, 16, 16]} />
              {shell}
            </mesh>
          ))}
        </group>
        <mesh position-y={-0.68} rotation-x={Math.PI}>
          <coneGeometry args={[0.1, 0.24, 20, 1, true]} />
          <meshBasicMaterial color={accent} transparent opacity={0.7} depthWrite={false} />
        </mesh>
        <pointLight position-y={-0.6} color={accent} intensity={1.2} distance={2.5} decay={1.5} />

        {labelReady && (
          <Html position={[0, 0.85, 0]} center zIndexRange={[15, 0]} style={{ pointerEvents: 'none' }}>
            {bubble ? (
              <div className="nova-bubble">
                <b>{mode === 'meeting' ? `${PACK.coach.name} · Team briefing` : `${PACK.coach.name} → ${target?.name ?? 'team'}`}</b>
                <p>{bubble}</p>
              </div>
            ) : (
              <div className="nova-tag">{mode === 'guiding' ? `Flying to ${target?.name ?? '…'}` : `${PACK.coach.name.toUpperCase()} · AI`}</div>
            )}
          </Html>
        )}
      </group>
    </>
  )
}
