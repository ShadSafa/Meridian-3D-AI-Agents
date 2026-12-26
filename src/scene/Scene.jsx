import { memo } from 'react'
import { Environment, Lightformer } from '@react-three/drei'
import { FLOOR_SEATS } from '../config'
import { useStore } from '../store'
import { LIGHT_LEVELS, officeOf } from '../officeLook'
import CameraRig from './CameraRig'
import Character from './Character'
import Effects from './Effects'
import Head from './Head'
import Nova from './Nova'
import Office from './Office'
import WallScreen from './WallScreen'

const MemoCharacter = memo(Character)

// Only this part re-renders when a rep's data changes.
function Team() {
  const members = useStore((s) => s.members)
  return members.slice(0, FLOOR_SEATS).map((m, i) => <MemoCharacter key={m.id} member={m} index={i} />)
}

export default function Scene() {
  const look = officeOf({ office: useStore((s) => s.settings.office) })
  const L = LIGHT_LEVELS[look.light]
  return (
    <>
      <ambientLight intensity={L.ambient} />
      <hemisphereLight args={[L.sky[0], L.sky[1], L.hemi]} />
      <directionalLight
        castShadow
        color={L.sunColor}
        position={[9, 16, 10]}
        intensity={L.sun}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={10}
        shadow-camera-bottom={-9}
        shadow-camera-far={50}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      <Environment resolution={512} frames={1} environmentIntensity={L.env}>
        <Lightformer form="rect" intensity={1.5} position={[0, 7, 0]} rotation-x={Math.PI / 2} scale={[22, 14, 1]} />
        <Lightformer form="rect" intensity={1.2} position={[-11, 3, 5]} rotation-y={Math.PI / 2} scale={[10, 4, 1]} />
        <Lightformer form="rect" intensity={1.2} color="#ffe2d6" position={[11, 3, -5]} rotation-y={-Math.PI / 2} scale={[10, 4, 1]} />
        <Lightformer form="ring" intensity={2} position={[0, 4, 12]} scale={5} />
      </Environment>

      <Office />
      <WallScreen />
      <Team />
      <Head />
      <Nova />
      <CameraRig />
      {look.quality !== 'standard' && <Effects level={look.quality} />}
    </>
  )
}
