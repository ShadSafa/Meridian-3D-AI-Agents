import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CHARCOAL, useAccent } from './materials'
import { wallText } from './textures'

export function AccentBar({ position, size, color }) {
  const accent = useAccent()
  return (
    <mesh position={position}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color ?? accent} roughness={0.4} />
    </mesh>
  )
}

export function WallText({ text, color, position, rotation, width, height = width / 4, size, weight, letterSpacing }) {
  const texture = useMemo(() => wallText(text, { color, size, weight, letterSpacing }), [text, color, size, weight, letterSpacing])
  useEffect(() => () => texture.dispose(), [texture])
  return (
    <mesh position={position} rotation={rotation}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} />
    </mesh>
  )
}

export function Chair({ position, yaw = 0, color, scale = 1 }) {
  return (
    <group position={position} rotation-y={yaw} scale={scale}>
      <mesh position={[0, 0.27, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.46, 0.06, 0.44]} />
        <meshStandardMaterial color={CHARCOAL} roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.56, -0.23]} castShadow>
        <boxGeometry args={[0.46, 0.5, 0.06]} />
        <meshStandardMaterial color={CHARCOAL} roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.56, -0.262]}>
        <boxGeometry args={[0.32, 0.36, 0.004]} />
        <meshStandardMaterial color={color} roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.14, 0]}>
        <cylinderGeometry args={[0.03, 0.03, 0.22, 10]} />
        <meshStandardMaterial color="#a8a8b0" metalness={0.8} roughness={0.25} />
      </mesh>
      <mesh position={[0, 0.025, 0]} castShadow>
        <cylinderGeometry args={[0.24, 0.26, 0.03, 20]} />
        <meshStandardMaterial color="#3a3a40" roughness={0.5} />
      </mesh>
    </group>
  )
}

export function Plant({ position, scale = 1 }) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.25, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.28, 0.21, 0.5, 24]} />
        <meshStandardMaterial color="#ffffff" roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.06, 0]}>
        <cylinderGeometry args={[0.215, 0.212, 0.04, 24]} />
        <meshStandardMaterial color={CHARCOAL} roughness={0.5} />
      </mesh>
      {[
        [0, 0.78, 0, 0.3],
        [0.18, 0.66, 0.08, 0.22],
        [-0.17, 0.68, -0.05, 0.22],
        [0.04, 1.02, -0.06, 0.2],
        [-0.06, 0.9, 0.16, 0.18],
      ].map(([x, y, z, r], i) => (
        <mesh key={i} position={[x, y, z]}>
          <icosahedronGeometry args={[r, 1]} />
          <meshStandardMaterial color={i % 2 ? '#5fb36b' : '#3f9a55'} roughness={0.7} flatShading />
        </mesh>
      ))}
    </group>
  )
}

// A small personal item on the left corner of a desk.
function DeskItem({ kind, color }) {
  if (kind === 'plant')
    return (
      <>
        <mesh position={[0, 0.05, 0]}>
          <cylinderGeometry args={[0.05, 0.04, 0.1, 14]} />
          <meshStandardMaterial color="#ffffff" roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.14, 0]}>
          <icosahedronGeometry args={[0.07, 1]} />
          <meshStandardMaterial color="#3f9a55" roughness={0.7} flatShading />
        </mesh>
      </>
    )
  if (kind === 'mug')
    return (
      <>
        <mesh position={[0, 0.05, 0]}>
          <cylinderGeometry args={[0.04, 0.04, 0.1, 16]} />
          <meshStandardMaterial color={color} roughness={0.4} />
        </mesh>
        <mesh position={[0.05, 0.05, 0]} rotation-x={Math.PI / 2}>
          <torusGeometry args={[0.025, 0.007, 6, 12]} />
          <meshStandardMaterial color={color} roughness={0.4} />
        </mesh>
      </>
    )
  if (kind === 'frame')
    return (
      <group rotation-y={0.4}>
        <mesh position={[0, 0.07, 0]}>
          <boxGeometry args={[0.15, 0.12, 0.015]} />
          <meshStandardMaterial color="#2A2A2E" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.07, 0.009]}>
          <planeGeometry args={[0.12, 0.09]} />
          <meshStandardMaterial color={color} roughness={0.8} />
        </mesh>
      </group>
    )
  if (kind === 'flag')
    return (
      <>
        <mesh position={[0, 0.1, 0]}>
          <cylinderGeometry args={[0.004, 0.004, 0.2, 6]} />
          <meshStandardMaterial color="#2A2A2E" />
        </mesh>
        <mesh position={[0.05, 0.17, 0]}>
          <boxGeometry args={[0.1, 0.06, 0.004]} />
          <meshStandardMaterial color={color} roughness={0.7} />
        </mesh>
      </>
    )
  if (kind === 'headphones')
    return (
      <>
        <mesh position={[0, 0.07, 0]}>
          <torusGeometry args={[0.055, 0.008, 8, 20, Math.PI]} />
          <meshStandardMaterial color="#23263a" roughness={0.4} />
        </mesh>
        {[-1, 1].map((x) => (
          <mesh key={x} position={[x * 0.055, 0.07, 0]} rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[0.03, 0.03, 0.025, 14]} />
            <meshStandardMaterial color={color} roughness={0.4} />
          </mesh>
        ))}
      </>
    )
  return null
}

