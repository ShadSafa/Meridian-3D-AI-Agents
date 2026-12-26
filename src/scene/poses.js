import { MathUtils } from 'three'

const { damp } = MathUtils
const SIT = -1.45

// Each pose returns target joint angles: [rotation.x, rotation.z] per arm,
// rotation.x per leg, head pitch/yaw and a vertical body bob.
const POSES = {
  type: (t) => {
    // Bursts of fast typing with short pauses, the hands out of step.
    const burst = Math.min(1, Math.max(0, 0.5 + Math.sin(t * 0.9) * 1.2))
    const a = 0.02 + 0.07 * burst
    return {
      legs: [SIT, SIT],
      armL: [-1.15 + Math.sin(t * 17) * a, 0.16],
      armR: [-1.15 + Math.sin(t * 13 + 2) * a, -0.16],
      head: [0.14 + Math.sin(t * 0.7) * 0.04 + (1 - burst) * 0.04, Math.sin(t * 0.4) * 0.15],
      bob: 0,
    }
  },
  call: (t) => ({
    legs: [SIT, SIT],
    armL: [-1.1 + Math.sin(t * 9) * 0.05, 0.16],
    armR: [-2.9, 0.35],
    head: [-0.05, -0.15 + Math.sin(t * 0.9) * 0.25],
    bob: 0,
  }),
  talk: (t) => ({
    legs: [SIT, SIT],
    armL: [-1.1 + Math.sin(t * 14) * 0.07, 0.16],
    armR: [-1.55 + Math.sin(t * 3) * 0.3, -0.35 + Math.sin(t * 2.2) * 0.15],
    head: [0.02 + Math.sin(t * 4) * 0.05, 0.25 + Math.sin(t * 0.8) * 0.2],
    bob: 0,
  }),
  cheer: (t) => ({
    legs: [SIT + Math.sin(t * 14) * 0.2, SIT - Math.sin(t * 14) * 0.2],
    armL: [-2.9 + Math.sin(t * 14) * 0.2, -0.45],
    armR: [-2.9 + Math.sin(t * 14 + 1) * 0.2, 0.45],
    head: [-0.25, 0],
    bob: Math.abs(Math.sin(t * 10)) * 0.08,
  }),
  listen: (t) => ({
    legs: [SIT, SIT],
    armL: [-0.55, 0.12],
    armR: [-0.55, -0.12],
    head: [-0.42, 0.5 + Math.sin(t * 2) * 0.05],
    bob: 0,
  }),
  relax: (t) => ({
    legs: [SIT, SIT],
    armL: [-0.55, 0.14],
    armR: [-0.55, -0.14],
    head: [-0.04 + Math.sin(t * 0.6) * 0.03, Math.sin(t * 0.35) * 0.3],
    bob: 0,
  }),
  // Resting on the couch with a cigarette: now and then a drag, then a puff of smoke.
  smoke: (t) => {
    const c = (t % 8) / 8
    const up = Math.min(1, Math.max(0, Math.sin(c * Math.PI * 2 - 0.4) * 2.2))
    return {
      legs: [SIT, SIT],
      armL: [-0.55, 0.14],
      armR: [-0.55 - up * 1.55, -0.12 - up * 0.2],
      head: [-0.04 - up * 0.05 + Math.sin(t * 0.6) * 0.03, Math.sin(t * 0.35) * 0.3 * (1 - up)],
      bob: 0,
    }
  },
  // The same drag-and-puff, standing (the Look preview).
  smokeStand: (t) => {
    const c = (t % 6) / 6
    const up = Math.min(1, Math.max(0, Math.sin(c * Math.PI * 2 - 0.4) * 2.2))
    return {
      legs: [0, 0],
      armL: [0.05, -0.1],
      armR: [-0.3 - up * 1.8, -0.15 - up * 0.2],
      head: [-0.05 - up * 0.06, Math.sin(t * 0.5) * 0.15 * (1 - up)],
      bob: 0,
    }
  },
  meeting: (t) => ({
    legs: [SIT, SIT],
    armL: [-1.0, 0.12],
    armR: [-1.0 + Math.max(0, Math.sin(t * 0.8)) * -0.9, -0.12],
    head: [0.05, Math.sin(t * 0.5) * 0.4],
    bob: 0,
  }),
  briefing: () => ({
    legs: [SIT, SIT],
    armL: [-1.0, 0.12],
    armR: [-1.0, -0.12],
    head: [-0.5, 0],
    bob: 0,
  }),
  walk: (t) => {
    const s = Math.sin(t * 11)
    return {
      legs: [s * 0.65, -s * 0.65],
      armL: [-s * 0.55, -0.08],
      armR: [s * 0.55, 0.08],
      head: [0, 0],
      bob: Math.abs(s) * 0.035,
    }
  },
  sip: (t) => ({
    legs: [0, 0],
    armL: [0.05, -0.1],
    armR: [-2.15 + Math.max(0, Math.sin(t * 1.3)) * 0.35, -0.3],
    head: [-0.05 + Math.max(0, Math.sin(t * 1.3)) * -0.1, 0.2],
    bob: 0,
  }),
  stand: (t) => ({
    legs: [0, 0],
    armL: [0.05, -0.1],
    armR: [0.05, 0.1],
    head: [-0.1, Math.sin(t * 0.6) * 0.15],
    bob: 0,
  }),
  standTalk: (t) => ({
    legs: [0, 0],
    armL: [-0.6 + Math.sin(t * 3) * 0.25, -0.2],
    armR: [-0.9 + Math.sin(t * 2.4 + 1) * 0.3, 0.25],
    head: [-0.12 + Math.sin(t * 4) * 0.04, Math.sin(t * 0.9) * 0.15],
    bob: 0,
  }),
  meetingTalk: (t) => ({
    legs: [SIT, SIT],
    armL: [-1.2 + Math.sin(t * 3) * 0.3, 0.1],
    armR: [-1.5 + Math.sin(t * 2.3 + 1) * 0.35, -0.25],
    head: [-0.05 + Math.sin(t * 4) * 0.05, Math.sin(t * 0.8) * 0.2],
    bob: 0,
  }),
  wave: (t) => ({
    legs: [0, 0],
    armL: [0, -0.08],
    armR: [-2.75, 0.35 + Math.sin(t * 8) * 0.35],
    head: [0, Math.sin(t * 1.2) * 0.2],
    bob: 0,
  }),
  champion: (t) => ({
    legs: [0, 0],
    armL: [-2.85 + Math.sin(t * 6) * 0.15, -0.5],
    armR: [-2.85 + Math.sin(t * 6 + 1.5) * 0.15, 0.5],
    head: [-0.15, 0],
    bob: Math.abs(Math.sin(t * 3)) * 0.05,
  }),
}

