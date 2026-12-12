import { useEffect, useState } from 'react'

// Where overlays should render: inside the fullscreen element when the 3D
// office is in fullscreen (otherwise they'd be hidden), else the page body.
export function usePortalTarget() {
  const [target, setTarget] = useState(() => document.fullscreenElement ?? document.body)
  useEffect(() => {
    const sync = () => setTarget(document.fullscreenElement ?? document.body)
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])
  return target
}
