import { useEffect, useRef, useState } from 'react'

// Eases from the previous value to the new one, for counters that tick up.
export function useAnimatedNumber(value, duration = 900) {
  const [shown, setShown] = useState(value)
  const from = useRef(value)

  useEffect(() => {
    const start = performance.now()
    const begin = from.current
    let frame
    const tick = () => {
      const k = Math.min(1, Math.max(0, (performance.now() - start) / duration))
      const eased = 1 - Math.pow(1 - k, 3)
      const v = begin + (value - begin) * eased
      from.current = v
      setShown(v)
      if (k < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value, duration])

  return shown
}