// The humanoid figure has an elbow and a knee. The poses give one angle per arm and per leg (made for the one-piece
// cartoon limbs); this splits each into upper and lower parts so the hand lands where the pose means it to.
function arm(a) {
  if (a >= 0) return [a, -0.15] // swinging back: the elbow stays slightly bent
  const w = Math.min(1, Math.max(0, (-a - 1.4) / 1.0)) // 0 for a desk reach, 1 for a raised arm
  const upper = a * (0.45 + 0.15 * w)
  return [upper, Math.min(-0.15, a * (0.85 - 0.45 * w))]
}
const knee = (h) => (h < -0.9 ? 1.5 : Math.max(0, h) * 1.2 + 0.05)
const HIP_STAND = 0.76
const SEAT_HIP = 0.34

export function applyPose(rig, name, t, dt) {
  if (!rig?.body) return
  const p = POSES[name](t)
  const k = name === 'walk' ? 12 : 8 // softer, so sitting down and standing up ease in and out
  if (rig.root) {
    // Humanoid: bend the knees and elbows, and lower the hips onto the seat when sitting.
    const sitting = p.legs[0] < -0.9
    rig.root.position.y = damp(rig.root.position.y, sitting ? SEAT_HIP - HIP_STAND : 0, 10, dt)
    rig.kneeL.rotation.x = damp(rig.kneeL.rotation.x, knee(p.legs[0]), k, dt)
    rig.kneeR.rotation.x = damp(rig.kneeR.rotation.x, knee(p.legs[1]), k, dt)
    const [uL, fL] = arm(p.armL[0])
    const [uR, fR] = arm(p.armR[0])
    rig.armL.rotation.x = damp(rig.armL.rotation.x, uL, k, dt)
    rig.armR.rotation.x = damp(rig.armR.rotation.x, uR, k, dt)
    rig.foreL.rotation.x = damp(rig.foreL.rotation.x, fL, k, dt)
    rig.foreR.rotation.x = damp(rig.foreR.rotation.x, fR, k, dt)
  }
  rig.legL.rotation.x = damp(rig.legL.rotation.x, p.legs[0], k, dt)
  rig.legR.rotation.x = damp(rig.legR.rotation.x, p.legs[1], k, dt)
  if (!rig.root) rig.armL.rotation.x = damp(rig.armL.rotation.x, p.armL[0], k, dt)
  rig.armL.rotation.z = damp(rig.armL.rotation.z, p.armL[1], k, dt)
  if (!rig.root) rig.armR.rotation.x = damp(rig.armR.rotation.x, p.armR[0], k, dt)
  rig.armR.rotation.z = damp(rig.armR.rotation.z, p.armR[1], k, dt)
  rig.head.rotation.x = damp(rig.head.rotation.x, p.head[0], 6, dt)
  rig.head.rotation.y = damp(rig.head.rotation.y, p.head[1], 6, dt)
  const ph = (rig.__ph ??= Math.random() * 100)
  const u = t + ph
  rig.body.position.y = damp(rig.body.position.y, p.bob + Math.sin(u * 1.7) * 0.006, 18, dt)

  const excited = name === 'cheer' || name === 'champion'
  const curious = name === 'listen' || name === 'briefing' || name === 'stand'
  if (rig.smile) rig.smile.visible = !excited
  if (rig.mouthOpen) rig.mouthOpen.visible = excited
  if (rig.brows) rig.brows.position.y = damp(rig.brows.position.y, (excited ? 0.02 : curious ? 0.01 : 0) + browLift(name, u), 10, dt)
  if (rig.phone) rig.phone.visible = name === 'call'
  if (rig.cup) rig.cup.visible = name === 'sip'
  if (rig.cig) rig.cig.visible = name.startsWith('smoke')
  if (rig.smoke) {
    rig.smoke.visible = name.startsWith('smoke')
    if (name.startsWith('smoke')) {
      // Vape clouds are bigger, rise higher and linger longer.
      const vape = rig.smoke.userData?.vape
      rig.smoke.children.forEach((puff, i) => {
        const age = (t * (vape ? 0.17 : 0.28) + i / 3) % 1
        puff.position.set(Math.sin(age * 6 + i) * (vape ? 0.09 : 0.05), age * (vape ? 0.95 : 0.5), age * (vape ? 0.2 : 0.1))
        puff.scale.setScalar((vape ? 0.9 : 0.5) + age * (vape ? 2.4 : 1.3))
        puff.material.opacity = (vape ? 0.6 : 0.5) * (1 - age)
      })
    }
  }
  alive(rig, name, p, u, dt)
}

