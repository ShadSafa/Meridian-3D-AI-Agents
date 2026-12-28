import { PACK } from '../pack'
import { useEffect, useMemo } from 'react'
import { useTexture } from '@react-three/drei'
import { SRGBColorSpace } from 'three'
import { FLOOR_SEATS } from '../config'
import { LAYOUT } from '../data/team'
import { timeAgo } from '../lib/stats'
import { useNow } from '../lib/useNow'
import { useStore } from '../store'
import { PALETTE, useAccent } from './materials'
import StaticBatch from './StaticBatch'
import { useLightMood } from './useLightMood'
import { CoffeeSteam, SwayingPlant } from './Ambient'
import CalendarScreen from './CalendarScreen'
import { cameraApi } from './cameraApi'
import FilingCabinet from './FilingCabinet'
import { CABINET, deskOf, deskSeat, headSeat } from './nav'
import { brandText, canvasTexture, floorTexture, skylineTexture, UI_FONT } from './textures'
import { DecorPieces, Season } from './Decor'
import { FLOOR_TONES, LIGHT_LEVELS, officeKey, officeOf, wallColors } from '../officeLook'
import {
  Bookshelf,
  Chair,
  CoffeeStation,
  CoffeeTable,
  Desk,
  ExecDesk,
  GlassWall,
  Plant,
  Sofa,
  WallClock,
  WallText,
  WaterCooler,
} from './Furniture'

const { w: W, d: D } = LAYOUT.floor
const H = LAYOUT.wallHeight
const { cabin } = LAYOUT

function Window({ position, seed, dim = 1 }) {
  const tint = `#${Math.round(255 * dim).toString(16).padStart(2, '0').repeat(3)}`
  const texture = useMemo(() => skylineTexture(seed), [seed])
  useEffect(() => () => texture.dispose(), [texture])
  return (
    <group position={position} rotation-y={Math.PI / 2}>
      <mesh>
        <planeGeometry args={[3, 2.6]} />
        <meshBasicMaterial map={texture} color={tint} />
      </mesh>
      {[
        [0, 1.33, 3.16, 0.07],
        [0, -1.33, 3.16, 0.07],
        [1.54, 0, 0.07, 2.7],
        [-1.54, 0, 0.07, 2.7],
        [0, 0, 0.05, 2.6],
      ].map(([x, y, w, h], i) => (
        <mesh key={i} position={[x, y, 0.03]}>
          <boxGeometry args={[w, h, 0.06]} />
          <meshStandardMaterial color="#ffffff" roughness={0.3} />
        </mesh>
      ))}
    </group>
  )
}

// The client's logo on the wall when one is set; it replaces the wordmark.
function BrandLogo({ url }) {
  const texture = useTexture(url, (t) => {
    t.colorSpace = SRGBColorSpace
  })
  const ratio = texture.image ? texture.image.width / texture.image.height : 5
  const w = Math.min(3.2, 0.8 * ratio)
  return (
    <mesh position={[-W / 2 + 0.03, 3.05, -0.3]} rotation-y={Math.PI / 2}>
      <planeGeometry args={[w, w / ratio]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} />
    </mesh>
  )
}

function Brand({ c }) {
  const logo = useStore((s) => s.settings.logo?.light)
  return logo ? <BrandLogo url={logo} /> : <WordMark c={c} />
}

function WordMark({ c }) {
  const accent = useAccent()
  const wordmark = useStore((s) => s.settings.wordmark)
  const texture = useMemo(() => brandText(wordmark, { ink: c.ink, accent }), [wordmark, c.ink, accent])
  useEffect(() => () => texture.dispose(), [texture])
  return (
    <mesh position={[-W / 2 + 0.03, 3.05, -0.3]} rotation-y={Math.PI / 2}>
      <planeGeometry args={[3.2, 0.8]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} />
    </mesh>
  )
}

// The TV in Neon's office: a live feed of what the AI reps are doing.
// A click on the screen: zoom in on the wall (the calendar and this screen), centred.
const zoomWall = (ev) => {
  ev.stopPropagation()
  cameraApi.touchWall()
  if (cameraApi.wallFocused() !== 'calendar') cameraApi.focusWall('calendar')
}

