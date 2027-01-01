import { useMemo } from 'react'
import { session } from '../session'
import { useStore } from '../store'
import { scopeOf } from './scope'

// { ids: Set | null, has(repId) }: which reps the signed-in person works on (null = all of them).
export function useScope() {
  const members = useStore((s) => s.members)
  return useMemo(() => {
    const ids = scopeOf(session.user, members)
    return { ids, has: (id) => !ids || ids.has(id) }
  }, [members])
}