const TALKING = new Set(['talk', 'call', 'standTalk', 'meetingTalk'])
const LISTENING = new Set(['listen', 'briefing', 'meeting'])
const STANDING = new Set(['stand', 'standTalk', 'smokeStand', 'wave', 'sip'])
const hash = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

// Brows lift when someone has just looked up, and bob while they talk.
function browLift(name, u) {
  const talk = TALKING.has(name) ? Math.max(0, Math.sin(u * 5.3)) * 0.006 : 0
  return talk + Math.max(0, Math.sin(u * 0.9)) ** 6 * 0.008
}

// The small things that make a figure feel alive: breathing, a lean, a head tilt, eyes that glance
// around (down at the screen when typing), brows that move, and a mouth that moves while talking.
function alive(rig, name, p, u, dt) {
  const standing = STANDING.has(name)
  // A gentle sway; standing figures shift their weight, listeners tilt their heads.
  rig.body.rotation.z = damp(rig.body.rotation.z, standing ? Math.sin(u * 0.45) * 0.025 : 0, 4, dt)
  rig.body.rotation.x = damp(rig.body.rotation.x, name === 'type' ? 0.05 + Math.sin(u * 0.6) * 0.02 : name === 'listen' ? 0.04 : Math.sin(u * 0.8) * 0.006, 4, dt)
  const tilt = LISTENING.has(name) ? 0.1 + Math.sin(u * 0.7) * 0.03 : Math.sin(u * 0.33) * 0.03
  rig.head.rotation.z = damp(rig.head.rotation.z, tilt, 5, dt)

  if (rig.eyes) {
    // Eyes look somewhere new every second or two; down at the keyboard while typing.
    const slot = Math.floor(u / 1.6)
    const r1 = hash(slot), r2 = hash(slot + 50)
    const toScreen = name === 'type'
    const gx = toScreen ? (r1 - 0.5) * 0.012 : (r1 - 0.5) * 0.03
    const gy = toScreen ? -0.011 : (r2 - 0.5) * 0.014 - (LISTENING.has(name) ? 0.004 : 0)
    rig.__eyeY ??= rig.eyes.position.y
    rig.eyes.position.x = damp(rig.eyes.position.x, gx, 14, dt)
    rig.eyes.position.y = damp(rig.eyes.position.y, rig.__eyeY + gy, 14, dt)
  }
  if (rig.fingers) {
    // Typing: each finger taps on its own beat; at rest the fingers curl a little.
    const typing = name === 'type'
    const burst = Math.min(1, Math.max(0, 0.5 + Math.sin(u * 0.9) * 1.2))
    rig.fingers.forEach((hand, side) =>
      hand.forEach((f, i) => {
        if (!f) return
        const tap = typing ? Math.max(0, Math.sin(u * (15 + i * 2.1 + side * 1.3) + i * 1.9)) * 0.55 * burst : 0
        f.rotation.x = damp(f.rotation.x, 0.1 + tap, 25, dt)
      }),
    )
  }
  if (rig.smile && rig.mouthOpen && TALKING.has(name)) {
    // Speech: the mouth opens and closes in an uneven rhythm.
    const open = Math.sin(u * 9) + Math.sin(u * 5.3 + 1) > 0.3
    rig.mouthOpen.visible = open
    rig.smile.visible = !open
    rig.mouthOpen.scale.setScalar(0.55 + 0.35 * (0.5 + 0.5 * Math.sin(u * 7)))
  } else if (rig.mouthOpen) {
    rig.mouthOpen.scale.setScalar(1)
  }
}

export function blink(rig, t) {
  if (!rig?.eyes) return
  // Each figure blinks on its own rhythm, now and then twice in a row.
  const u = t + (rig.__ph ?? 0)
  const slot = Math.floor(u / 3.4)
  const at = 0.5 + hash(slot) * 2.5
  const d = u - slot * 3.4
  const dbl = hash(slot + 9) > 0.7 ? 0.28 : -1
  const closed = (d > at && d < at + 0.12) || (dbl > 0 && d > at + dbl && d < at + dbl + 0.12)
  rig.eyes.scale.y = closed ? 0.1 : 1
}
