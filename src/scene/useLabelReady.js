import { useEffect, useState } from 'react'

// drei <Html> labels created in the same pass as the 3D scene can end up
// empty (the first one mounted loses its content). Mounting them a moment
// later avoids it, so every label waits for this.
export function useLabelReady(delay = 250) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), delay)
    return () => clearTimeout(timer)
  }, [delay])
  return ready
}
