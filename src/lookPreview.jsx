// Developer harness (not part of the app): renders several looks side by side.
// Open /look-preview.html?style=refined&pose=wave
import { createRoot } from 'react-dom/client'
import { loadClientConfig } from './clientConfig'

loadClientConfig().then(async () => {
  const { useRef } = await import('react')
  const { Canvas, useFrame } = await import('@react-three/fiber')
  const { NeutralToneMapping } = await import('three')
  const { default: Chibi } = await import('./scene/Chibi')
  const { applyPose, blink } = await import('./scene/poses')
  const { updateSettings } = await import('./store')
  const { LOOKS } = await import('./lookPreviewData')
  const q = new URLSearchParams(location.search)
  updateSettings({ office: { characters: q.get('style') ?? 'refined' } })
  function Figure({ look }) {
    const rig = useRef(null)
    useFrame((state, dt) => {
      if (!rig.current) return
      applyPose(rig.current, q.get('pose') ?? 'wave', state.clock.elapsedTime, dt)
      blink(rig.current, state.clock.elapsedTime)
    })
    return <Chibi look={look} ref={rig} />
  }
  createRoot(document.getElementById('root')).render(
    <div style={{ width: 1600, height: 800 }}>
      <Canvas shadows dpr={1} camera={{ position: [0, 0.95, 5.2], fov: 32 }} onCreated={({ gl }) => { gl.toneMapping = NeutralToneMapping }}>
        <ambientLight intensity={0.8} />
        <hemisphereLight args={['#ffffff', '#e6e6ea', 0.9]} />
        <directionalLight position={[2, 4, 4]} intensity={1.8} />
        {LOOKS.map((look, i) => (
          <group key={i} position={[(i - (LOOKS.length - 1) / 2) * 1.15, 0, 0]}>
            <Figure look={look} />
          </group>
        ))}
      </Canvas>
    </div>,
  )
})
