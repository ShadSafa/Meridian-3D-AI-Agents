import { useEffect, useMemo } from 'react'
import { CURRENT_MONTH, LAYOUT, MONTHS } from '../data/team'
import { fmtMetric, fmtMetricShort, monthlyCredits, pctOf, revenueSeries } from '../lib/stats'
import { useStore } from '../store'
import { useAccent } from './materials'
import { canvasTexture, UI_FONT } from './textures'
import { metric } from '../metrics'

const CW = 1600
const CH = 800

function hatch(ctx, accent) {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 16
  const t = tile.getContext('2d')
  t.globalAlpha = 0.35
  t.fillStyle = accent
  t.fillRect(0, 0, 16, 16)
  t.globalAlpha = 1
  t.strokeStyle = accent
  t.lineWidth = 4
  t.beginPath()
  t.moveTo(-4, 20)
  t.lineTo(20, -4)
  t.stroke()
  return ctx.createPattern(tile, 'repeat')
}

// The office TV: revenue (white) stacked with what's left to target (orange stripes).
function drawRevenue(ctx, totals, accent, credits) {
  const { revenue, targets, prev } = revenueSeries(totals, credits)
  // Nothing was collected last month, so there is no percentage to show.
  const delta = prev > 0 ? ((totals.sales - prev) / prev) * 100 : null

  ctx.fillStyle = '#161618'
  ctx.fillRect(0, 0, CW, CH)

  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  ctx.fillStyle = '#9a9aa1'
  ctx.font = `600 34px ${UI_FONT}`
  ctx.fillText(`${metric().label} vs target`, 70, 86)
  ctx.fillStyle = '#ffffff'
  ctx.font = `800 96px ${UI_FONT}`
  ctx.fillText(fmtMetric(totals.sales), 66, 188)
  const width = ctx.measureText(fmtMetric(totals.sales)).width
  ctx.font = `700 34px ${UI_FONT}`
  ctx.fillStyle = delta == null ? '#9a9aa1' : delta >= 0 ? '#4ade80' : '#f87171'
  ctx.fillText(delta == null ? `${totals.sales > 0 ? 'First fees' : 'No fees yet'} since ${MONTHS[10]}` : `${delta >= 0 ? '↑' : '↓'} ${Math.abs(delta).toFixed(1)}% vs ${MONTHS[10]}`, 96 + width, 182)

  ctx.textAlign = 'right'
  ctx.fillStyle = '#9a9aa1'
  ctx.font = `600 32px ${UI_FONT}`
  ctx.fillText(`${CURRENT_MONTH} target ${fmtMetricShort(totals.target)}`, CW - 70, 86)
  ctx.fillStyle = accent
  ctx.font = `800 64px ${UI_FONT}`
  ctx.fillText(`${totals.progress}%`, CW - 70, 182)

  const x0 = 70
  const x1 = CW - 70
  const y0 = 250
  const y1 = CH - 80
  const max = Math.max(...targets, ...revenue) * 1.05
  const y = (v) => y1 - (v / max) * (y1 - y0)
  const slot = (x1 - x0) / revenue.length
  const bw = slot * 0.56
  const stripes = hatch(ctx, accent)

  ctx.strokeStyle = 'rgba(255,255,255,0.07)'
  ctx.lineWidth = 2
  for (let i = 0; i <= 4; i++) {
    const gy = y0 + ((y1 - y0) * i) / 4
    ctx.beginPath()
    ctx.moveTo(x0, gy)
    ctx.lineTo(x1, gy)
    ctx.stroke()
  }

  revenue.forEach((v, i) => {
    const bx = x0 + slot * i + (slot - bw) / 2
    const current = i === revenue.length - 1
    const gap = Math.max(0, targets[i] - v)
    ctx.fillStyle = stripes
    ctx.beginPath()
    ctx.roundRect(bx, y(v + gap), bw, y(v) - y(v + gap) + 8, [12, 12, 0, 0])
    ctx.fill()
    ctx.fillStyle = current ? accent : '#f2f2f3'
    ctx.beginPath()
    ctx.roundRect(bx, y(v), bw, y1 - y(v), [12, 12, 0, 0])
    ctx.fill()

    ctx.textAlign = 'center'
    ctx.fillStyle = current ? '#ffffff' : '#77777f'
    ctx.font = `${current ? 800 : 600} 26px ${UI_FONT}`
    ctx.fillText(MONTHS[i], bx + bw / 2, y1 + 44)
  })
}

export default function WallScreen() {
  const sales = useStore((s) => s.members.reduce((sum, m) => sum + m.sales, 0))
  const target = useStore((s) => s.members.reduce((sum, m) => sum + m.target, 0))
  const creditsKey = useStore((s) => JSON.stringify(monthlyCredits(s.deals)))
  const accent = useAccent()
  const texture = useMemo(
    () => canvasTexture(CW, CH, (ctx) => drawRevenue(ctx, { sales, target, progress: pctOf(sales, target) }, accent, JSON.parse(creditsKey))),
    [sales, target, accent, creditsKey],
  )
  useEffect(() => () => texture.dispose(), [texture])

  const { x, y, w, h } = LAYOUT.screen
  const z = -LAYOUT.floor.d / 2 + 0.06
  return (
    <group position={[x, y, z]}>
      <mesh position-z={-0.03} castShadow>
        <boxGeometry args={[w + 0.24, h + 0.24, 0.08]} />
        <meshStandardMaterial color="#1c1c1f" roughness={0.35} metalness={0.3} />
      </mesh>
      <mesh position-z={0.015}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </group>
  )
}
