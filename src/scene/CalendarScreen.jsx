import { useEffect, useMemo, useState } from 'react'
import { collectEvents, keyOf, weeksFrom } from '../lib/calendarEvents'
import { useNow } from '../lib/useNow'
import { openDeal, setState, useStore } from '../store'
import { cameraApi } from './cameraApi'
import { useAccent } from './materials'
import { canvasTexture, UI_FONT } from './textures'

const CW = 1250
const CH = 1050
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const X0 = 30
const COL_W = (CW - 60) / 7
const Y_GRID = 220
const ROW_H = (CH - 30 - Y_GRID) / 4

// Where each event chip sits on the canvas (one per line, up to three lines a day, then "n more"): used to draw them and to
// work out which one was clicked.
function placeChips(days, events) {
  const byDay = {}
  for (const e of events) (byDay[e.key] ??= []).push(e)
  const chips = []
  days.forEach((d, i) => {
    const list = byDay[keyOf(d)] ?? []
    const shown = list.length > 3 ? 2 : list.length
    const x = X0 + COL_W * (i % 7)
    const y = Y_GRID + ROW_H * Math.floor(i / 7)
    list.slice(0, shown).forEach((e, k) => chips.push({ i, e, x: x + 8, y: y + 54 + k * 41, w: COL_W - 16, h: 35 }))
    if (list.length > shown) chips.push({ i, more: list.length - shown, e: list[shown], x: x + 8, y: y + 54 + shown * 41, w: COL_W - 16, h: 30 })
  })
  return chips
}

// The buttons in the header: earlier weeks, later weeks, and back to this week.
const BUTTONS = { today: { x: 975, y: 104, w: 112, h: 46 }, up: { x: 1097, y: 104, w: 52, h: 46 }, down: { x: 1158, y: 104, w: 52, h: 46 } }
const inside = (b, x, y) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h

const rgb = (hex) => {
  const h = String(hex).replace('#', '')
  const f = h.length === 3 ? h.replace(/./g, '$&$&') : h.padEnd(6, '0')
  return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16) || 0)
}
const mix = (a, b, t) => {
  const [x, y] = [rgb(a), rgb(b)]
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`
}
// The accent turned round the colour wheel, so each kind is a clearly different colour that still belongs to the office look.
const hue = (hex, turn, l = 0.62, sat = 0.62) => {
  const [r, g, b] = rgb(hex).map((v) => v / 255)
  const mx = Math.max(r, g, b)
  const mn = Math.min(r, g, b)
  let h = 0
  if (mx !== mn) {
    const d = mx - mn
    h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
  }
  const H = (((h * 60 + turn) % 360) + 360) % 360
  const s = Math.max(sat, 0.5)
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((H / 60) % 2) - 1))
  const m = l - c / 2
  const [R, G, B] = H < 60 ? [c, x, 0] : H < 120 ? [x, c, 0] : H < 180 ? [0, c, x] : H < 240 ? [0, x, c] : H < 300 ? [x, 0, c] : [c, 0, x]
  return `#${[R, G, B].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('')}`
}
const alpha = (hex, a) => `rgba(${rgb(hex).join(',')},${a})`