function CommandScreen() {
  const log = useStore((s) => s.agentLog)
  const roster = useStore((s) => s.members.map((m) => `${m.id}:${m.name}:${m.color}`).join('|'))
  const accent = useAccent()
  const now = useNow(30000)
  const reps = useMemo(
    () => Object.fromEntries(roster.split('|').map((r) => r.split(':')).map(([id, name, color]) => [id, { name, color }])),
    [roster],
  )
  const texture = useMemo(
    () =>
      canvasTexture(1024, 576, (ctx, w) => {
        ctx.fillStyle = '#161618'
        ctx.fillRect(0, 0, w, 576)
        ctx.fillStyle = '#9a9aa1'
        ctx.font = `600 30px ${UI_FONT}`
        ctx.fillText('AI WORKFORCE · LIVE', 48, 66)
        ctx.fillStyle = accent
        ctx.beginPath()
        ctx.arc(w - 64, 56, 10, 0, Math.PI * 2)
        ctx.fill()
        const rows = log.slice(0, 6)
        if (!rows.length) {
          ctx.fillStyle = '#77777f'
          ctx.font = `500 30px ${UI_FONT}`
          ctx.fillText('Agents are warming up…', 48, 150)
        }
        rows.forEach((r, i) => {
          const y = 130 + i * 74
          const rep = reps[r.repId]
          ctx.fillStyle = rep?.color ?? accent
          ctx.beginPath()
          ctx.arc(66, y - 10, 14, 0, Math.PI * 2)
          ctx.fill()
          ctx.fillStyle = '#ffffff'
          ctx.font = `700 28px ${UI_FONT}`
          ctx.fillText(`${rep?.name ?? 'Agent'} · ${r.title}`, 100, y)
          ctx.fillStyle = '#8c8c95'
          ctx.font = `500 22px ${UI_FONT}`
          ctx.fillText(`${r.company} · ${timeAgo(r.at, now)}`, 100, y + 30)
        })
      }),
    [log, reps, accent, now],
  )
  useEffect(() => () => texture.dispose(), [texture])
  return (
    <group position={[8.55, 2.75, -D / 2 + 0.06]} scale={0.79}>
      <mesh position-z={-0.03} onClick={zoomWall} onPointerOver={() => (document.body.style.cursor = 'pointer')} onPointerOut={() => (document.body.style.cursor = '')}>
        <boxGeometry args={[3.3, 1.9, 0.08]} />
        <meshStandardMaterial color="#1c1c1f" roughness={0.35} />
      </mesh>
      <mesh position-z={0.015} onClick={zoomWall} onPointerOver={() => (document.body.style.cursor = 'pointer')} onPointerOut={() => (document.body.style.cursor = '')}>
        <planeGeometry args={[3.1, 1.74]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </group>
  )
}

function WoodFloor({ floor }) {
  const spec = FLOOR_TONES[floor] ?? FLOOR_TONES.wood
  const texture = useMemo(() => {
    const t = floorTexture(spec)
    t.repeat.set(W / 2.4, D / 2.4)
    return t
  }, [spec])
  useEffect(() => () => texture.dispose(), [texture])
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={0.001} receiveShadow>
      <planeGeometry args={[W, D]} />
      {/* The board joints and grain read as a faint relief, and a thin gloss catches the window light. */}
      <meshPhysicalMaterial map={texture} bumpMap={texture} bumpScale={spec.tones ? 1.1 : 0.5} roughness={spec.roughness} metalness={0.02} clearcoat={spec.tones ? 0.28 : 0} clearcoatRoughness={0.45} />
    </mesh>
  )
}

function Shell({ c, floor, dim }) {
  return (
    <>
      <mesh position={[0, -0.1, 0]} receiveShadow>
        <boxGeometry args={[W, 0.2, D]} />
        <meshStandardMaterial color="#a57c57" roughness={0.7} />
      </mesh>
      <WoodFloor floor={floor} />

      <mesh position={[0, H / 2, -D / 2 - 0.1]} receiveShadow>
        <boxGeometry args={[W + 0.4, H, 0.2]} />
        <meshPhysicalMaterial color={c.wall} roughness={0.25} transparent opacity={0.42} depthWrite={false} clearcoat={0.6} />
      </mesh>
      <mesh position={[-3.2, H / 2, -D / 2 + 0.005]} receiveShadow>
        <boxGeometry args={[9.4, H, 0.01]} />
        <meshPhysicalMaterial color={c.accentWall} roughness={0.3} transparent opacity={0.6} depthWrite={false} />
      </mesh>
      <mesh position={[-W / 2 - 0.1, H / 2, 0]} receiveShadow>
        <boxGeometry args={[0.2, H, D]} />
        <meshPhysicalMaterial color={c.wall} roughness={0.25} transparent opacity={0.42} depthWrite={false} clearcoat={0.6} />
      </mesh>
      <mesh position={[0, 0.07, -D / 2 + 0.02]}>
        <boxGeometry args={[W, 0.14, 0.04]} />
        <meshStandardMaterial color={c.trim} roughness={0.6} />
      </mesh>
      <mesh position={[-W / 2 + 0.02, 0.07, 0]}>
        <boxGeometry args={[0.04, 0.14, D]} />
        <meshStandardMaterial color={c.trim} roughness={0.6} />
      </mesh>

      <Window position={[-W / 2 + 0.02, 2.5, -3.9]} seed={3} dim={dim} />
      <Window position={[-W / 2 + 0.02, 2.5, 3.3]} seed={7} dim={dim} />
      <Brand c={c} />
      <WallText text={PACK.wallTagline} color={c.muted} position={[-W / 2 + 0.03, 2.3, -0.3]} rotation={[0, Math.PI / 2, 0]} width={3.2} size={64} weight={600} />
    </>
  )
}