export function Desk({ position, color, variant, item }) {
  return (
    <group position={position}>
      {item && (
        <group position={[-0.58, 0.55, 0.12]}>
          <DeskItem kind={item} color={color} />
        </group>
      )}
      <mesh position={[0, 0.525, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.5, 0.05, 0.7]} />
        <meshStandardMaterial color="#ffffff" roughness={0.3} />
      </mesh>
      {[-0.7, 0.7].map((x) => (
        <mesh key={x} position={[x, 0.25, 0]} castShadow>
          <boxGeometry args={[0.05, 0.5, 0.62]} />
          <meshStandardMaterial color="#d9d9de" roughness={0.4} />
        </mesh>
      ))}
      <mesh position={[0, 0.3, 0.3]} castShadow>
        <boxGeometry args={[1.36, 0.36, 0.03]} />
        <meshStandardMaterial color="#f1f1f3" roughness={0.45} />
      </mesh>

      <group position={[0, 0.55, -0.06]}>
        <mesh position={[0, 0.011, 0]}>
          <boxGeometry args={[0.44, 0.022, 0.3]} />
          <meshStandardMaterial color="#cfd0d6" metalness={0.6} roughness={0.3} />
        </mesh>
        <group position={[0, 0.02, 0.15]} rotation-x={0.26}>
          <mesh position={[0, 0.145, 0]}>
            <boxGeometry args={[0.44, 0.29, 0.014]} />
            <meshStandardMaterial color="#d6d7dc" metalness={0.6} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.145, -0.008]} rotation-y={Math.PI}>
            <planeGeometry args={[0.4, 0.25]} />
            <meshBasicMaterial color="#e9eef5" />
          </mesh>
          <mesh position={[0, 0.15, 0.008]}>
            <circleGeometry args={[0.032, 24]} />
            <meshStandardMaterial color={color} roughness={0.4} />
          </mesh>
        </group>
      </group>

      {/* A notebook with a pen, and sticky notes on the panel */}
      <group position={[0.3, 0.55, -0.2]} rotation-y={0.12 + (variant % 3) * 0.1}>
        <mesh position={[0, 0.008, 0]}>
          <boxGeometry args={[0.15, 0.016, 0.2]} />
          <meshStandardMaterial color={variant % 2 ? '#2d3346' : '#f4efe4'} roughness={0.7} />
        </mesh>
        <mesh position={[0.07, 0.02, 0]} rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[0.005, 0.005, 0.14, 8]} />
          <meshStandardMaterial color={color} roughness={0.4} />
        </mesh>
      </group>
      {[0, 1, 2].map((i) => (
        <mesh key={`sticky-${i}`} position={[-0.45 + ((variant + i * 2) % 5) * 0.22, 0.41 + (i % 2) * 0.05, 0.283]} rotation-z={(i - 1) * 0.12}>
          <boxGeometry args={[0.05, 0.05, 0.004]} />
          <meshStandardMaterial color={['#ffe066', '#ff9ecd', '#8fe3c0'][(variant + i) % 3]} roughness={0.8} />
        </mesh>
      ))}
      <group position={[0.56, 0.55, 0.08]}>
        <mesh position={[0, 0.05, 0]}>
          <cylinderGeometry args={[0.045, 0.04, 0.1, 16]} />
          <meshStandardMaterial color="#ffffff" roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.06, 0]}>
          <cylinderGeometry args={[0.047, 0.047, 0.02, 16]} />
          <meshStandardMaterial color={color} />
        </mesh>
      </group>
      {variant % 2 === 0 ? (
        <Plant position={[-0.58, 0.55, 0.12]} scale={0.32} />
      ) : (
        <group position={[-0.56, 0.55, 0.1]}>
          {[0, 1, 2].map((i) => (
            <mesh key={i} position={[0, 0.012 + i * 0.026, 0]} rotation-y={i * 0.25}>
              <boxGeometry args={[0.22, 0.024, 0.16]} />
              <meshStandardMaterial color={['#ffffff', color, CHARCOAL][i]} roughness={0.5} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  )
}

// A four-seat sofa: one cushion per person, 0.8 apart (see SOFA_SEATS in nav.js).
export function Sofa({ position }) {
  const accent = useAccent()
  const body = <meshStandardMaterial color="#3a3a40" roughness={0.85} />
  return (
    <group position={position}>
      <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
        <boxGeometry args={[3.4, 0.3, 0.9]} />
        {body}
      </mesh>
      {[-1.2, -0.4, 0.4, 1.2].map((x) => (
        <mesh key={x} position={[x, 0.43, 0.05]} castShadow>
          <boxGeometry args={[0.78, 0.14, 0.78]} />
          <meshStandardMaterial color="#4a4a51" roughness={0.9} />
        </mesh>
      ))}
      <mesh position={[0, 0.66, -0.36]} castShadow>
        <boxGeometry args={[3.4, 0.62, 0.22]} />
        {body}
      </mesh>
      {[-1.76, 1.76].map((x) => (
        <mesh key={x} position={[x, 0.42, 0]} castShadow>
          <boxGeometry args={[0.18, 0.5, 0.9]} />
          {body}
        </mesh>
      ))}
      <mesh position={[1.45, 0.62, -0.16]} rotation={[0.2, 0.3, 0.1]} castShadow>
        <boxGeometry args={[0.36, 0.36, 0.1]} />
        <meshStandardMaterial color={accent} roughness={0.8} />
      </mesh>
      <mesh position={[-1.45, 0.62, -0.16]} rotation={[0.2, -0.2, -0.08]} castShadow>
        <boxGeometry args={[0.34, 0.34, 0.1]} />
        <meshStandardMaterial color="#f1f1f3" roughness={0.8} />
      </mesh>
    </group>
  )
}

export function CoffeeTable({ position }) {
  const accent = useAccent()
  return (
    <group position={position}>
      <mesh position={[0, 0.32, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.5, 0.5, 0.05, 32]} />
        <meshPhysicalMaterial color="#ffffff" roughness={0.15} clearcoat={1} />
      </mesh>
      <mesh position={[0, 0.16, 0]}>
        <cylinderGeometry args={[0.05, 0.12, 0.3, 12]} />
        <meshStandardMaterial color={CHARCOAL} roughness={0.4} />
      </mesh>
      <mesh position={[0.15, 0.4, 0.05]} castShadow>
        <cylinderGeometry args={[0.05, 0.045, 0.1, 16]} />
        <meshStandardMaterial color={accent} />
      </mesh>
    </group>
  )
}

export function WaterCooler({ position }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.45, 0]} castShadow>
        <boxGeometry args={[0.42, 0.9, 0.42]} />
        <meshStandardMaterial color="#ffffff" roughness={0.35} />
      </mesh>
      <mesh position={[0, 1.12, 0]} castShadow>
        <cylinderGeometry args={[0.18, 0.18, 0.44, 24]} />
        <meshPhysicalMaterial color="#cfe6f5" roughness={0.05} transparent opacity={0.8} />
      </mesh>
    </group>
  )
}

