import { useMemo } from 'react'
import { kpiCatalog } from '../lib/stats'
import { setRankBy, useStore } from '../store'

// Picks what the leaderboard is ranked by: revenue or any KPI the agents carry.
export default function RankBy() {
  const members = useStore((s) => s.members)
  const rankBy = useStore((s) => s.rankBy)
  const catalog = useMemo(() => kpiCatalog(members), [members])
  if (!catalog.length) return null
  const value = rankBy === 'sales' || catalog.some((k) => k.key === rankBy) ? rankBy : 'sales'
  return (
    <select className="rank-by" value={value} onChange={(e) => setRankBy(e.target.value)} aria-label="Rank by">
      <option value="sales">Revenue</option>
      {catalog.map((k) => (
        <option key={k.key} value={k.key}>
          {k.label}
        </option>
      ))}
    </select>
  )
}
