import { useEffect } from 'react'

// Calls onOutside when a pointer goes down outside the referenced element.
export function useClickOutside(ref, onOutside, active = true) {
  useEffect(() => {
    if (!active) return
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onOutside()
    }
    document.addEventListener('pointerdown', handler)
    return () => document.removeEventListener('pointerdown', handler)
  }, [ref, onOutside, active])
}
