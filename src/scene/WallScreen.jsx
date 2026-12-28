import { useEffect, useMemo } from 'react'
import { CURRENT_MONTH, LAYOUT, MONTHS } from '../data/team'
import { chartSeries, fmtMetric, fmtMetricShort, monthlyCredits, pctOf, revenueSeries } from '../lib/stats'
import { useStore } from '../store'
import { cameraApi } from './cameraApi'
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

// The wall chart when the pack asks for it: for each month, what was proposed (stripes) beside what was collected (solid),
// with the month's target as a dashed line.
function drawMonthly(ctx, series, accent, target) {
  const { collected, proposed, targets } = series
  const now = collected.length - 1
  const prev = collected[now - 1]
  const delta = prev > 0 ? ((collected[now] - prev) / prev) * 100 : null
  ctx.fillStyle = '#161618'
  ctx.fillRect(0, 0, CW, CH)
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  ctx.fillStyle = '#9a9aa1'
  ctx.font = `600 34px ${UI_FONT}`
  ctx.fillText('Fees collected vs proposed', 70, 86)
  ctx.fillStyle = '#ffffff'
  ctx.font = `800 96px ${UI_FONT}`
  const big = fmtMetric(collected[now])
  ctx.fillText(big, 66, 188)
  const width = ctx.measureText(big).width
  ctx.font = `700 32px ${UI_FONT}`
  ctx.fillStyle = delta == null ? '#9a9aa1' : delta >= 0 ? '#4ade80' : '#f87171'
  ctx.fillText(delta == null ? `${collected[now] > 0 ? 'First fees' : 'No fees yet'} since ${MONTHS[10]}` : `${delta >= 0 ? '↑' : '↓'} ${Math.abs(delta).toFixed(1)}% vs ${MONTHS[10]}`, 96 + width, 182)
  ctx.fillStyle = accent
  ctx.font = `700 32px ${UI_FONT}`
  ctx.fillText(`Proposed this month ${fmtMetric(proposed[now])}`, 70, 238)

  ctx.textAlign = 'right'
  ctx.fillStyle = '#9a9aa1'
  ctx.font = `600 32px ${UI_FONT}`
  ctx.fillText(`${CURRENT_MONTH} target ${fmtMetricShort(target)}`, CW - 70, 86)
  ctx.fillStyle = accent
  ctx.font = `800 64px ${UI_FONT}`
  ctx.fillText(`${pctOf(collected[now], target)}%`, CW - 70, 182)

  // legend
  ctx.font = `600 26px ${UI_FONT}`
  let lx = CW - 70
  const stripes = hatch(ctx, accent)
  ;[['Target', 'target'], ['Collected', 'collected'], ['Proposed', 'proposed']].forEach(([name, kind]) => {
    ctx.fillStyle = '#b4b4bb'
    ctx.textAlign = 'right'
    ctx.fillText(name, lx, 238)
    const tw = ctx.measureText(name).width
    const bx = lx - tw - 46
    if (kind === 'proposed') {
      ctx.fillStyle = stripes
      ctx.fillRect(bx, 218, 30, 22)
      ctx.strokeStyle = accent
      ctx.lineWidth = 2
      ctx.strokeRect(bx, 218, 30, 22)
    } else if (kind === 'collected') {
      ctx.fillStyle = '#f2f2f3'
      ctx.fillRect(bx, 218, 30, 22)
    } else {
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'
      ctx.lineWidth = 3
      ctx.setLineDash([8, 6])
      ctx.beginPath()
      ctx.moveTo(bx, 230)
      ctx.lineTo(bx + 30, 230)
      ctx.stroke()
      ctx.setLineDash([])
    }
    lx = bx - 36
  })

  const x0 = 70
  const x1 = CW - 70
  const y0 = 290
  const y1 = CH - 80
  const max = Math.max(...targets, ...collected, ...proposed, 1) * 1.08
  const y = (v) => y1 - (v / max) * (y1 - y0)
  const slot = (x1 - x0) / collected.length
  const bw = slot * 0.3
  ctx.strokeStyle = 'rgba(255,255,255,0.07)'
  ctx.lineWidth = 2
  for (let i = 0; i <= 4; i++) {
    const gy = y0 + ((y1 - y0) * i) / 4
    ctx.beginPath()
    ctx.moveTo(x0, gy)
    ctx.lineTo(x1, gy)
    ctx.stroke()
  }
  collected.forEach((v, i) => {
    const cx = x0 + slot * i + slot / 2
    const current = i === now
    // proposed: striped, left; collected: solid, right
    const p = proposed[i]
    ctx.fillStyle = stripes
    ctx.beginPath()
    ctx.roundRect(cx - bw - 3, y(p), bw, Math.max(4, y1 - y(p)), [10, 10, 0, 0])
    ctx.fill()
    ctx.fillStyle = current ? accent : '#f2f2f3'
    ctx.beginPath()
    ctx.roundRect(cx + 3, y(v), bw, Math.max(4, y1 - y(v)), [10, 10, 0, 0])
    ctx.fill()
    // the month's target
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'
    ctx.lineWidth = 3
    ctx.setLineDash([8, 6])
    ctx.beginPath()
    ctx.moveTo(cx - slot * 0.42, y(targets[i]))
    ctx.lineTo(cx + slot * 0.42, y(targets[i]))
    ctx.stroke()
    ctx.setLineDash([])
    ctx.textAlign = 'center'
    if (current) {
      // Numbers only (no currency sign), the proposed one ending at the gap between the bars and the collected one
      // starting there, so the two never run into each other.
      const plain = (n) => fmtMetricShort(n).replace(/^[^\d-]+/, '')
      ctx.font = `700 22px ${UI_FONT}`
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'right'
      if (p > 0) ctx.fillText(plain(p), cx - 3, y(p) - 10)
      ctx.textAlign = 'left'
      if (v > 0) ctx.fillText(plain(v), cx + 3, y(v) - 10)
      ctx.textAlign = 'center'
    }
    ctx.fillStyle = current ? '#ffffff' : '#77777f'
    ctx.font = `${current ? 800 : 600} 26px ${UI_FONT}`
    ctx.fillText(MONTHS[i], cx, y1 + 44)
  })
}

