import { useLayoutEffect, useRef } from 'react'
import { batchMeshes, materialKey } from './batch'

// Merges static scenery into a handful of draw calls. Anything marked
// userData.dynamic (animated props) is left untouched. Give it a `key` that
// changes with the scenery's colours so it rebuilds when they change.
export default function StaticBatch({ children }) {
  const ref = useRef()
  useLayoutEffect(() => batchMeshes(ref.current, { key: (mesh) => materialKey(mesh.material), skip: (o) => o.userData.dynamic }), [])
  return <group ref={ref}>{children}</group>
}
