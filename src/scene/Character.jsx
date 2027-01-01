import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import Chibi from './Chibi'
import { useAccent } from './materials'
import { applyPose, blink } from './poses'
import { isOnCall } from '../calls'
import { MathUtils } from 'three'
import { SOFA_SEAT_HEIGHT, claimSofa, dampAngle, placeOf, positions, releaseSofa, route, walking } from './nav'
import { getState, openAgentMenu, selectMember, updateMember, useStore } from '../store'
import { fmtMetric, fmtMetricShort, seeded, statusOf } from '../lib/stats'
import { useNow } from '../lib/useNow'
import { useLabelReady } from './useLabelReady'

const SPEED = 2.4

// The last win is kept with the rep, so after a refresh it would replay for an old sale: only wins since the page opened get the burst.
const PAGE_LOADED = Date.now()

function DealBurst({ seed, color, amount }) {
  const group = useRef()
  const ripple = useRef()
  const born = useRef(null)
  const parts = useMemo(() => {
    const rnd = seeded(seed)
    return Array.from({ length: 18 }, (_, i) => ({
      v: [(rnd() - 0.5) * 2.4, 2 + rnd() * 2.2, (rnd() - 0.5) * 2.4],
      size: 0.035 + rnd() * 0.04,
      spin: rnd() * 10,
      gold: i % 3 === 0,
    }))
  }, [seed])

  useFrame((state) => {
    const g = group.current
    if (!g) return
    born.current ??= state.clock.elapsedTime
    const age = state.clock.elapsedTime - born.current
    g.visible = age < 1.6
    ripple.current.visible = age < 1.3
    if (ripple.current.visible) {
      ripple.current.scale.setScalar(0.4 + age * 2)
      ripple.current.material.opacity = 0.6 * (1 - age / 1.3)
    }
    if (!g.visible) return
    g.children.forEach((child, i) => {
      const p = parts[i]
      child.position.set(p.v[0] * age, 1.2 + p.v[1] * age - 4.5 * age * age, p.v[2] * age)
      child.rotation.set(p.spin * age, p.spin * age * 0.7, 0)
    })
  })

  return (
    <>
      <mesh ref={ripple} rotation-x={-Math.PI / 2} position-y={0.03}>
        <ringGeometry args={[0.85, 1, 48]} />
        <meshBasicMaterial color="#1f9d55" transparent depthWrite={false} />
      </mesh>
      <group ref={group}>
        {parts.map((p, i) => (
          <mesh key={i} scale={p.size}>
            <boxGeometry />
            <meshStandardMaterial color={p.gold ? '#f4c04e' : color} roughness={0.4} />
          </mesh>
        ))}
      </group>
      <Html position={[0, 2.05, 0]} center zIndexRange={[12, 0]} style={{ pointerEvents: 'none' }}>
        <div className="deal-pop">+{fmtMetric(amount)}</div>
      </Html>
    </>
  )
}

export function SpeechBody({ text, who }) {
  return (
    <div className="speech">
      {who && <b>{who}</b>}
      <p>{text}</p>
    </div>
  )
}

function seatedPose(s, m, place) {
  if (Date.now() < m.celebrateUntil) return 'cheer'
  if (place === 'cabin') return m.bubble ? 'standTalk' : 'stand'
  if (place === 'coffee') return 'sip'
  if (place === 'cabinet') return m.bubble ? 'standTalk' : 'stand'
  if (place === 'sofa') return m.bubble ? 'talk' : m.smoker === false ? 'relax' : 'smoke'
  if (m.bubble) return 'talk'
  if (s.nova.mode === 'guiding' && s.nova.targetId === m.id) return 'listen'
  if (m.working) return 'type'
  if (m.task === 'calling') return m.accessory === 'headset' ? 'talk' : 'call'
  return 'type'
}

