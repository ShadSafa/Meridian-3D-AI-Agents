import { useEffect, useState } from 'react'
import { resolveLight } from '../officeLook'

// The light mood to draw now; 'auto' follows the clock and is re-checked every minute.
export function useLightMood(light) {
  const [hour, setHour] = useState(() => new Date().getHours())
  useEffect(() => {
    if (light !== 'auto') return undefined
    const id = setInterval(() => setHour(new Date().getHours()), 60000)
    return () => clearInterval(id)
  }, [light])
  return resolveLight(light, hour)
}
