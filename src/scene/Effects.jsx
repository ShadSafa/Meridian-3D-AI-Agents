import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, N8AO, ToneMapping, Vignette } from '@react-three/postprocessing'
import { NoToneMapping, NeutralToneMapping } from 'three'
import { ToneMappingMode } from 'postprocessing'

// Extra picture quality (see QUALITY in src/officeLook.js). "Balanced": soft contact shadows where things meet, drawn at
// half resolution and at the lowest cost. "High": the same at better quality, plus a faint glow on very bright lights,
// light grading and smoother edges, which asks a lot more of the graphics card. "Standard" never reaches this file.
export default function Effects({ level }) {
  const get = useThree((s) => s.get)
  // The composer does the tone mapping itself, so the renderer must not do it twice.
  useEffect(() => {
    const renderer = get().gl
    renderer.toneMapping = NoToneMapping
    return () => {
      renderer.toneMapping = NeutralToneMapping
    }
  }, [get])
  const high = level === 'high'
  return (
    <EffectComposer multisampling={high ? 4 : 0} depthBuffer>
      <N8AO gammaCorrection={false} aoRadius={0.7} distanceFalloff={1.2} intensity={high ? 2.4 : 2} quality={high ? 'medium' : 'performance'} halfRes color="#3a2a22" />
      {high ? <Bloom intensity={0.3} luminanceThreshold={2} luminanceSmoothing={0.25} mipmapBlur /> : <></>}
      {high ? <Vignette offset={0.3} darkness={0.35} /> : <></>}
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
    </EffectComposer>
  )
}
