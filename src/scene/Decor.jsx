import * as THREE from 'three'
// Decor pieces and seasonal dressing for the office (see src/officeLook.js). Plain shapes, no assets.
import { LAYOUT } from '../data/team'
import { SwayingPlant } from './Ambient'
import { useAccent } from './materials'

const { w: W, d: D } = LAYOUT.floor
const H = LAYOUT.wallHeight
const { cabin } = LAYOUT

function Rug({ position, size, color, round }) {
  return (
    <mesh rotation-x={-Math.PI / 2} position={position} receiveShadow>
      {round ? <circleGeometry args={[size[0], 48]} /> : <planeGeometry args={size} />}
      <meshStandardMaterial color={color} roughness={1} />
    </mesh>
  )
}

function Poster({ position, size = [0.9, 1.2], art = 0, accent }) {
  const fills = [accent, '#2A2A2E', '#e9b949', '#ffffff']
  return (
    <group position={position}>
      <mesh position={[0, 0, -0.01]}>
        <boxGeometry args={[size[0] + 0.1, size[1] + 0.1, 0.04]} />
        <meshStandardMaterial color="#2A2A2E" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0, 0.025]}>
        <planeGeometry args={size} />
        <meshStandardMaterial color="#f7f4ee" roughness={0.9} />
      </mesh>
      <mesh position={[0, size[1] * 0.12, 0.03]}>
        <planeGeometry args={[size[0] * 0.7, size[1] * 0.42]} />
        <meshStandardMaterial color={fills[art % 3]} roughness={0.8} />
      </mesh>
      <mesh position={[-size[0] * 0.12, -size[1] * 0.3, 0.03]}>
        <planeGeometry args={[size[0] * 0.4, size[1] * 0.06]} />
        <meshStandardMaterial color="#2A2A2E" />
      </mesh>
      <mesh position={[-size[0] * 0.2, -size[1] * 0.4, 0.03]}>
        <planeGeometry args={[size[0] * 0.25, size[1] * 0.04]} />
        <meshStandardMaterial color="#9A9AA1" />
      </mesh>
    </group>
  )
}

// Rugs, framed posters and extra plants. The posters hang on the back wall, between the screen and the head's cabin.
export function DecorPieces({ decor }) {
  const accent = useAccent()
  return (
    <>
      {decor.rugs && (
        <>
          <Rug position={[cabin.desk.x, 0.006, cabin.desk.z + 1.5]} size={[3.6, 2.4]} color={accent} />
          <Rug position={[-7.4, 0.007, 4.9]} size={[1.9]} color="#ffffff" round />
        </>
      )}
      {decor.posters && [2.95, 3.85].map((x, i) => <Poster key={x} position={[x, 2.1, -D / 2 + 0.05]} size={[0.75, 1]} art={i} accent={accent} />)}
      {decor.plants && (
        <>
          <SwayingPlant position={[-9.3, 0, -2.2]} scale={0.95} seed={6} />
          <SwayingPlant position={[4.1, 0, 1.4]} scale={0.9} seed={7} />
          <SwayingPlant position={[9.4, 0, 0.6]} scale={1} seed={8} />
          <SwayingPlant position={[-0.2, 0, 5.9]} scale={0.9} seed={9} />
        </>
      )}
    </>
  )
}

// ---------------------------------------------------------------- seasons

function Lantern({ position, scale = 1 }) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.5, 0]}>
        <cylinderGeometry args={[0.01, 0.01, 1, 6]} />
        <meshStandardMaterial color="#2A2A2E" />
      </mesh>
      <mesh position={[0, 0.02, 0]}>
        <coneGeometry args={[0.2, 0.2, 6]} />
        <meshStandardMaterial color="#b8872e" metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh position={[0, -0.2, 0]}>
        <cylinderGeometry args={[0.15, 0.15, 0.32, 6]} />
        <meshStandardMaterial color="#ffcf70" emissive="#ffb030" emissiveIntensity={0.9} transparent opacity={0.85} />
      </mesh>
      <mesh position={[0, -0.4, 0]} rotation-x={Math.PI}>
        <coneGeometry args={[0.15, 0.12, 6]} />
        <meshStandardMaterial color="#b8872e" metalness={0.6} roughness={0.35} />
      </mesh>
    </group>
  )
}

function Bunting({ from, to, y, colors }) {
  const n = 12
  const sag = 0.3
  return (
    <group>
      {Array.from({ length: n }, (_, i) => {
        const t = (i + 0.5) / n
        const x = from[0] + (to[0] - from[0]) * t
        const z = from[1] + (to[1] - from[1]) * t
        const yy = y - Math.sin(t * Math.PI) * sag
        return (
          <mesh key={i} position={[x, yy - 0.12, z]} rotation={[0, Math.atan2(to[0] - from[0], to[1] - from[1]) + Math.PI / 2, Math.PI]}>
            <coneGeometry args={[0.17, 0.3, 3]} />
            <meshStandardMaterial color={colors[i % colors.length]} roughness={0.8} side={2} />
          </mesh>
        )
      })}
    </group>
  )
}