export default function WallScreen() {
  const sales = useStore((s) => s.members.reduce((sum, m) => sum + m.sales, 0))
  const target = useStore((s) => s.members.reduce((sum, m) => sum + m.target, 0))
  const creditsKey = useStore((s) => JSON.stringify(monthlyCredits(s.deals)))
  const monthlyKey = useStore((s) => JSON.stringify(chartSeries(s.deals, { sales: s.members.reduce((sum, m) => sum + m.sales, 0), target: s.members.reduce((sum, m) => sum + m.target, 0) })))
  const accent = useAccent()
  const texture = useMemo(
    () =>
      canvasTexture(CW, CH, (ctx) => {
        const series = JSON.parse(monthlyKey)
        if (series) drawMonthly(ctx, series, accent, target)
        else drawRevenue(ctx, { sales, target, progress: pctOf(sales, target) }, accent, JSON.parse(creditsKey))
      }),
    [sales, target, accent, creditsKey, monthlyKey],
  )
  useEffect(() => () => texture.dispose(), [texture])

  // A click zooms in on the chart, centred; a click anywhere else zooms back.
  const zoom = (ev) => {
    ev.stopPropagation()
    cameraApi.touchWall()
    if (cameraApi.wallFocused() !== 'chart') cameraApi.focusWall('chart')
  }
  const over = () => (document.body.style.cursor = 'pointer')
  const out = () => (document.body.style.cursor = '')
  const { x, y, w, h } = LAYOUT.screen
  const z = -LAYOUT.floor.d / 2 + 0.06
  return (
    <group position={[x, y, z]}>
      <mesh position-z={-0.03} castShadow onClick={zoom} onPointerOver={over} onPointerOut={out}>
        <boxGeometry args={[w + 0.24, h + 0.24, 0.08]} />
        <meshStandardMaterial color="#1c1c1f" roughness={0.35} metalness={0.3} />
      </mesh>
      <mesh position-z={0.015} onClick={zoom} onPointerOver={over} onPointerOut={out}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </group>
  )
}