// The four weeks on the wall next to the command screen, drawn in the office's own colours: the accent, the accent wall
// and a tint of each. Events come from the cards (workshop dates, expected closes, milestones, posting dates).
export default function CalendarScreen({ position, width = 2.5, wall = '#8a8f9c' }) {
  const deals = useStore((s) => s.deals)
  const accent = useAccent()
  const now = useNow(60000)
  const today = useMemo(() => keyOf(new Date(now)), [now])
  // How many weeks the window has been moved: up is earlier, down is later.
  const [shift, setShift] = useState(0)
  const days = useMemo(() => weeksFrom(new Date(now + shift * 7 * 86400000)), [now, shift])
  const events = useMemo(() => collectEvents(deals, days), [deals, days])
  const sig = `${shift}|${today}|${accent}|${wall}|${events.map((e) => `${e.key}${e.kind}${e.label}`).join(';')}`
  const colors = useMemo(() => ({ event: accent, close: hue(accent, 180), milestone: hue(accent, 90), post: hue(accent, 270) }), [accent])

  const chips = useMemo(() => placeChips(days, events), [days, events])
  const texture = useMemo(
    () =>
      canvasTexture(CW, CH, (ctx, w, h) => {
        void sig
        ctx.fillStyle = mix('#161618', accent, 0.05)
        ctx.fillRect(0, 0, w, h)
        ctx.textBaseline = 'alphabetic'
        ctx.textAlign = 'left'
        ctx.fillStyle = '#ffffff'
        ctx.font = `800 56px ${UI_FONT}`
        ctx.fillText('Calendar', 50, 84)
        const first = days[0]
        const last = days[27]
        ctx.fillStyle = '#9a9aa1'
        ctx.font = `600 27px ${UI_FONT}`
        ctx.fillText(`${MON[first.getMonth()]} ${first.getDate()} – ${MON[last.getMonth()]} ${last.getDate()}, ${last.getFullYear()}  ·  ${shift === 0 ? 'last week, this week and the next two' : `${Math.abs(shift)} week${Math.abs(shift) === 1 ? '' : 's'} ${shift < 0 ? 'earlier' : 'later'} than today`}`, 52, 128)
        // week buttons
        ;[['today', shift === 0 ? '·' : 'Today'], ['up', '▲'], ['down', '▼']].forEach(([key, label]) => {
          const b = BUTTONS[key]
          ctx.fillStyle = key === 'today' && shift === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.14)'
          ctx.beginPath()
          ctx.roundRect(b.x, b.y, b.w, b.h, 12)
          ctx.fill()
          ctx.fillStyle = key === 'today' && shift === 0 ? '#6c6c74' : '#ffffff'
          ctx.font = `700 ${key === 'today' ? 22 : 20}px ${UI_FONT}`
          ctx.textAlign = 'center'
          ctx.fillText(label, b.x + b.w / 2, b.y + 31)
          ctx.textAlign = 'left'
        })
        // legend
        ctx.textAlign = 'right'
        let lx = w - 50
        ;[['Posts', 'post'], ['Milestones', 'milestone'], ['Closes', 'close'], ['Events', 'event']].forEach(([name, kind]) => {
          ctx.font = `600 22px ${UI_FONT}`
          ctx.fillStyle = '#b4b4bb'
          ctx.fillText(name, lx, 80)
          const tw = ctx.measureText(name).width
          ctx.fillStyle = colors[kind]
          ctx.beginPath()
          ctx.arc(lx - tw - 16, 73, 8, 0, Math.PI * 2)
          ctx.fill()
          lx -= tw + 52
        })
        ctx.textAlign = 'left'

        const x0 = X0
        const colW = COL_W
        const yHead = 170
        const yGrid = Y_GRID
        const rowH = ROW_H
        DAYS.forEach((d, i) => {
          ctx.fillStyle = '#8c8c95'
          ctx.font = `600 22px ${UI_FONT}`
          ctx.textAlign = 'center'
          ctx.fillText(d, x0 + colW * i + colW / 2, yHead + 30)
        })
        ctx.textAlign = 'left'
        // grid
        ctx.strokeStyle = 'rgba(255,255,255,0.09)'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.roundRect(x0, yGrid, w - 60, rowH * 4, 18)
        ctx.stroke()
        days.forEach((d, i) => {
          const col = i % 7
          const row = Math.floor(i / 7)
          const x = x0 + colW * col
          const y = yGrid + rowH * row
          const key = keyOf(d)
          const past = key < today
          if (col >= 5) {
            ctx.fillStyle = 'rgba(255,255,255,0.03)'
            ctx.fillRect(x + 1, y + 1, colW - 2, rowH - 2)
          }
          ctx.strokeStyle = 'rgba(255,255,255,0.07)'
          ctx.lineWidth = 1.5
          if (col > 0) (ctx.beginPath(), ctx.moveTo(x, y), ctx.lineTo(x, y + rowH), ctx.stroke())
          if (row > 0) (ctx.beginPath(), ctx.moveTo(x, y), ctx.lineTo(x + colW, y), ctx.stroke())
          // the date number; the first of a month carries the month name; today is a filled circle in the accent
          const label = d.getDate() === 1 || i === 0 ? `${MON[d.getMonth()]} ${d.getDate()}` : String(d.getDate())
          ctx.font = `800 26px ${UI_FONT}`
          if (key === today) {
            const tw = ctx.measureText(label).width
            ctx.fillStyle = accent
            ctx.beginPath()
            ctx.roundRect(x + 10, y + 8, tw + 22, 36, 18)
            ctx.fill()
            ctx.fillStyle = '#ffffff'
            ctx.fillText(label, x + 21, y + 34)
          } else {
            ctx.fillStyle = past ? '#6c6c74' : '#d6d6db'
            ctx.fillText(label, x + 21, y + 34)
          }
        })
        for (const c of chips) {
          const past = keyOf(days[c.i]) < today
          if (c.more) {
            ctx.fillStyle = '#9a9aa1'
            ctx.font = `600 18px ${UI_FONT}`
            ctx.fillText(`${c.more} more…`, c.x + 10, c.y + 22)
            continue
          }
          ctx.fillStyle = alpha(colors[c.e.kind], past ? 0.16 : 0.3)
          ctx.beginPath()
          ctx.roundRect(c.x, c.y, c.w, c.h, 9)
          ctx.fill()
          ctx.strokeStyle = alpha(colors[c.e.kind], past ? 0.35 : 0.9)
          ctx.lineWidth = 1.5
          ctx.beginPath()
          ctx.roundRect(c.x, c.y, c.w, c.h, 9)
          ctx.stroke()
          ctx.fillStyle = past ? '#a4a4ab' : '#ffffff'
          ctx.font = `700 20px ${UI_FONT}`
          let text = c.e.label
          while (text.length > 3 && ctx.measureText(text).width > COL_W - 32) text = `${text.slice(0, -2)}…`
          ctx.fillText(text, c.x + 8, c.y + 25)
        }
      }),
    [sig, accent, colors, days, today, chips, shift],
  )
  useEffect(() => () => texture.dispose(), [texture])
  const height = (width * CH) / CW
  // What is under the pointer: a button, an event chip, or a day (opens the day screen).
  const hit = (ev) => {
    if (!ev.uv) return null
    const x = ev.uv.x * CW
    const y = (1 - ev.uv.y) * CH
    if (Object.values(BUTTONS).some((b) => inside(b, x, y))) return { button: true }
    const chip = chips.find((c) => !c.more && x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h)
    if (chip) return { event: chip.e }
    const col = Math.floor((x - X0) / COL_W)
    const row = Math.floor((y - Y_GRID) / ROW_H)
    if (col < 0 || col > 6 || row < 0 || row > 3) return null
    return { day: keyOf(days[row * 7 + col]) }
  }
  return (
    <group position={position}>
      <mesh position-z={-0.03} onClick={(ev) => (ev.stopPropagation(), cameraApi.touchWall(), cameraApi.wallFocused() !== 'calendar' && cameraApi.focusWall('calendar'))}>
        <boxGeometry args={[width + 0.2, height + 0.2, 0.08]} />
        <meshStandardMaterial color="#1c1c1f" roughness={0.35} />
      </mesh>
      <mesh
        position-z={0.015}
        onPointerMove={(ev) => (ev.stopPropagation(), (document.body.style.cursor = cameraApi.wallFocused() !== 'calendar' || hit(ev) ? 'pointer' : ''))}
        onPointerOut={() => (document.body.style.cursor = '')}
        onClick={(ev) => {
          ev.stopPropagation()
          cameraApi.touchWall()
          // The first click zooms in on the wall; once there, an event opens its card.
          if (cameraApi.wallFocused() !== 'calendar') return cameraApi.focusWall('calendar')
          const x = ev.uv.x * CW
          const y = (1 - ev.uv.y) * CH
          if (inside(BUTTONS.up, x, y)) return setShift((n) => n - 1)
          if (inside(BUTTONS.down, x, y)) return setShift((n) => n + 1)
          if (inside(BUTTONS.today, x, y)) return setShift(0)
          const found = hit(ev)
          if (found?.event) openDeal(found.event.dealId)
          else if (found?.day) setState({ calendarDay: found.day })
        }}
      >
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </group>
  )
}

