import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, N8AO, ToneMapping, Vignette } from '@react-three/postprocessing'
import { NoToneMapping, NeutralToneMapping } from 'three'
import { ToneMappingMode } from 'postprocessing'

// The "High" picture quality: soft contact shadows where things meet (ambient occlusion), a faint glow on screens
// and lights, a touch of vignette and the colour grading, applied to the whole office. "Standard" skips all of it.
export default function Effects() {
  const get = useThree((s) => s.get)
  // The composer does the tone mapping itself, so the renderer must not do it twice.
  useEffect(() => {
    const renderer = get().gl
    renderer.toneMapping = NoToneMapping
    return () => {
      renderer.toneMapping = NeutralToneMapping
    }
  }, [get])
  return (
    <EffectComposer multisampling={4}>
      <N8AO gammaCorrection={false} aoRadius={0.7} distanceFalloff={1.2} intensity={2.4} quality="medium" halfRes color="#3a2a22" />
      <Bloom intensity={0.3} luminanceThreshold={2} luminanceSmoothing={0.25} mipmapBlur />
      <Vignette offset={0.3} darkness={0.35} />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
    </EffectComposer>
  )
}
