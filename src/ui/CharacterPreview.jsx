import { useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { ContactShadows, OrbitControls } from '@react-three/drei'
import { NeutralToneMapping } from 'three'
import Chibi from '../scene/Chibi'
import { applyPose, blink } from '../scene/poses'
import { officeOf } from '../officeLook'
import { useStore } from '../store'

const POSES = ['wave', 'champion', 'talk', 'walk', 'smokeStand']

function Figure({ look, pose }) {
  const rig = useRef(null)
  useFrame((state, dt) => {
    applyPose(rig.current, pose, state.clock.elapsedTime, dt)
    blink(rig.current, state.clock.elapsedTime)
  })
  return <Chibi look={look} ref={rig} />
}

// A turntable preview of one rep's 3D character, used by the Character Studio.
export default function CharacterPreview({ member, pose = 'wave' }) {
  const { skin, color, hair, hairColor, accessory, outfit, cigarette, smokeType, beard } = member
  const extrasKey = (member.extras ?? []).join()
  const humanoid = useStore((st) => officeOf({ office: st.settings.office }).characters) === 'humanoid'
  const look = useMemo(() => ({ skin, color, hair, hairColor, accessory, outfit, cigarette, smokeType, beard, extras: extrasKey ? extrasKey.split(',') : [] }), [skin, color, hair, hairColor, accessory, outfit, cigarette, smokeType, beard, extrasKey])
  return (
    <Canvas
      key={humanoid ? 'h' : 'c'}
      shadows
      dpr={[1, 2]}
      camera={{ position: [0, humanoid ? 1.1 : 1.05, humanoid ? 3.4 : 2.9], fov: 34 }}
      onCreated={({ gl }) => {
        gl.toneMapping = NeutralToneMapping
      }}
    >
      <ambientLight intensity={0.7} />
      <hemisphereLight args={['#ffffff', '#e6e6ea', 0.8]} />
      <directionalLight position={[2, 4, 3]} intensity={1.8} castShadow />
      <group position-y={-0.05}>
        <Figure look={look} pose={POSES.includes(pose) ? pose : 'wave'} />
      </group>
      <ContactShadows position={[0, -0.04, 0]} opacity={0.35} blur={2.4} scale={3} far={1.5} />
      <OrbitControls target={[0, humanoid ? 0.76 : 0.72, 0]} enablePan={false} enableZoom={false} autoRotate autoRotateSpeed={1.2} minPolarAngle={1.1} maxPolarAngle={1.6} />
    </Canvas>
  )
}
