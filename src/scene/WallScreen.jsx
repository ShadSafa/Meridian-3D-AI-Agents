import { useEffect, useMemo, useState } from 'react'
import { CURRENT_MONTH, LAYOUT, MONTHS } from '../data/team'
import { chartSeries, fmtMetric, fmtMetricShort, monthLabels, monthlyCredits, pctOf, revenueSeries } from '../lib/stats'
import { useStore } from '../store'
import { cameraApi } from './cameraApi'
import { useAccent } from './materials'
import { canvasTexture, UI_FONT } from './textures'
import { metric } from '../metrics'

const CW = 1600
const CH = 800

// Earlier months, later months and back to this month, in the row of the legend (same idea as the wall calendar).
const BUTTONS = { today: { x: 70, y: 232, w: 112, h: 46 }, up: { x: 192, y: 232, w: 52, h: 46 }, down: { x: 254, y: 232, w: 52, h: 46 } }
const MAX_BACK = 36
const inside = (b, x, y) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h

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

// The wall chart when the pack asks for it: for each month three bars side by side, proposed (stripes), signed (the accent)
// and collected (white), with the month's target as a dashed line.
function drawMonthly(ctx, series, accent, target, shift) {
  const { proposed, signed, collected, targets } = series
  const labels = monthLabels(shift)
  const title = shift ? `${labels.last} ${labels.year}` : CURRENT_MONTH
  const now = collected.length - 1
  const plain = (n) => fmtMetricShort(n).replace(/^[^\d-]+/, '')
  ctx.fillStyle = '#161618'
  ctx.fillRect(0, 0, CW, CH)
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  ctx.fillStyle = '#9a9aa1'
  ctx.font = `600 34px ${UI_FONT}`
  ctx.fillText(`${title}: proposed, signed and collected`, 70, 80)
  // this month in three figures
  ;[['Proposed', proposed[now], '#9ab4ff'], ['Signed', signed[now], accent], ['Collected', collected[now], '#ffffff']].forEach(([label, v, color], i) => {
    const x = 70 + i * 380
    ctx.fillStyle = '#9a9aa1'
    ctx.font = `600 28px ${UI_FONT}`
    ctx.fillText(label, x, 138)
    ctx.fillStyle = color
    ctx.font = `800 72px ${UI_FONT}`
    ctx.fillText(fmtMetric(v), x, 208)
  })

  ctx.textAlign = 'right'
  ctx.fillStyle = '#9a9aa1'
  ctx.font = `600 30px ${UI_FONT}`
  ctx.fillText(`${title} target ${fmtMetricShort(targets[now])}`, CW - 70, 80)
  ctx.fillStyle = accent
  ctx.font = `800 64px ${UI_FONT}`
  ctx.fillText(`${pctOf(signed[now], targets[now])}%`, CW - 70, 170)
  ctx.fillStyle = '#9a9aa1'
  ctx.font = `600 24px ${UI_FONT}`
  ctx.fillText('of target signed', CW - 70, 204)

  // month buttons
  ;[['today', shift === 0 ? '·' : 'Now'], ['up', '▲'], ['down', '▼']].forEach(([key, label]) => {
    const b = BUTTONS[key]
    const off = (key === 'today' && shift === 0) || (key === 'up' && shift >= MAX_BACK) || (key === 'down' && shift === 0)
    ctx.fillStyle = off ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.14)'
    ctx.beginPath()
    ctx.roundRect(b.x, b.y, b.w, b.h, 12)
    ctx.fill()
    ctx.fillStyle = off ? '#6c6c74' : '#ffffff'
    ctx.font = `700 ${key === 'today' ? 22 : 20}px ${UI_FONT}`
    ctx.textAlign = 'center'
    ctx.fillText(label, b.x + b.w / 2, b.y + 31)
  })
  ctx.textAlign = 'left'
  ctx.fillStyle = '#9a9aa1'
  ctx.font = `600 22px ${UI_FONT}`
  ctx.fillText(shift ? `12 months to ${labels.last} ${labels.year}` : '', 326, 262)
  ctx.textAlign = 'right'

  // legend
  const stripes = hatch(ctx, accent)
  ctx.font = `600 26px ${UI_FONT}`
  let lx = CW - 70
  ;[['Target', 'target'], ['Collected', 'collected'], ['Signed', 'signed'], ['Proposed', 'proposed']].forEach(([name, kind]) => {
    ctx.fillStyle = '#b4b4bb'
    ctx.textAlign = 'right'
    ctx.fillText(name, lx, 262)
    const bx = lx - ctx.measureText(name).width - 44
    if (kind === 'proposed') {
      ctx.fillStyle = stripes
      ctx.fillRect(bx, 242, 28, 22)
      ctx.strokeStyle = accent
      ctx.lineWidth = 2
      ctx.strokeRect(bx, 242, 28, 22)
    } else if (kind === 'target') {
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'
      ctx.lineWidth = 3
      ctx.setLineDash([8, 6])
      ctx.beginPath()
      ctx.moveTo(bx, 253)
      ctx.lineTo(bx + 28, 253)
      ctx.stroke()
      ctx.setLineDash([])
    } else {
      ctx.fillStyle = kind === 'signed' ? accent : '#f2f2f3'
      ctx.fillRect(bx, 242, 28, 22)
    }
    lx = bx - 32
  })

  const x0 = 70
  const x1 = CW - 70
  const y0 = 330
  const y1 = CH - 70
  const max = Math.max(...targets, ...proposed, ...signed, ...collected, 1) * 1.08
  const y = (v) => y1 - (v / max) * (y1 - y0)
  const slot = (x1 - x0) / collected.length
  const bw = slot * 0.24
  ctx.strokeStyle = 'rgba(255,255,255,0.07)'
  ctx.lineWidth = 2
  for (let i = 0; i <= 4; i++) {
    const gy = y0 + ((y1 - y0) * i) / 4
    ctx.beginPath()
    ctx.moveTo(x0, gy)
    ctx.lineTo(x1, gy)
    ctx.stroke()
  }
  collected.forEach((c, i) => {
    const cx = x0 + slot * i + slot / 2
    const current = i === now
    const bars = [
      [proposed[i], stripes, true],
      [signed[i], accent, false],
      [c, '#f2f2f3', false],
    ]
    bars.forEach(([v, fill], k) => {
      const bx = cx + (k - 1) * (bw + 3) - bw / 2
      ctx.fillStyle = fill
      ctx.beginPath()
      ctx.roundRect(bx, y(v), bw, Math.max(4, y1 - y(v)), [8, 8, 0, 0])
      ctx.fill()
      // this month's amounts, standing up above each bar so three of them never overlap
      if (current && v > 0) {
        ctx.save()
        ctx.translate(bx + bw / 2 + 7, y(v) - 10)
        ctx.rotate(-Math.PI / 2)
        ctx.textAlign = 'left'
        ctx.font = `700 21px ${UI_FONT}`
        ctx.fillStyle = '#ffffff'
        ctx.fillText(plain(v), 0, 0)
        ctx.restore()
      }
    })
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'
    ctx.lineWidth = 3
    ctx.setLineDash([8, 6])
    ctx.beginPath()
    ctx.moveTo(cx - slot * 0.42, y(targets[i]))
    ctx.lineTo(cx + slot * 0.42, y(targets[i]))
    ctx.stroke()
    ctx.setLineDash([])
    ctx.textAlign = 'center'
    ctx.fillStyle = current ? '#ffffff' : '#77777f'
    ctx.font = `${current ? 800 : 600} 26px ${UI_FONT}`
    ctx.fillText(labels.short[i], cx, y1 + 44)
  })
}

