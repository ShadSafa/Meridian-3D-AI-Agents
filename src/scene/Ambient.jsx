import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CHARCOAL } from './materials'

// A floor plant whose leaves sway gently.
export function SwayingPlant({ position, scale = 1, seed = 1 }) {
  const leaves = useRef()
  useFrame((state) => {
    const t = state.clock.elapsedTime * 0.9 + seed * 1.7
    leaves.current.rotation.z = Math.sin(t) * 0.035
    leaves.current.rotation.x = Math.sin(t * 0.7 + 1) * 0.025
  })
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
      <group ref={leaves} position-y={0.5}>
        {[
          [0, 0.28, 0, 0.3],
          [0.18, 0.16, 0.08, 0.22],
          [-0.17, 0.18, -0.05, 0.22],
          [0.04, 0.52, -0.06, 0.2],
          [-0.06, 0.4, 0.16, 0.18],
        ].map(([x, y, z, r], i) => (
          <mesh key={i} position={[x, y, z]} castShadow={i === 0}>
            <icosahedronGeometry args={[r, 1]} />
            <meshStandardMaterial color={i % 2 ? '#5fb36b' : '#3f9a55'} roughness={0.7} flatShading />
          </mesh>
        ))}
      </group>
    </group>
  )
}

// Wisps of steam rising from the coffee machine.
export function CoffeeSteam({ position }) {
  const puffs = useRef()
  useFrame((state) => {
    const t = state.clock.elapsedTime
    puffs.current.children.forEach((puff, i) => {
      const k = (t * 0.45 + i / 3) % 1
      puff.position.set(Math.sin(t * 2 + i) * 0.03, k * 0.45, 0)
      puff.scale.setScalar(0.04 + k * 0.07)
      puff.material.opacity = 0.35 * (1 - k)
    })
  })
  return (
    <group ref={puffs} position={position}>
      {[0, 1, 2].map((i) => (
        <mesh key={i}>
          <sphereGeometry args={[1, 10, 8]} />
          <meshBasicMaterial color="#ffffff" transparent depthWrite={false} />
        </mesh>
      ))}
    </group>
  )
}
