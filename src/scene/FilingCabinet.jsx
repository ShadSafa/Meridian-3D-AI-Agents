import { useRef, useState } from 'react'
import { Html } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { MathUtils } from 'three'
import { getState, setState, useStore } from '../store'
import { useAccent } from './materials'
import { useLabelReady } from './useLabelReady'

// The filing cabinet: every document the reps make is filed here. It faces the same
// way as the sofa, towards the camera; click it to open the library of folders.
const DRAWERS = [0.35, 0.82, 1.29, 1.76]
const FILE_DRAWER = 1 // the drawer a rep opens to file a document

export default function FilingCabinet({ position, rotation = 0 }) {
  const accent = useAccent()
  const total = useStore((s) => s.deals.reduce((n, d) => n + (d.files?.length ?? 0), 0))
  const waiting = useStore((s) => s.deals.reduce((n, d) => n + (d.files ?? []).filter((f) => f.status === 'ready').length, 0))
  // A rep is standing at the cabinet filing something: a drawer slides open for them.
  const filing = useStore((s) => s.members.some((m) => m.atCabinet))
  const [hover, setHover] = useState(false)
  const labelReady = useLabelReady()
  const drawers = useRef([])
  const glow = useRef()

  useFrame((state, dt) => {
    const pulse = Math.max(0, 1 - (Date.now() - getState().cabinetPulse) / 3500)
    DRAWERS.forEach((_, i) => {
      const d = drawers.current[i]
      if (!d) return
      // The top drawer slides out on hover; a new filing nudges them in turn.
      const nudge = pulse > 0 ? Math.max(0, Math.sin(state.clock.elapsedTime * 7 - i * 1.2)) * 0.06 * pulse : 0
      const out = (hover && i === 0 ? 0.28 : 0) + (filing && i === FILE_DRAWER ? 0.5 : 0)
      d.position.z = MathUtils.damp(d.position.z, 0.355 + out + nudge, 6, dt)
    })
    if (glow.current) glow.current.emissiveIntensity = 0.15 + pulse * 1.2 + (hover ? 0.4 : 0)
  })

  return (
    <group
      position={position}
      rotation-y={rotation}
      onClick={(e) => {
        e.stopPropagation()
        if (e.delta > 6) return
        setState({ libraryOpen: true, libraryFolder: null })
      }}
      onPointerOver={(e) => {
        e.stopPropagation()
        setHover(true)
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        setHover(false)
        document.body.style.cursor = ''
      }}
    >
      {/* 20% wider than the original; the tag and click target stay on the outer group */}
      <group scale={[1.2, 1, 1]}>
      {/* body */}
      <mesh position={[0, 1.07, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.5, 2.14, 0.72]} />
        <meshStandardMaterial color="#9aa1ac" roughness={0.45} metalness={0.25} />
      </mesh>
      <mesh position={[0, 0.06, 0.02]} receiveShadow>
        <boxGeometry args={[1.56, 0.12, 0.78]} />
        <meshStandardMaterial color="#3a3a40" roughness={0.5} />
      </mesh>
      <mesh position={[0, 2.16, 0]} castShadow>
        <boxGeometry args={[1.58, 0.06, 0.8]} />
        <meshStandardMaterial color="#c9ced6" roughness={0.35} metalness={0.2} />
      </mesh>

      {/* drawers */}
      {DRAWERS.map((y, i) => (
        <group key={y} ref={(el) => (drawers.current[i] = el)} position={[0, y + 0.12, 0.355]}>
          <mesh castShadow>
            <boxGeometry args={[1.4, 0.43, 0.06]} />
            <meshStandardMaterial color="#d6dae1" roughness={0.4} metalness={0.15} />
          </mesh>
          <mesh position={[0, 0.07, 0.045]}>
            <boxGeometry args={[0.5, 0.05, 0.04]} />
            <meshStandardMaterial color="#2a2a2e" roughness={0.3} metalness={0.5} />
          </mesh>
          {/* the tray behind the front: only the part that slides out of the cabinet shows */}
          <mesh position={[0, -0.1, -0.33]}>
            <boxGeometry args={[1.34, 0.03, 0.62]} />
            <meshStandardMaterial color="#aeb4be" roughness={0.5} metalness={0.2} />
          </mesh>
          {[-0.67, 0.67].map((x) => (
            <mesh key={x} position={[x, 0.02, -0.33]}>
              <boxGeometry args={[0.03, 0.27, 0.62]} />
              <meshStandardMaterial color="#aeb4be" roughness={0.5} metalness={0.2} />
            </mesh>
          ))}
          {/* folders standing in the tray (hidden by the cabinet until the drawer is out) */}
          {['#F3C969', accent, '#8FB8DE', '#E8E4D8'].map((c, j) => (
            <mesh key={c} position={[-0.42 + j * 0.28, 0.03, -0.3 - j * 0.04]} rotation-x={-0.12}>
              <boxGeometry args={[0.24, 0.28, 0.02]} />
              <meshStandardMaterial color={c} roughness={0.7} />
            </mesh>
          ))}
          {/* label holder */}
          <mesh position={[0, -0.06, 0.04]}>
            <boxGeometry args={[0.42, 0.12, 0.012]} />
            <meshStandardMaterial ref={i === 0 ? glow : undefined} color="#ffffff" emissive={accent} emissiveIntensity={0.15} roughness={0.6} />
          </mesh>
          <mesh position={[-0.13, -0.06, 0.049]}>
            <boxGeometry args={[0.1, 0.08, 0.004]} />
            <meshStandardMaterial color={accent} roughness={0.5} />
          </mesh>
        </group>
      ))}
      </group>

      {labelReady && (
      <Html position={[0, 2.75, 0.2]} center zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
        <div className={`cabinet-tag${hover ? ' hover' : ''}`}>
          <b>Documents</b>
          <span>
            {total} filed{waiting > 0 ? ` · ${waiting} to review` : ''}
          </span>
          {waiting > 0 && <i />}
        </div>
      </Html>
      )}
    </group>
  )
}
