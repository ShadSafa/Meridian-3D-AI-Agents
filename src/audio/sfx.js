// Office sounds through the Web Audio API. Off by default: the person turns them on (speaker button, or Settings).
// Browsers only start audio after a click, so the audio context is made on the first click or key press.
import { DEFAULT_SOUND, RECIPES } from './recipes'

const KEY = 'meridian.sound'
const load = () => {
  try {
    return { ...DEFAULT_SOUND, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    return { ...DEFAULT_SOUND }
  }
}
let prefs = load()
const listeners = new Set()
let ctx = null
let master = null
let hum = null
let ticker = null
let busyCount = () => 0

export const getSound = () => prefs
export const subscribeSound = (fn) => (listeners.add(fn), () => listeners.delete(fn))
export function setSound(patch) {
  prefs = { ...prefs, ...patch }
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs))
  } catch {
    /* private mode: the choice lasts until reload */
  }
  if (master) master.gain.value = prefs.volume
  if (prefs.on) unlock()
  syncAmbience()
  listeners.forEach((fn) => fn())
}
// How many reps are working right now: the keyboard hum gets busier with it.
export const setBusyCounter = (fn) => {
  busyCount = fn
}

function unlock() {
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)
  if (!AC) return false
  if (!ctx) {
    ctx = new AC()
    master = ctx.createGain()
    master.gain.value = prefs.volume
    master.connect(ctx.destination)
  }
  if (ctx.state === 'suspended' && !document.hidden) ctx.resume()
  return true
}
if (typeof document !== 'undefined') {
  const first = () => prefs.on && unlock() && syncAmbience()
  document.addEventListener('pointerdown', first)
  document.addEventListener('keydown', first)
  // Nothing plays in a tab nobody is looking at.
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return
    if (document.hidden) ctx.suspend()
    else if (prefs.on) ctx.resume()
  })
}

let noiseBuf = null
const noise = () => {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  return noiseBuf
}

function play(name, at = 0) {
  const r = RECIPES[name]
  if (!r || !ctx || ctx.state !== 'running') return
  const t0 = ctx.currentTime + at
  for (const s of r.steps) {
    const start = t0 + s.t
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, start)
    // A swell (a whoosh) builds up to its peak and then falls away; a chime or click hits at once and decays.
    const rise = s.peak ? s.d * s.peak : 0.008
    g.gain.exponentialRampToValueAtTime(s.g, start + rise)
    g.gain.exponentialRampToValueAtTime(0.0001, start + s.d)
    g.connect(master)
    let src
    if (s.noise) {
      src = ctx.createBufferSource()
      src.buffer = noise()
      const f = ctx.createBiquadFilter()
      f.type = 'bandpass'
      f.Q.value = s.q ?? 1.2
      f.frequency.setValueAtTime(s.from, start)
      f.frequency.exponentialRampToValueAtTime(s.to, start + s.d)
      src.connect(f)
      f.connect(g)
    } else {
      src = ctx.createOscillator()
      src.type = s.type ?? 'sine'
      const [a, b] = Array.isArray(s.f) ? s.f : [s.f, s.f]
      src.frequency.setValueAtTime(a, start)
      if (b !== a) src.frequency.exponentialRampToValueAtTime(b, start + s.d)
      src.connect(g)
    }
    src.start(start)
    src.stop(start + s.d + 0.05)
  }
}

export function playSfx(name) {
  const r = RECIPES[name]
  if (!r || !prefs.on || !prefs[r.channel]) return
  if (!ctx && !unlock()) return
  play(name)
}

// Ambience: a quiet room tone, and keyboard ticks that come faster when more reps are working.
function syncAmbience() {
  const want = Boolean(prefs.on && prefs.ambience && ctx)
  if (want && !hum) {
    const src = ctx.createBufferSource()
    src.buffer = noise()
    src.loop = true
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = 380
    const g = ctx.createGain()
    g.gain.value = 0.05
    src.connect(f)
    f.connect(g)
    g.connect(master)
    src.start()
    hum = { src, g }
    const tick = () => {
      if (ctx?.state === 'running' && !document.hidden) play('key')
      ticker = setTimeout(tick, Math.max(120, 1400 / (1 + busyCount() * 1.5)) * (0.5 + Math.random()))
    }
    tick()
  }
  if (!want && hum) {
    try {
      hum.src.stop()
    } catch {
      /* already stopped */
    }
    hum = null
    clearTimeout(ticker)
  }
}