function Workstations() {
  const colors = useStore((s) => s.members.slice(0, FLOOR_SEATS).map((m) => m.color).join(','))
  const items = useStore((s) => s.members.slice(0, FLOOR_SEATS).map((m) => m.deskItem || '-').join(',')).split(',')
  const list = colors.split(',')
  return Array.from({ length: FLOOR_SEATS }, (_, i) => {
    const desk = deskOf(i)
    const seat = deskSeat(i)
    const color = list[i] || '#d9d9de'
    return (
      <group key={i}>
        <Desk position={[desk.x, 0, desk.z]} color={color} variant={i} item={items[i] === '-' ? '' : items[i]} />
        <Chair position={[seat.x, 0, seat.z]} yaw={seat.yaw} color={color} />
      </group>
    )
  })
}

function NeonOffice({ c }) {
  const accent = useAccent()
  const x1 = W / 2
  const z0 = -D / 2
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[(cabin.x0 + x1) / 2, 0.004, (cabin.z1 + z0) / 2]} receiveShadow>
        <planeGeometry args={[x1 - cabin.x0, cabin.z1 - z0]} />
        <meshStandardMaterial color={c.zone} roughness={0.9} />
      </mesh>
      <GlassWall from={[cabin.x0, cabin.z1]} to={[cabin.doorX - 0.45, cabin.z1]} />
      <GlassWall from={[cabin.doorX + 0.45, cabin.z1]} to={[x1, cabin.z1]} />
      <GlassWall from={[cabin.x0, z0]} to={[cabin.x0, cabin.z1]} />
      <WallText text={PACK.head.role.replace(/^AI /, "").trim().toLowerCase() === PACK.head.name.trim().toLowerCase() ? PACK.head.name : `${PACK.head.name} · ${PACK.head.role.replace(/^AI /, "")}`} color={c.text} position={[7.6, 2.35, cabin.z1 + 0.03]} width={2.4} size={70} weight={700} />
      <ExecDesk position={[cabin.desk.x, 0, cabin.desk.z]} accent={accent} />
      <Chair position={[headSeat.x, 0, headSeat.z]} color={accent} scale={1.15} />
      <Bookshelf position={[9.45, 0, -4.2]} rotation={-Math.PI / 2} />
      <Plant position={[5, 0, -5.9]} scale={0.9} />
      <CommandScreen />
      <CalendarScreen position={[5.9, 2.75, -D / 2 + 0.06]} width={2.4} wall={c.accentWall} />
    </>
  )
}

export default function Office() {
  const office = officeOf({ office: useStore((s) => s.settings.office) })
  const mood = useLightMood(office.light)
  const c = { ...PALETTE, ...wallColors(office.wall) }
  const accent = useAccent()
  const colors = useStore((s) => s.members.slice(0, FLOOR_SEATS).map((m) => m.color).join(','))
  const deskItems = useStore((s) => s.members.slice(0, FLOOR_SEATS).map((m) => m.deskItem || '-').join(','))
  return (
    <>
      <StaticBatch key={`${colors}|${deskItems}|${accent}|${officeKey(office)}`}>
        <Shell c={c} floor={office.floor} dim={LIGHT_LEVELS[mood].window} />
        <Workstations />
        <NeonOffice c={c} />

        <group position={[-7.4, 0, 4.2]}>
          <mesh rotation-x={-Math.PI / 2} position={[0, 0.005, 0.5]} scale={[1.65, 1, 1]} receiveShadow>
            <circleGeometry args={[1.5, 48]} />
            <meshStandardMaterial color={c.zone} roughness={0.95} />
          </mesh>
          <Sofa position={[0, 0, 0]} />
          <CoffeeTable position={[0, 0, 1.45]} />
        </group>
        <CoffeeStation position={[-W / 2 + 0.4, 0, 1.6]} rotation={Math.PI / 2} />
        <WaterCooler position={[-W / 2 + 0.45, 0, -1]} />
      </StaticBatch>

      <DecorPieces decor={office.decor} />
      <Season kind={office.season} />
      <WallClock position={[2.2, 3.3, -D / 2 + 0.02]} ink="#2A2A2E" />
      <CoffeeSteam position={[-W / 2 + 0.4, 1.52, 2.05]} />
      <SwayingPlant position={[-9.3, 0, -5.9]} scale={1.1} />
      <SwayingPlant position={[-9.3, 0, 5.9]} scale={1} seed={2} />
      <SwayingPlant position={[3.6, 0, -5.95]} scale={1} seed={3} />
      <SwayingPlant position={[9.4, 0, 5.9]} scale={1} seed={4} />
      {office.season !== 'christmas' && <SwayingPlant position={[3.4, 0, 5.9]} scale={0.85} seed={5} />}
      {/* Faces the same way as the sofa, towards the camera. */}
      <FilingCabinet position={[CABINET.x, 0, CABINET.z]} rotation={CABINET.yaw} />
    </>
  )
}