export default function Character({ member, index }) {
  const accent = useAccent()
  const group = useRef()
  const rig = useRef(null)
  const selectRing = useRef()
  const boostRing = useRef()
  const nav = useRef(null)

  const labelReady = useLabelReady()
  const selected = useStore((s) => s.selectedId === member.id)
  const nova = useStore((s) => s.nova)
  const now = useNow(1000)
  const icon = isOnCall(member, now) ? '☎' : member.working ? '✦' : member.coffee ? '☕' : member.filing ? '▤' : member.lounge ? '☾' : null
  const status = member.working ? { label: member.working.label, tone: 'ai' } : statusOf(member, { nova }, now)

  const { skin, color, hair, hairColor, accessory, outfit, cigarette, smokeType, beard } = member
  const extrasKey = (member.extras ?? []).join()
  const look = useMemo(() => ({ skin, color, hair, hairColor, accessory, outfit, cigarette, smokeType, beard, extras: extrasKey ? extrasKey.split(',') : [] }), [skin, color, hair, hairColor, accessory, outfit, cigarette, smokeType, beard, extrasKey])

  useLayoutEffect(() => {
    const g = group.current
    const seat = placeOf(index, 'desk')
    g.position.set(seat.x, 0, seat.z)
    g.rotation.y = seat.yaw
    positions[member.id] = g.position
    nav.current = { at: 'desk', path: [], delay: 0, yaw: seat.yaw }
    return () => {
      delete positions[member.id]
      walking.delete(member.id)
      releaseSofa(member.id)
    }
  }, [member.id, index])

  useFrame((state, delta) => {
    const g = group.current
    const n = nav.current
    if (!g || !n) return
    const dt = Math.min(delta, 0.05)
    const t = state.clock.elapsedTime + index * 1.37
    const s = getState()
    const m = s.members[index]
    if (!m) return

    // Finish the current walk, then head wherever the rep is needed now.
    let goal = m.visiting ? 'cabin' : m.filing ? 'cabinet' : m.coffee ? 'coffee' : m.lounge && !m.working ? 'sofa' : 'desk'
    if (goal === 'sofa') {
      n.seat = claimSofa(m.id)
      if (n.seat === -1) goal = 'desk' // both seats taken
    } else if (n.at !== 'sofa') releaseSofa(m.id)
    if (!n.path.length && goal !== n.at) {
      if (n.at === 'sofa') releaseSofa(m.id)
      n.path = route(index, n.at, goal, n.seat)
      n.at = goal
      n.delay = 0
      walking.add(m.id)
    }
    if (n.delay > 0) n.delay -= dt

    let pose
    if (n.path.length && n.delay <= 0) {
      const wp = n.path[0]
      const dx = wp.x - g.position.x
      const dz = wp.z - g.position.z
      const dist = Math.hypot(dx, dz)
      const step = SPEED * dt
      if (dist > 0.01) n.yaw = Math.atan2(dx, dz)
      if (dist <= step) {
        g.position.x = wp.x
        g.position.z = wp.z
        n.path.shift()
        if (!n.path.length) walking.delete(m.id)
      } else {
        g.position.x += (dx / dist) * step
        g.position.z += (dz / dist) * step
      }
      pose = 'walk'
    } else if (!n.path.length) {
      n.yaw = placeOf(index, n.at, n.seat).yaw
      pose = seatedPose(s, m, n.at)
      if (n.at === 'cabinet' && !m.atCabinet) updateMember(m.id, { atCabinet: true })
    } else {
      pose = 'type'
    }

    // Sofa cushions sit higher than office chairs: rise as the last steps are taken.
    const onSofa = n.at === 'sofa' && n.path.length <= 1
    g.position.y = MathUtils.damp(g.position.y, onSofa ? SOFA_SEAT_HEIGHT : 0, 8, dt)
    g.rotation.y = dampAngle(g.rotation.y, n.yaw, 9, dt)
    applyPose(rig.current, pose, t, dt)
    blink(rig.current, t)

    if (selectRing.current) {
      selectRing.current.visible = s.selectedId === m.id
      selectRing.current.scale.setScalar(1 + Math.sin(t * 4) * 0.06)
    }
    if (boostRing.current) {
      boostRing.current.visible = Date.now() < m.guidedUntil || Boolean(m.working)
      boostRing.current.rotation.z += dt * 1.5
    }
  })

  return (
    <group
      ref={group}
      onClick={(e) => {
        e.stopPropagation()
        selectMember(member.id)
      }}
      onContextMenu={(e) => {
        e.stopPropagation()
        if (e.delta > 6) return // a right-drag pan, not a click
        e.nativeEvent.preventDefault()
        openAgentMenu({ x: e.nativeEvent.clientX, y: e.nativeEvent.clientY, kind: 'member', id: member.id })
      }}
      onPointerOver={(e) => {
        e.stopPropagation()
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        document.body.style.cursor = ''
      }}
    >
      <Chibi look={look} ref={rig} />
      <mesh ref={selectRing} rotation-x={-Math.PI / 2} position-y={0.015} visible={false}>
        <ringGeometry args={[0.46, 0.54, 48]} />
        <meshBasicMaterial color={member.color} transparent opacity={0.9} />
      </mesh>
      <mesh ref={boostRing} rotation-x={-Math.PI / 2} position-y={0.02} visible={false}>
        <ringGeometry args={[0.62, 0.67, 6]} />
        <meshBasicMaterial color={accent} transparent opacity={0.8} />
      </mesh>
      {/* One label that changes content. Swapping two separate <Html> elements
          (tag <-> bubble) made React throw removeChild errors and lose tags. */}
      {labelReady && (
        <Html position={[0, member.bubble ? 2.05 : 1.78, 0]} center zIndexRange={member.bubble ? [14, 0] : [10, 0]} style={{ pointerEvents: 'none' }}>
          {member.bubble ? (
            <SpeechBody text={member.bubble} who={member.name} />
          ) : (
            <div className={`tag tone-${status.tone}${selected ? ' is-selected' : ''}`} style={{ '--c': member.color }}>
              <i className={icon ? 'ico' : undefined}>{icon}</i>
              <b>{member.name}</b>
              <span>{member.working ? member.working.label : fmtMetricShort(member.sales)}</span>
            </div>
          )}
        </Html>
      )}
      {member.lastDeal && member.lastDeal.at > PAGE_LOADED - 10_000 && <DealBurst key={member.lastDeal.at} seed={member.lastDeal.at} color={member.color} amount={member.lastDeal.amount} />}
    </group>
  )
}