export function WallClock({ position, ink }) {
  const accent = useAccent()
  const hour = useRef()
  const minute = useRef()
  const second = useRef()
  useFrame(() => {
    const d = new Date()
    const s = d.getSeconds() + d.getMilliseconds() / 1000
    const m = d.getMinutes() + s / 60
    const h = (d.getHours() % 12) + m / 60
    second.current.rotation.z = -(s / 60) * Math.PI * 2
    minute.current.rotation.z = -(m / 60) * Math.PI * 2
    hour.current.rotation.z = -(h / 12) * Math.PI * 2
  })
  const hand = (ref, length, width, color, z) => (
    <group ref={ref} position-z={z}>
      <mesh position-y={length / 2 - 0.04}>
        <boxGeometry args={[width, length, 0.01]} />
        <meshStandardMaterial color={color} />
      </mesh>
    </group>
  )
  return (
    <group position={position}>
      <mesh>
        <circleGeometry args={[0.55, 48]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      <mesh>
        <torusGeometry args={[0.56, 0.03, 10, 64]} />
        <meshStandardMaterial color={ink} />
      </mesh>
      {Array.from({ length: 12 }, (_, i) => (
        <mesh key={i} position={[Math.sin((i / 12) * Math.PI * 2) * 0.46, Math.cos((i / 12) * Math.PI * 2) * 0.46, 0.005]} rotation-z={-(i / 12) * Math.PI * 2}>
          <boxGeometry args={[0.02, i % 3 ? 0.04 : 0.08, 0.01]} />
          <meshStandardMaterial color={CHARCOAL} />
        </mesh>
      ))}
      {hand(hour, 0.26, 0.035, CHARCOAL, 0.01)}
      {hand(minute, 0.38, 0.022, CHARCOAL, 0.02)}
      {hand(second, 0.42, 0.01, accent, 0.03)}
    </group>
  )
}

// A frosted glass partition with slim charcoal posts.
export function GlassWall({ from, to, height = 2.6 }) {
  const dx = to[0] - from[0]
  const dz = to[1] - from[1]
  const length = Math.hypot(dx, dz)
  const yaw = Math.atan2(dz, dx)
  return (
    <group position={[(from[0] + to[0]) / 2, 0, (from[1] + to[1]) / 2]} rotation-y={-yaw}>
      <mesh position-y={height / 2}>
        <boxGeometry args={[length, height, 0.04]} />
        <meshPhysicalMaterial color="#d3e6f7" roughness={0.04} clearcoat={1} transparent opacity={0.2} depthWrite={false} />
      </mesh>
      <mesh position-y={height}>
        <boxGeometry args={[length, 0.06, 0.08]} />
        <meshStandardMaterial color={CHARCOAL} roughness={0.4} />
      </mesh>
      <mesh position-y={0.03}>
        <boxGeometry args={[length, 0.06, 0.08]} />
        <meshStandardMaterial color={CHARCOAL} roughness={0.4} />
      </mesh>
      {[-length / 2, length / 2].map((x) => (
        <mesh key={x} position={[x, height / 2, 0]}>
          <boxGeometry args={[0.06, height, 0.08]} />
          <meshStandardMaterial color={CHARCOAL} roughness={0.4} />
        </mesh>
      ))}
    </group>
  )
}

export function PendantLamp({ position, drop = 1.5 }) {
  return (
    <group position={position}>
      <mesh position-y={drop / 2}>
        <cylinderGeometry args={[0.006, 0.006, drop, 6]} />
        <meshStandardMaterial color={CHARCOAL} />
      </mesh>
      <mesh rotation-x={Math.PI}>
        <coneGeometry args={[0.24, 0.22, 24, 1, true]} />
        <meshStandardMaterial color={CHARCOAL} roughness={0.4} side={2} />
      </mesh>
      <mesh position-y={-0.08}>
        <sphereGeometry args={[0.07, 16, 12]} />
        <meshBasicMaterial color="#fff4d6" />
      </mesh>
    </group>
  )
}

export function CoffeeStation({ position, rotation }) {
  const accent = useAccent()
  return (
    <group position={position} rotation-y={rotation}>
      <mesh position-y={0.45} castShadow receiveShadow>
        <boxGeometry args={[1.8, 0.9, 0.6]} />
        <meshStandardMaterial color="#ffffff" roughness={0.35} />
      </mesh>
      <mesh position-y={0.92}>
        <boxGeometry args={[1.84, 0.04, 0.64]} />
        <meshStandardMaterial color="#c9a27c" roughness={0.6} />
      </mesh>
      <group position={[-0.45, 0.94, 0]}>
        <mesh position-y={0.2} castShadow>
          <boxGeometry args={[0.36, 0.4, 0.34]} />
          <meshStandardMaterial color={CHARCOAL} roughness={0.35} metalness={0.3} />
        </mesh>
        <mesh position={[0, 0.25, 0.172]}>
          <circleGeometry args={[0.05, 20]} />
          <meshBasicMaterial color={accent} />
        </mesh>
      </group>
      {[0.1, 0.3, 0.5].map((x, i) => (
        <mesh key={x} position={[x, 0.99, 0.05 * i]}>
          <cylinderGeometry args={[0.045, 0.04, 0.1, 16]} />
          <meshStandardMaterial color={i === 1 ? accent : '#ffffff'} />
        </mesh>
      ))}
    </group>
  )
}

export function Bookshelf({ position, rotation = 0 }) {
  const books = ['#2A2A2E', '#c9a27c', '#ffffff', '#6b7280', '#e5e7eb', '#1F2A44']
  return (
    <group position={position} rotation-y={rotation}>
      <mesh position-y={1} castShadow receiveShadow>
        <boxGeometry args={[1.4, 2, 0.36]} />
        <meshStandardMaterial color="#f4f4f5" roughness={0.5} />
      </mesh>
      {[0.45, 1, 1.55].map((y, row) =>
        books.map((c, i) => (
          <mesh key={`${row}-${i}`} position={[-0.52 + i * 0.16 + (row % 2) * 0.05, y + 0.16, 0.075]} rotation-z={i === 4 ? 0.25 : 0}>
            <boxGeometry args={[0.11, 0.3 + ((i + row) % 3) * 0.04, 0.24]} />
            <meshStandardMaterial color={books[(i + row) % books.length]} roughness={0.7} />
          </mesh>
        )),
      )}
    </group>
  )
}

export function ExecDesk({ position, accent }) {
  return (
    <group position={position}>
      <mesh position-y={0.55} castShadow receiveShadow>
        <boxGeometry args={[2, 0.06, 0.75]} />
        <meshStandardMaterial color="#3a3a40" roughness={0.35} />
      </mesh>
      {[-0.95, 0.95].map((x) => (
        <mesh key={x} position={[x, 0.27, 0]} castShadow>
          <boxGeometry args={[0.06, 0.54, 0.7]} />
          <meshStandardMaterial color={CHARCOAL} roughness={0.4} />
        </mesh>
      ))}
      <mesh position={[0, 0.3, 0.33]}>
        <boxGeometry args={[1.86, 0.4, 0.03]} />
        <meshStandardMaterial color={CHARCOAL} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.48, 0.352]}>
        <boxGeometry args={[1.86, 0.02, 0.006]} />
        <meshStandardMaterial color={accent} />
      </mesh>
      <group position={[0.62, 0.58, -0.05]} rotation-y={-0.5}>
        <mesh position-y={0.26} castShadow>
          <boxGeometry args={[0.6, 0.36, 0.03]} />
          <meshStandardMaterial color="#1c1c1f" roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.26, -0.017]} rotation-y={Math.PI}>
          <planeGeometry args={[0.56, 0.32]} />
          <meshBasicMaterial color="#e9eef5" />
        </mesh>
        <mesh position-y={0.04}>
          <cylinderGeometry args={[0.03, 0.08, 0.1, 12]} />
          <meshStandardMaterial color={CHARCOAL} />
        </mesh>
      </group>
    </group>
  )
}