// A flat five-pointed star, glowing, facing the room.
const STAR_SHAPE = (() => {
  const sh = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.1 : 0.24
    const a = Math.PI / 2 + (i * Math.PI) / 5
    const x = Math.cos(a) * r
    const y = Math.sin(a) * r
    if (i === 0) sh.moveTo(x, y)
    else sh.lineTo(x, y)
  }
  sh.closePath()
  return sh
})()

function TreeStar({ position }) {
  return (
    <mesh position={position}>
      <extrudeGeometry args={[STAR_SHAPE, { depth: 0.06, bevelEnabled: false }]} />
      <meshStandardMaterial color="#ffd54a" emissive="#ffb300" emissiveIntensity={1} />
    </mesh>
  )
}

function Tree({ position }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.15, 0]}>
        <cylinderGeometry args={[0.08, 0.1, 0.3, 8]} />
        <meshStandardMaterial color="#6b4a30" />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[0, 0.55 + i * 0.5, 0]} castShadow>
          <coneGeometry args={[0.75 - i * 0.2, 0.8, 12]} />
          <meshStandardMaterial color={i % 2 ? '#2f8f4e' : '#237a40'} roughness={0.8} flatShading />
        </mesh>
      ))}
      <TreeStar position={[0, 2.12, 0]} />
      {[
        [0.35, 0.65, 0.3, '#e5484d'],
        [-0.3, 0.95, 0.25, '#ffd54a'],
        [0.15, 1.25, -0.3, '#4aa3ff'],
        [-0.2, 1.5, -0.1, '#e5484d'],
        [0.2, 0.45, -0.45, '#4aa3ff'],
      ].map(([x, y, z, c], i) => (
        <mesh key={i} position={[x, y, z]}>
          <sphereGeometry args={[0.07, 10, 8]} />
          <meshStandardMaterial color={c} emissive={c} emissiveIntensity={0.25} roughness={0.3} />
        </mesh>
      ))}
    </group>
  )
}

function FairyLights({ from, to, y }) {
  return (
    <group>
      {Array.from({ length: 24 }, (_, i) => {
        const t = i / 23
        const c = ['#ffd54a', '#ff6b6b', '#6bd0ff', '#8dff8d'][i % 4]
        return (
          <mesh key={i} position={[from[0] + (to[0] - from[0]) * t, y - Math.sin(t * Math.PI * 6) * 0.06, from[1] + (to[1] - from[1]) * t]}>
            <sphereGeometry args={[0.04, 8, 6]} />
            <meshStandardMaterial color={c} emissive={c} emissiveIntensity={1.4} />
          </mesh>
        )
      })}
    </group>
  )
}

export function Season({ kind }) {
  const accent = useAccent()
  if (kind === 'ramadan')
    return (
      <>
        {[-7, -4.2, -1.4, 1.4, 4.2].map((x, i) => <Lantern key={x} position={[x, H - 1.1 - (i % 2) * 0.35, -2.6 + (i % 2) * 2.4]} scale={1 + (i % 2) * 0.15} />)}
        <Lantern position={[cabin.desk.x - 1.2, H - 1.2, cabin.desk.z + 0.8]} />
        <Lantern position={[cabin.desk.x + 1.4, H - 1.5, cabin.desk.z + 0.8]} scale={0.85} />
      </>
    )
  if (kind === 'national')
    return (
      <>
        <Bunting from={[-W / 2 + 0.4, -D / 2 + 0.2]} to={[W / 2 - 0.4, -D / 2 + 0.2]} y={H - 0.55} colors={[accent, '#ffffff', '#2A2A2E']} />
        <Bunting from={[-W / 2 + 0.2, -D / 2 + 0.6]} to={[-W / 2 + 0.2, D / 2 - 0.6]} y={H - 0.55} colors={[accent, '#ffffff', '#2A2A2E']} />
      </>
    )
  if (kind === 'christmas')
    return (
      <>
        <Tree position={[0.5, 0, 5.6]} />
        <FairyLights from={[-W / 2 + 0.3, -D / 2 + 0.3]} to={[W / 2 - 0.3, -D / 2 + 0.3]} y={H - 0.6} />
        <FairyLights from={[-W / 2 + 0.25, -D / 2 + 0.6]} to={[-W / 2 + 0.25, D / 2 - 0.6]} y={H - 0.6} />
      </>
    )
  return null
}