export default function WallScreen() {
  // How many months the chart has been moved back; 0 is this month.
  const [shift, setShift] = useState(0)
  const sales = useStore((s) => s.members.reduce((sum, m) => sum + m.sales, 0))
  const target = useStore((s) => s.members.reduce((sum, m) => sum + m.target, 0))
  const creditsKey = useStore((s) => JSON.stringify(monthlyCredits(s.deals)))
  const monthlyKey = useStore((s) => JSON.stringify(chartSeries(s.deals, { sales: s.members.reduce((sum, m) => sum + m.sales, 0), target: s.members.reduce((sum, m) => sum + m.target, 0) }, new Date(), shift)))
  const accent = useAccent()
  const texture = useMemo(
    () =>
      canvasTexture(CW, CH, (ctx) => {
        const series = JSON.parse(monthlyKey)
        if (series) drawMonthly(ctx, series, accent, target, shift)
        else drawRevenue(ctx, { sales, target, progress: pctOf(sales, target) }, accent, JSON.parse(creditsKey))
      }),
    [sales, target, accent, creditsKey, monthlyKey, shift],
  )
  useEffect(() => () => texture.dispose(), [texture])

  // A click zooms in on the chart, centred; a click anywhere else zooms back.
  const zoom = (ev) => {
    ev.stopPropagation()
    cameraApi.touchWall()
    if (cameraApi.wallFocused() !== 'chart') return cameraApi.focusWall('chart')
    // Zoomed in: the buttons move the chart by a month (only the monthly chart has them).
    if (!ev.uv || monthlyKey === 'null') return
    const x = ev.uv.x * CW
    const y = (1 - ev.uv.y) * CH
    if (inside(BUTTONS.up, x, y)) setShift((n) => Math.min(MAX_BACK, n + 1))
    else if (inside(BUTTONS.down, x, y)) setShift((n) => Math.max(0, n - 1))
    else if (inside(BUTTONS.today, x, y)) setShift(0)
  }
  const focusOnly = (ev) => {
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
      <mesh position-z={-0.03} castShadow onClick={focusOnly} onPointerOver={over} onPointerOut={out}>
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
