import { memo, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { batchMeshes } from './batch'
import { COVERS } from '../data/lookOptions'
import { officeOf } from '../officeLook'
import { useStore } from '../store'

const UP = new THREE.Vector3(0, 1, 0)
const alignTo = (x, y, z) => new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(x, y, z).normalize())
const HEAD = 0.3
// z of the head surface at (x, y), so face parts sit right on the skin.
const onHead = (x, y, r = HEAD) => Math.sqrt(Math.max(0, r * r - x * x - y * y))
const shade = (hex, k) => new THREE.Color(hex).multiplyScalar(k)

// Red and white check of the shemagh, drawn once and shared by every rep who wears it.
let shemaghMap
function shemaghTexture() {
  if (shemaghMap) return shemaghMap
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  g.fillStyle = '#fbf7f2'
  g.fillRect(0, 0, 128, 128)
  g.fillStyle = '#c8222f'
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if ((x + y) % 2 === 0) g.fillRect(x * 8 + 1.5, y * 8 + 1.5, 5, 5)
  shemaghMap = new THREE.CanvasTexture(c)
  shemaghMap.wrapS = shemaghMap.wrapT = THREE.RepeatWrapping
  shemaghMap.repeat.set(4, 1)
  shemaghMap.anisotropy = 4
  shemaghMap.colorSpace = THREE.SRGBColorSpace
  return shemaghMap
}

// A waisted torso: broad shoulders, a narrower waist, a slight flare to the hips.
const TORSO = new THREE.LatheGeometry(
  [[0.158, 0.4], [0.148, 0.45], [0.14, 0.5], [0.152, 0.57], [0.17, 0.65], [0.176, 0.71], [0.15, 0.765], [0.085, 0.8], [0.0, 0.805]].map(([r, y]) => new THREE.Vector2(r, y)),
  28,
)

// Palm, four fingers and a thumb, so hands read as hands.
function Hand({ side, mat, fingers }) {
  return (
    <group position={[0, -0.255, 0]}>
      <mesh material={mat} scale={[1, 1.05, 0.78]}>
        <sphereGeometry args={[0.05, 14, 12]} />
      </mesh>
      {[-0.027, -0.009, 0.009, 0.027].map((x, i) => (
        <group key={x} ref={(g) => { fingers.current[i] = g }} position={[x, -0.04, 0.002]}>
          <mesh material={mat} position={[0, -0.022 - (i === 1 || i === 2 ? 0.006 : 0), 0]}>
            <capsuleGeometry args={[0.0125, 0.034, 3, 8]} />
          </mesh>
        </group>
      ))}
      <mesh material={mat} position={[-side * 0.05, -0.022, 0.016]} rotation={[0, 0, side * 0.6]}>
        <capsuleGeometry args={[0.0145, 0.03, 3, 8]} />
      </mesh>
    </group>
  )
}

const ROBES = { thobe: '#f4f1ea', abaya: '#202026' }
function useMaterials({ skin, color, hairColor, hair, outfit }, refined = false) {
  const mats = useMemo(
    () => ({
      scarf: new THREE.MeshStandardMaterial({ color: '#c8453b', roughness: 0.8 }),
      gold: new THREE.MeshStandardMaterial({ color: '#e0b64a', roughness: 0.25, metalness: 0.7 }),
      tie: new THREE.MeshStandardMaterial({ color, roughness: 0.4 }),
      skin: new THREE.MeshStandardMaterial({ color: skin, roughness: 0.5 }),
      skinShade: new THREE.MeshStandardMaterial({ color: shade(skin, 0.86), roughness: 0.5 }),
      shirt: new THREE.MeshStandardMaterial({ color: ROBES[outfit] ?? color, roughness: 0.45 }),
      shirtShade: new THREE.MeshStandardMaterial({ color: shade(ROBES[outfit] ?? color, 0.72), roughness: 0.5 }),
      hair: new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.55, side: THREE.DoubleSide }),
      brow: new THREE.MeshStandardMaterial({ color: COVERS.includes(hair) ? '#3a2416' : hairColor, roughness: 0.6 }),
      shemagh: new THREE.MeshStandardMaterial({ map: shemaghTexture(), roughness: 0.85, side: THREE.DoubleSide }),
      agal: new THREE.MeshStandardMaterial({ color: '#17171a', roughness: 0.55 }),
      pants: new THREE.MeshStandardMaterial({ color: '#2d3346', roughness: 0.7 }),
      shoe: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35 }),
      sole: new THREE.MeshStandardMaterial({ color, roughness: 0.4 }),
      eye: new THREE.MeshStandardMaterial({ color: '#1b1430', roughness: 0.1 }),
      lash: new THREE.MeshStandardMaterial({ color: '#120d1c', roughness: 0.4 }),
      mouth: new THREE.MeshStandardMaterial({ color: '#7a1f35', roughness: 0.6 }),
      lip: new THREE.MeshStandardMaterial({ color: shade('#c4747a', 0.9), roughness: 0.5 }),
      sclera: new THREE.MeshStandardMaterial({ color: '#f4f0ea', roughness: 0.3 }),
      iris: new THREE.MeshStandardMaterial({ color: '#4a3226', roughness: 0.25 }),
      tongue: new THREE.MeshStandardMaterial({ color: '#ff7a90', roughness: 0.6 }),
      white: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 }),
      shine: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
      blush: new THREE.MeshBasicMaterial({ color: '#ff7fa8', transparent: true, opacity: 0.45, depthWrite: false }),
      gear: new THREE.MeshStandardMaterial({ color: '#23263a', roughness: 0.35, metalness: 0.4 }),
      accent: new THREE.MeshStandardMaterial({ color, roughness: 0.35 }),
      ...(refined
        ? {
            // Softer shading: warm skin glow, a velvet sheen on cloth and a highlight on hair.
            skin: new THREE.MeshPhysicalMaterial({ color: skin, roughness: 0.55, emissive: shade(skin, 0.5), emissiveIntensity: 0.22, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ffd9c4') }),
            skinShade: new THREE.MeshStandardMaterial({ color: shade(skin, 0.84), roughness: 0.55 }),
            shirt: new THREE.MeshPhysicalMaterial({ color: ROBES[outfit] ?? color, roughness: 0.62, sheen: 1, sheenRoughness: 0.45, sheenColor: shade(ROBES[outfit] ?? color, 1.6).lerp(new THREE.Color('#ffffff'), 0.35) }),
            pants: new THREE.MeshPhysicalMaterial({ color: '#2d3346', roughness: 0.75, sheen: 0.7, sheenRoughness: 0.6, sheenColor: new THREE.Color('#6b7390') }),
            hair: new THREE.MeshPhysicalMaterial({ color: hairColor, roughness: 0.4, side: THREE.DoubleSide, clearcoat: 0.35, clearcoatRoughness: 0.35, sheen: 0.6, sheenColor: shade(hairColor, 2.2) }),
          }
        : {}),
    }),
    [skin, color, hairColor, hair, outfit, refined],
  )
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats])
  return mats
}

// Spread n points over the top of the head (golden-angle spiral).
function crownPoints(n, maxTheta) {
  return Array.from({ length: n }, (_, i) => {
    const theta = Math.sqrt((i + 0.5) / n) * maxTheta
    const phi = i * 2.399963
    return [Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi)]
  })
}

const SPIKES = crownPoints(20, 1.55).filter(([, , z]) => z < 0.55)
const CURLS = crownPoints(16, 1.3)
const SIDE_CURLS = Array.from({ length: 9 }, (_, i) => {
  const phi = Math.PI * 0.75 + (i / 8) * Math.PI * 1.5
  return [Math.cos(phi) * 0.29, -0.02 + (i % 2) * 0.05, Math.sin(phi) * 0.29]
}).filter(([, , z]) => z < 0.12)

// Fringe tufts: [x, y, scaleX, scaleY, tiltZ]
const FRINGES = {
  straight: [
    [-0.17, 0.155, 1, 0.75, 0.25],
    [-0.06, 0.17, 1.05, 0.75, 0.05],
    [0.06, 0.17, 1.05, 0.75, -0.05],
    [0.17, 0.155, 1, 0.75, -0.25],
  ],
  side: [
    [-0.12, 0.19, 1.3, 0.6, 0.2],
    [0.03, 0.175, 1.4, 0.62, -0.25],
    [0.16, 0.14, 1.1, 0.7, -0.6],
  ],
  parted: [
    [-0.14, 0.165, 1.35, 0.62, 0.45],
    [0.14, 0.165, 1.35, 0.62, -0.45],
  ],
}

function Fringe({ kind, mat }) {
  return FRINGES[kind].map(([x, y, sx, sy, tilt], i) => (
    <mesh key={i} material={mat} position={[x, y, onHead(x, y) * 0.93]} rotation={[-0.5, 0, tilt]} scale={[sx, sy, 0.55]}>
      <sphereGeometry args={[0.1, 16, 12]} />
    </mesh>
  ))
}

// A sphere shell with an opening cut out over the face (+z).
function Wrap({ radius, opening, depth, mat }) {
  return (
    <mesh material={mat}>
      <sphereGeometry args={[radius, 36, 20, Math.PI / 2 + opening, Math.PI * 2 - opening * 2, 0, depth]} />
    </mesh>
  )
}

function Cap({ mat }) {
  return (
    <mesh material={mat} rotation={[-0.32, 0, 0]}>
      <sphereGeometry args={[0.309, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.47]} />
    </mesh>
  )
}

// The ghutra (white) or shemagh (red check): a cloth over the head, falling past the ears onto the shoulders at the
// sides and the back, held by the black double ring (the agal). The face stays open.
function Ghutra({ mat, agal }) {
  const open = 0.95 // radians left open over the face on each side of the front
  return (
    <>
      {/* the rounded top, falling over the ears */}
      <mesh material={mat} rotation={[-0.2, 0, 0]}>
        <sphereGeometry args={[0.338, 36, 16, 0, Math.PI * 2, 0, Math.PI * 0.4]} />
      </mesh>
      <Wrap radius={0.336} opening={open} depth={Math.PI * 0.66} mat={mat} />
      {/* the cloth hanging from the head round the back and sides, easing out onto the shoulders */}
      <mesh material={mat} position={[0, -0.25, -0.02]} scale={[1, 1, 0.9]}>
        <cylinderGeometry args={[0.328, 0.385, 0.4, 40, 1, true, open, Math.PI * 2 - open * 2]} />
      </mesh>
      {[0.1, 0.152].map((y, i) => (
        <mesh key={y} material={agal} position={[0, y, -0.01]} rotation={[Math.PI / 2 - 0.12, 0, 0]}>
          <torusGeometry args={[i ? 0.3 : 0.327, 0.021, 10, 40]} />
        </mesh>
      ))}
    </>
  )
}

// One smooth hair cap whose lower edge follows the hairline: high on the forehead (slanting to one side for a swept
// fringe), then dropping to just above the ears at the sides and the back. No separate flaps, so no seams.
const SCALPS = new Map()
function scalpGeometry(side) {
  if (SCALPS.has(side)) return SCALPS.get(side)
  const R = 0.312
  const A = 56
  const T = 14
  const smooth = (e0, e1, x) => {
    const k = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
    return k * k * (3 - 2 * k)
  }
  const pos = []
  const idx = []
  for (let i = 0; i <= A; i++) {
    const a = (i / A) * Math.PI * 2
    const sa = a > Math.PI ? a - Math.PI * 2 : a // angle from the front, -pi..pi
    const away = smooth(0.35, 1.7, Math.abs(sa))
    let edge = 1.02 + (1.46 - 1.02) * away
    edge += side * 0.16 * Math.max(-1, Math.min(1, sa / 0.55)) * (1 - away) // the swept side hangs lower
    for (let j = 0; j <= T; j++) {
      const th = (j / T) * edge
      pos.push(R * Math.sin(th) * Math.sin(a), R * Math.cos(th), R * Math.sin(th) * Math.cos(a))
    }
  }
  for (let i = 0; i < A; i++)
    for (let j = 0; j < T; j++) {
      const a = i * (T + 1) + j
      const b = (i + 1) * (T + 1) + j
      idx.push(a, a + 1, b, b, a + 1, b + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  SCALPS.set(side, g)
  return g
}

function Scalp({ mat, side = 1 }) {
  return <mesh material={mat} geometry={scalpGeometry(side >= 0 ? 1 : -1)} castShadow />
}

// Hair falling round the back and sides of the head (open at the front), narrowing a little towards the ends.
function Curtain({ mat, len = 0.5, y = -0.25, top = 0.318, bottom = 0.28, open = 0.85, depth = 0.88 }) {
  return (
    <mesh material={mat} position={[0, y, -0.02]} scale={[1, 1, depth]}>
      <cylinderGeometry args={[top, bottom, len, 40, 1, true, open, Math.PI * 2 - open * 2]} />
    </mesh>
  )
}

// A tapering lock: a smooth tube along a curve that narrows towards the tip and ends in a point.
function taperedTube(pts, r0, r1, segs = 28, radial = 10) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)))
  const frames = curve.computeFrenetFrames(segs, false)
  const pos = []
  const idx = []
  for (let i = 0; i <= segs; i++) {
    const k = i / segs
    const c = curve.getPoint(k)
    const r = r0 + (r1 - r0) * k * (1 - 0.35 * k) - (i === segs ? r1 : 0)
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * Math.PI * 2
      const n = frames.normals[i].clone().multiplyScalar(Math.cos(a) * r)
      const bn = frames.binormals[i].clone().multiplyScalar(Math.sin(a) * r)
      pos.push(c.x + n.x + bn.x, c.y + n.y + bn.y, c.z + n.z + bn.z)
    }
  }
  for (let i = 0; i < segs; i++)
    for (let j = 0; j < radial; j++) {
      const a = i * radial + j
      const b = i * radial + ((j + 1) % radial)
      idx.push(a, b, a + radial, b, b + radial, a + radial)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

function Lock({ pts, r0 = 0.06, r1 = 0.03, mat }) {
  const key = JSON.stringify(pts)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geometry = useMemo(() => taperedTube(pts, r0, r1), [key, r0, r1])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <mesh material={mat} geometry={geometry} castShadow />
}

// A plait: alternating balls along a curve, with a tie at the end.
function Plait({ pts, mat, tie }) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)))
  const n = 11
  return (
    <>
      {Array.from({ length: n }, (_, i) => {
        const k = i / (n - 1)
        const p = curve.getPoint(k)
        return (
          <mesh key={i} material={mat} position={[p.x + (i % 2 ? 0.011 : -0.011), p.y, p.z]} scale={[1, 1.3, 1]}>
            <sphereGeometry args={[0.052 - k * 0.02, 12, 10]} />
          </mesh>
        )
      })}
      <mesh material={tie} position={curve.getPoint(1).toArray()}>
        <sphereGeometry args={[0.03, 10, 8]} />
      </mesh>
    </>
  )
}

function Hair({ style, mat, accentMat, capped, mats }) {
  switch (style) {
    case 'ghutra':
      return <Ghutra mat={mat} agal={mats.agal} />
    case 'shemagh':
      return <Ghutra mat={mats.shemagh} agal={mats.agal} />
    case 'spiky':
      return (
        <>
          <Cap mat={mat} />
          {SPIKES.map(([x, y, z], i) => (
            <mesh key={i} material={mat} position={[x * 0.33, y * 0.33, z * 0.33]} quaternion={alignTo(x, y + 0.2, z - 0.45)}>
              <coneGeometry args={[0.095, 0.28, 8]} />
            </mesh>
          ))}
          {[-0.15, -0.05, 0.06, 0.16].map((x, i) => (
            <mesh key={x} material={mat} position={[x, 0.19, onHead(x, 0.19) - 0.01]} quaternion={alignTo(x * 1.2, 0.5 + (i % 2) * 0.25, 1)}>
              <coneGeometry args={[0.07, 0.2, 8]} />
            </mesh>
          ))}
        </>
      )
    case 'bun':
      return (
        <>
          <Scalp mat={mat} side={-1} />
          <mesh material={mat} position={[0, 0.3, -0.13]}>
            <sphereGeometry args={[0.13, 20, 16]} />
          </mesh>
          <mesh material={accentMat} position={[0, 0.235, -0.09]} rotation-x={Math.PI / 2 + 0.6}>
            <torusGeometry args={[0.075, 0.016, 8, 24]} />
          </mesh>
        </>
      )
    case 'lowbun':
      return (
        <>
          <Scalp mat={mat} side={-1} />
          <Curtain mat={mat} len={0.18} y={-0.05} open={1.65} bottom={0.315} />
          <mesh material={mat} position={[0, -0.03, -0.33]} scale={[1.1, 1, 0.9]}>
            <sphereGeometry args={[0.125, 20, 16]} />
          </mesh>
          <mesh material={accentMat} position={[0, -0.03, -0.275]} rotation-x={Math.PI / 2 - 0.3}>
            <torusGeometry args={[0.07, 0.014, 8, 24]} />
          </mesh>
        </>
      )
    case 'long':
      return (
        <>
          <Scalp mat={mat} side={1} />
          <Curtain mat={mat} len={0.66} y={-0.28} bottom={0.275} open={0.9} />
          {[-1, 1].map((side) => (
            <Lock key={side} mat={mat} r0={0.068} r1={0.04} pts={[[side * 0.25, 0.09, 0.04], [side * 0.3, -0.1, 0.08], [side * 0.31, -0.28, 0.1], [side * 0.26, -0.54, 0.15]]} />
          ))}
        </>
      )
    case 'waves':
      return (
        <>
          <Scalp mat={mat} side={-1} />
          <Curtain mat={mat} len={0.66} y={-0.28} top={0.33} bottom={0.3} open={0.9} />
          {[-1, 1].map((side) => (
            <group key={side}>
              <Lock mat={mat} r0={0.07} r1={0.042} pts={[[side * 0.25, 0.09, 0.04], [side * 0.3, -0.04, 0.08], [side * 0.33, -0.18, 0.12], [side * 0.27, -0.33, 0.1], [side * 0.33, -0.48, 0.15], [side * 0.28, -0.58, 0.14]]} />
              <Lock mat={mat} r0={0.04} r1={0.032} pts={[[side * 0.23, -0.1, 0.19], [side * 0.28, -0.26, 0.2], [side * 0.22, -0.4, 0.2], [side * 0.27, -0.52, 0.21]]} />
            </group>
          ))}
        </>
      )
    case 'bob':
      return (
        <>
          <Scalp mat={mat} side={1} />
          <Curtain mat={mat} len={0.34} y={-0.12} top={0.33} bottom={0.3} open={0.82} />
          {[-1, 1].map((side) => (
            <Lock key={side} mat={mat} r0={0.07} r1={0.045} pts={[[side * 0.25, 0.09, 0.04], [side * 0.29, -0.03, 0.08], [side * 0.3, -0.13, 0.12], [side * 0.26, -0.27, 0.15]]} />
          ))}
        </>
      )
    case 'pixie':
      return (
        <>
          <Scalp mat={mat} side={1} />
          {[-1, 1].map((side) => (
            <mesh key={side} material={mat} position={[side * 0.275, -0.01, 0.05]} rotation-z={side * 0.15}>
              <capsuleGeometry args={[0.028, 0.08, 4, 8]} />
            </mesh>
          ))}
          <mesh material={mat} position={[0, -0.04, -0.27]} scale={[1.3, 0.8, 0.7]}>
            <sphereGeometry args={[0.12, 14, 10]} />
          </mesh>
        </>
      )
    case 'sidebraid':
      return (
        <>
          <Scalp mat={mat} side={-1} />
          <Curtain mat={mat} len={0.18} y={-0.05} open={1.65} bottom={0.315} />
          <Plait mat={mat} tie={accentMat} pts={[[0.2, -0.04, -0.22], [0.31, -0.2, -0.06], [0.29, -0.4, 0.1], [0.25, -0.58, 0.16]]} />
        </>
      )
    case 'ponytail':
      return (
        <>
          <Scalp mat={mat} side={1} />
          <mesh material={accentMat} position={[0, 0.1, -0.29]} rotation-x={Math.PI / 2 - 0.5}>
            <torusGeometry args={[0.045, 0.014, 8, 16]} />
          </mesh>
          <Lock mat={mat} r0={0.075} r1={0.034} pts={[[0, 0.12, -0.3], [0, 0.04, -0.46], [0, -0.14, -0.5], [0, -0.34, -0.45]]} />
        </>
      )
    case 'curly':
      return (
        <>
          <mesh material={mat} rotation={[-0.3, 0, 0]}>
            <sphereGeometry args={[0.31, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.45]} />
          </mesh>
          {[...CURLS, ...SIDE_CURLS].map(([x, y, z], i) => (
            <mesh key={i} material={mat} position={[x * 0.3, y * 0.3 + 0.03, z * 0.3 - 0.02]}>
              <sphereGeometry args={[0.092, 12, 10]} />
            </mesh>
          ))}
        </>
      )
    case 'bald':
      return null
    case 'afro':
      return (
        <>
          <Scalp mat={mat} side={1} />
          {/* a round puff round the sides and back, open over the face, with a rounded top */}
          <group position={[0, 0.05, -0.03]}>
            <Wrap radius={0.39} opening={0.85} depth={Math.PI * 0.68} mat={mat} />
          </group>
          <mesh material={mat} position={[0, 0.02, -0.04]}>
            <sphereGeometry args={[0.35, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.4]} />
          </mesh>
        </>
      )
    case 'braids':
      return (
        <>
          <Cap mat={mat} />
          <Fringe kind="parted" mat={mat} />
          {[-0.2, -0.1, 0.0, 0.1, 0.2].map((x, i) => (
            <mesh key={x} material={mat} position={[x, -0.2 - (i % 2) * 0.04, -0.2 + Math.abs(x) * 0.2]} rotation-x={0.05}>
              <capsuleGeometry args={[0.032, 0.36 - (i % 2) * 0.06, 4, 8]} />
            </mesh>
          ))}
          {[-1, 1].map((side) => (
            <mesh key={side} material={mat} position={[side * 0.27, -0.14, 0.05]}>
              <capsuleGeometry args={[0.03, 0.3, 4, 8]} />
            </mesh>
          ))}
        </>
      )
    case 'hijab':
      return (
        <>
          <mesh material={mat}>
            <sphereGeometry args={[0.338, 36, 16, 0, Math.PI * 2, 0, Math.PI * 0.36]} />
          </mesh>
          <Wrap radius={0.335} opening={0.78} depth={Math.PI * 0.9} mat={mat} />
          <mesh material={mat} position={[0, -0.31, -0.01]}>
            <cylinderGeometry args={[0.21, 0.31, 0.22, 28]} />
          </mesh>
          <mesh material={accentMat} position={[0.13, -0.36, 0.255]}>
            <sphereGeometry args={[0.022, 12, 12]} />
          </mesh>
        </>
      )
    default:
      return (
        <>
          {capped ? <Cap mat={mat} /> : <Scalp mat={mat} side={1} />}
          {[-1, 1].map((side) => (
            <mesh key={side} material={mat} position={[side * 0.28, -0.01, 0.06]} rotation-z={side * 0.06}>
              <capsuleGeometry args={[0.024, 0.08, 4, 8]} />
            </mesh>
          ))}
        </>
      )
  }
}

const MIC_FROM = new THREE.Vector3(-0.31, -0.04, 0.04)
const MIC_TO = new THREE.Vector3(-0.1, -0.15, 0.25)
const MIC_DIR = MIC_TO.clone().sub(MIC_FROM)
const MIC_MID = MIC_FROM.clone().add(MIC_TO).multiplyScalar(0.5)
const MIC_ROT = alignTo(MIC_DIR.x, MIC_DIR.y, MIC_DIR.z)

function Accessory({ kind, hair, mats }) {
  if (kind === 'headset') {
    const r = COVERS.includes(hair) ? 0.352 : hair === 'curly' ? 0.37 : 0.33
    return (
      <>
        <mesh material={mats.gear}>
          <torusGeometry args={[r, 0.022, 8, 32, Math.PI]} />
        </mesh>
        {[-1, 1].map((side) => (
          <group key={side} position={[side * r, -0.03, 0]} rotation={[0, 0, Math.PI / 2]}>
            <mesh material={mats.gear}>
              <cylinderGeometry args={[0.085, 0.085, 0.07, 24]} />
            </mesh>
            <mesh material={mats.accent} position={[0, side * 0.037, 0]}>
              <cylinderGeometry args={[0.055, 0.055, 0.01, 24]} />
            </mesh>
          </group>
        ))}
        <mesh material={mats.gear} position={MIC_MID} quaternion={MIC_ROT}>
          <capsuleGeometry args={[0.012, MIC_DIR.length(), 4, 6]} />
        </mesh>
        <mesh material={mats.accent} position={MIC_TO}>
          <sphereGeometry args={[0.026, 10, 10]} />
        </mesh>
      </>
    )
  }
  if (kind === 'glasses') {
    return (
      <group position={[0, -0.03, 0.302]}>
        {[-1, 1].map((side) => (
          <mesh key={side} material={mats.gear} position={[side * 0.11, 0, 0]}>
            <torusGeometry args={[0.072, 0.012, 8, 28]} />
          </mesh>
        ))}
        <mesh material={mats.gear} position={[0, 0.012, 0.004]}>
          <boxGeometry args={[0.07, 0.014, 0.014]} />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh key={side} material={mats.gear} position={[side * 0.19, 0.01, -0.13]} rotation-y={side * 0.35}>
            <boxGeometry args={[0.012, 0.014, 0.26]} />
          </mesh>
        ))}
      </group>
    )
  }
  if (kind === 'cap') {
    return (
      <>
        <mesh material={mats.shirt} rotation={[-0.18, 0, 0]}>
          <sphereGeometry args={[0.33, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.46]} />
        </mesh>
        <mesh material={mats.shirtShade} position={[0, 0.13, 0.31]} rotation={[0.22, 0, 0]} scale={[1, 1, 0.85]}>
          <cylinderGeometry args={[0.18, 0.18, 0.025, 28]} />
        </mesh>
        <mesh material={mats.white} position={[0, 0.33, -0.03]}>
          <sphereGeometry args={[0.032, 10, 10]} />
        </mesh>
        <mesh material={mats.white} position={[0, 0.22, 0.24]} rotation-x={-0.75}>
          <circleGeometry args={[0.05, 20]} />
        </mesh>
      </>
    )
  }
  return null
}

function Face({ mats, eyesRef, browsRef, smileRef, mouthRef, lashes, ears, eyeK = 1 }) {
  const eyeY = -0.03
  const browY = 0.078
  return (
    <>
      {ears &&
        [-1, 1].map((side) => (
          <mesh key={side} material={mats.skin} position={[side * 0.288, -0.03, 0]} scale={[0.55, 1, 0.85]}>
            <sphereGeometry args={[0.065, 14, 12]} />
          </mesh>
        ))}
      <group ref={eyesRef} position={[0, eyeY, 0]}>
        {[-1, 1].map((side) => (
          <group key={side} position={[side * 0.11, 0, onHead(0.11, eyeY) - 0.008]} scale={eyeK}>
            <mesh material={mats.eye} scale={[0.85, 1.2, 0.45]}>
              <sphereGeometry args={[0.056, 20, 16]} />
            </mesh>
            <mesh material={mats.shine} position={[0.016, 0.026, 0.022]}>
              <sphereGeometry args={[0.017, 10, 10]} />
            </mesh>
            <mesh material={mats.shine} position={[-0.015, -0.022, 0.022]}>
              <sphereGeometry args={[0.008, 8, 8]} />
            </mesh>
            <mesh material={mats.lash} position={[0, 0.006, 0.006]} scale={[0.95, 1.18, 1]}>
              <torusGeometry args={[0.05, 0.008, 6, 20, Math.PI]} />
            </mesh>
            {lashes && (
              <mesh material={mats.lash} position={[side * 0.05, 0.045, 0.006]} rotation-z={-side * 0.9}>
                <capsuleGeometry args={[0.007, 0.03, 3, 6]} />
              </mesh>
            )}
          </group>
        ))}
      </group>
      <group ref={browsRef}>
        {[-1, 1].map((side) => (
          <mesh
            key={side}
            material={mats.brow}
            position={[side * 0.11, browY, onHead(0.11, browY) + 0.004]}
            rotation={[-0.25, 0, Math.PI / 2 - side * 0.14]}
          >
            <capsuleGeometry args={[0.012, 0.05, 4, 8]} />
          </mesh>
        ))}
      </group>
      <mesh material={mats.skinShade} position={[0, -0.075, onHead(0, -0.075) - 0.004]} scale={[1.2, 0.8, 0.8]}>
        <sphereGeometry args={[0.022, 12, 10]} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} material={mats.blush} position={[side * 0.175, -0.1, onHead(0.175, -0.1) - 0.02]} scale={[1, 0.6, 0.35]}>
          <sphereGeometry args={[0.048, 14, 10]} />
        </mesh>
      ))}
      <mesh ref={smileRef} material={mats.mouth} position={[0, -0.14, onHead(0, -0.14) - 0.005]} rotation={[0.5, 0, Math.PI]}>
        <torusGeometry args={[0.04, 0.011, 8, 20, Math.PI]} />
      </mesh>
      <group ref={mouthRef} position={[0, -0.13, onHead(0, -0.13) - 0.012]} rotation-x={0.5} visible={false}>
        <mesh material={mats.mouth} scale={[1, 0.95, 0.5]}>
          <sphereGeometry args={[0.05, 16, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
        </mesh>
        <mesh material={mats.tongue} position={[0, -0.03, 0.006]} scale={[1, 0.5, 0.5]}>
          <sphereGeometry args={[0.025, 12, 10]} />
        </mesh>
      </group>
    </>
  )
}

// Facial hair, on the lower face, below the mouth so the smile still shows.
function Beard({ kind, mat }) {
  if (kind === 'moustache')
    return [-1, 1].map((side) => (
      <mesh key={side} material={mat} position={[side * 0.042, -0.1, onHead(side * 0.042, -0.1) + 0.004]} rotation={[0.2, 0, side * -1.85]}>
        <capsuleGeometry args={[0.014, 0.06, 3, 8]} />
      </mesh>
    ))
  if (kind === 'goatee')
    return (
      <mesh material={mat} position={[0, -0.215, onHead(0, -0.215) - 0.005]} scale={[1, 1.1, 0.7]}>
        <sphereGeometry args={[0.045, 12, 10]} />
      </mesh>
    )
  if (kind === 'beard')
    return (
      <>
        <mesh material={mat}>
          <sphereGeometry args={[0.306, 28, 14, Math.PI / 2 - 1.25, 2.5, Math.PI * 0.7, Math.PI * 0.2]} />
        </mesh>
        <mesh material={mat} position={[0, -0.0, 0]}>
          <sphereGeometry args={[0.304, 28, 10, Math.PI / 2 - 1.55, 0.5, Math.PI * 0.45, Math.PI * 0.3]} />
        </mesh>
        <mesh material={mat} position={[0, 0, 0]}>
          <sphereGeometry args={[0.304, 28, 10, Math.PI / 2 + 1.05, 0.5, Math.PI * 0.45, Math.PI * 0.3]} />
        </mesh>
      </>
    )
  return null
}

// Small things a rep can wear together: earrings, a watch, a name badge on a lanyard, a scarf.
function HeadExtras({ extras, mats }) {
  if (!extras.includes('earrings')) return null
  return [-1, 1].map((side) => (
    <mesh key={side} material={mats.gold} position={[side * 0.29, -0.1, 0.01]}>
      <sphereGeometry args={[0.022, 10, 10]} />
    </mesh>
  ))
}
function BodyExtras({ extras, mats }) {
  return (
    <>
      {extras.includes('badge') && (
        <>
          {[-1, 1].map((side) => (
            <mesh key={side} material={mats.accent} position={[side * 0.045, 0.72, 0.15]} rotation={[-0.25, 0, side * 0.3]}>
              <boxGeometry args={[0.012, 0.2, 0.006]} />
            </mesh>
          ))}
          <mesh material={mats.white} position={[0, 0.55, 0.176]} rotation-x={-0.1}>
            <boxGeometry args={[0.1, 0.13, 0.008]} />
          </mesh>
          <mesh material={mats.accent} position={[0, 0.585, 0.182]} rotation-x={-0.1}>
            <boxGeometry args={[0.1, 0.035, 0.004]} />
          </mesh>
        </>
      )}
      {extras.includes('scarf') && (
        <>
          <mesh material={mats.scarf} position={[0, 0.77, 0.01]} rotation-x={Math.PI / 2}>
            <torusGeometry args={[0.105, 0.045, 10, 24]} />
          </mesh>
          <mesh material={mats.scarf} position={[0.07, 0.64, 0.17]} rotation-x={-0.15}>
            <boxGeometry args={[0.07, 0.24, 0.02]} />
          </mesh>
        </>
      )}
    </>
  )
}

function Outfit({ kind, mats, long = false }) {
  if (kind === 'suit') {
    return (
      <>
        <Outfit kind="blazer" mats={mats} />
        <mesh material={mats.tie} position={[0, 0.745, 0.158]}>
          <sphereGeometry args={[0.02, 10, 10]} />
        </mesh>
        <mesh material={mats.tie} position={[0, 0.65, 0.172]} rotation-x={-0.1}>
          <boxGeometry args={[0.034, 0.15, 0.01]} />
        </mesh>
      </>
    )
  }
  if (kind === 'polo') {
    return (
      <>
        {[-1, 1].map((side) => (
          <mesh key={side} material={mats.shirtShade} position={[side * 0.055, 0.76, 0.14]} rotation={[-0.45, 0, side * 0.7]}>
            <boxGeometry args={[0.07, 0.04, 0.012]} />
          </mesh>
        ))}
        <mesh material={mats.shirtShade} position={[0, 0.69, 0.168]}>
          <boxGeometry args={[0.024, 0.13, 0.01]} />
        </mesh>
        {[0.72, 0.67].map((y) => (
          <mesh key={y} material={mats.white} position={[0, y, 0.175]}>
            <sphereGeometry args={[0.009, 8, 8]} />
          </mesh>
        ))}
      </>
    )
  }
  if (kind === 'thobe' || kind === 'abaya') {
    // The humanoid figure has long legs: the robe runs down to the ankles.
    return long ? (
      <mesh material={mats.shirt} position={[0, 0.27, 0]} castShadow>
        <cylinderGeometry args={[0.18, 0.27, 1.06, 28]} />
      </mesh>
    ) : (
      <mesh material={mats.shirt} position={[0, 0.37, 0]} castShadow>
        <cylinderGeometry args={[0.178, 0.25, 0.74, 28]} />
      </mesh>
    )
  }
  if (kind === 'blazer') {
    return (
      <>
        <mesh material={mats.white} position={[0, 0.715, 0.152]} rotation={[-0.4, 0, -Math.PI / 2]}>
          <circleGeometry args={[0.09, 3]} />
        </mesh>
        <mesh material={mats.gear} position={[0, 0.7, 0.163]}>
          <sphereGeometry args={[0.019, 10, 10]} />
        </mesh>
        <mesh material={mats.gear} position={[0, 0.63, 0.17]} rotation-x={-0.12}>
          <boxGeometry args={[0.032, 0.12, 0.012]} />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh key={side} material={mats.shirtShade} position={[side * 0.052, 0.665, 0.163]} rotation={[-0.25, 0, side * 0.42]}>
            <boxGeometry args={[0.024, 0.17, 0.012]} />
          </mesh>
        ))}
        {[0.53, 0.47].map((y) => (
          <mesh key={y} material={mats.gear} position={[0, y, 0.171]}>
            <sphereGeometry args={[0.012, 8, 8]} />
          </mesh>
        ))}
      </>
    )
  }
  if (kind === 'hoodie') {
    return (
      <>
        <mesh material={mats.shirtShade} position={[0, 0.79, -0.05]} rotation-x={Math.PI / 2 + 0.45}>
          <torusGeometry args={[0.12, 0.055, 10, 24]} />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh key={side} material={mats.white} position={[side * 0.04, 0.69, 0.162]} rotation-x={-0.2}>
            <capsuleGeometry args={[0.008, 0.09, 3, 6]} />
          </mesh>
        ))}
        <mesh material={mats.shirtShade} position={[0, 0.48, 0.158]} rotation-x={0.1}>
          <boxGeometry args={[0.2, 0.085, 0.03]} />
        </mesh>
      </>
    )
  }
  return (
    <>
      <mesh material={mats.white} position={[0, 0.8, 0]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.078, 0.018, 8, 24]} />
      </mesh>
      <mesh material={mats.accent} position={[0, 0.62, 0.171]}>
        <circleGeometry args={[0.042, 24]} />
      </mesh>
      <mesh material={mats.white} position={[0, 0.62, 0.172]}>
        <circleGeometry args={[0.022, 3]} />
      </mesh>
    </>
  )
}

// A realistic face for the humanoid figures: smaller eyes with a white, iris and pupil, a nose, lips, thicker brows and a jaw.
function FaceReal({ mats, eyesRef, browsRef, smileRef, mouthRef, lashes, ears }) {
  const eyeY = -0.012
  const browY = 0.066
  return (
    <>
      {/* a narrower chin and jaw under the round head */}
      <mesh material={mats.skin} position={[0, -0.13, 0.045]} scale={[0.8, 0.85, 0.84]}>
        <sphereGeometry args={[0.24, 28, 20]} />
      </mesh>
      {ears &&
        [-1, 1].map((side) => (
          <mesh key={side} material={mats.skin} position={[side * 0.293, -0.025, -0.005]} scale={[0.42, 1, 0.7]}>
            <sphereGeometry args={[0.058, 12, 10]} />
          </mesh>
        ))}
      <group ref={eyesRef} position={[0, eyeY, 0]}>
        {[-1, 1].map((side) => (
          <group key={side} position={[side * 0.1, 0, onHead(0.1, eyeY) - 0.006]} rotation-y={side * 0.08}>
            <mesh material={mats.sclera} scale={[1.2, 0.62, 0.4]}>
              <sphereGeometry args={[0.041, 18, 14]} />
            </mesh>
            <mesh material={mats.iris} position={[0, 0, 0.007]} scale={[1, 1, 0.4]}>
              <sphereGeometry args={[0.025, 16, 12]} />
            </mesh>
            <mesh material={mats.eye} position={[0, 0, 0.012]} scale={[1, 1, 0.4]}>
              <sphereGeometry args={[0.0125, 10, 8]} />
            </mesh>
            <mesh material={mats.shine} position={[0.009, 0.009, 0.0165]}>
              <sphereGeometry args={[0.0055, 8, 8]} />
            </mesh>
            <mesh material={mats.lash} position={[0, 0.004, 0.006]} scale={[1.18, 0.66, 1]}>
              <torusGeometry args={[0.042, lashes ? 0.0075 : 0.0055, 6, 20, Math.PI]} />
            </mesh>
          </group>
        ))}
      </group>
      <group ref={browsRef}>
        {[-1, 1].map((side) => (
          <mesh key={side} material={mats.brow} position={[side * 0.1, browY, onHead(0.1, browY) + 0.003]} rotation={[-0.2, 0, Math.PI / 2 - side * 0.12]}>
            <capsuleGeometry args={[0.0105, 0.062, 4, 8]} />
          </mesh>
        ))}
      </group>
      {/* nose */}
      <mesh material={mats.skinShade} position={[0, -0.062, onHead(0, -0.062) + 0.016]} scale={[0.78, 1.3, 0.95]}>
        <sphereGeometry args={[0.03, 14, 12]} />
      </mesh>
      {/* lips: the smile group is swapped for the open mouth when cheering */}
      <group ref={smileRef} position={[0, -0.138, onHead(0, -0.138) - 0.002]} rotation-x={0.3}>
        <mesh material={mats.lip} position={[0, 0.006, 0]} rotation-z={Math.PI / 2}>
          <capsuleGeometry args={[0.0085, 0.05, 3, 8]} />
        </mesh>
        <mesh material={mats.lip} position={[0, -0.009, 0.002]} rotation-z={Math.PI / 2}>
          <capsuleGeometry args={[0.0105, 0.038, 3, 8]} />
        </mesh>
      </group>
      <group ref={mouthRef} position={[0, -0.138, onHead(0, -0.138) - 0.008]} rotation-x={0.4} visible={false}>
        <mesh material={mats.mouth} scale={[1, 0.9, 0.5]}>
          <sphereGeometry args={[0.04, 16, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
        </mesh>
        <mesh material={mats.tongue} position={[0, -0.022, 0.005]} scale={[1, 0.5, 0.5]}>
          <sphereGeometry args={[0.02, 12, 10]} />
        </mesh>
      </group>
    </>
  )
}

// What a hand holds, in the coordinates of the lower arm: a cup, a cigarette or vape, a phone. Poses show the right one.
function HandProps({ look, mats, cup, cig, phone }) {
  return (
    <>
      <group ref={cup} position={[-0.01, -0.31, 0.06]} visible={false}>
        <mesh material={mats.white}>
          <cylinderGeometry args={[0.045, 0.038, 0.1, 14]} />
        </mesh>
        <mesh material={mats.accent} position-y={-0.005}>
          <cylinderGeometry args={[0.047, 0.042, 0.035, 14]} />
        </mesh>
      </group>
      <group ref={cig} position={[-0.012, -0.325, 0.07]} rotation-x={Math.PI / 2} visible={false}>
        {look.smokeType === 'vape' ? (
          <>
            <mesh>
              <boxGeometry args={[0.04, 0.17, 0.028]} />
              <meshStandardMaterial color={look.cigarette === 'brown' ? '#6b4423' : '#f4f1ea'} roughness={0.35} metalness={0.2} />
            </mesh>
            <mesh position-y={0.1}>
              <cylinderGeometry args={[0.012, 0.015, 0.04, 10]} />
              <meshStandardMaterial color="#26262b" roughness={0.5} />
            </mesh>
            <mesh position={[0, -0.04, 0.0145]}>
              <boxGeometry args={[0.016, 0.016, 0.002]} />
              <meshStandardMaterial color="#ff6a00" emissive="#ff4500" emissiveIntensity={1.1} />
            </mesh>
          </>
        ) : (
          <>
            <mesh>
              <cylinderGeometry args={[0.011, 0.011, 0.11, 8]} />
              <meshStandardMaterial color={look.cigarette === 'brown' ? '#6b4423' : '#f4f1ea'} roughness={0.7} />
            </mesh>
            <mesh position-y={-0.058}>
              <cylinderGeometry args={[0.0125, 0.0125, 0.012, 8]} />
              <meshStandardMaterial color="#ff6a00" emissive="#ff4500" emissiveIntensity={0.9} roughness={0.5} />
            </mesh>
            <mesh position-y={0.04}>
              <cylinderGeometry args={[0.0118, 0.0118, 0.032, 8]} />
              <meshStandardMaterial color={look.cigarette === 'brown' ? '#c9a36b' : '#a8703c'} roughness={0.8} />
            </mesh>
          </>
        )}
      </group>
      <group ref={phone} position={[-0.045, -0.28, 0.01]} visible={false}>
        <mesh material={mats.gear}>
          <boxGeometry args={[0.022, 0.13, 0.065]} />
        </mesh>
        <mesh material={mats.accent} position={[-0.012, 0, 0]}>
          <boxGeometry args={[0.002, 0.11, 0.05]} />
        </mesh>
      </group>
    </>
  )
}

const LASHES = new Set(['bun', 'lowbun', 'long', 'waves', 'bob', 'pixie', 'sidebraid', 'ponytail', 'hijab'])

// A full 3D chibi office worker built from primitives, standing on y = 0 and
// facing +z. The joints are exposed through `ref` so poses can drive them.
function Chibi({ look, ref, ...props }) {
  const style0 = useStore((st) => officeOf({ office: st.settings.office }).characters)
  const mats = useMaterials(look, style0 === 'refined')
  const style = useStore((st) => officeOf({ office: st.settings.office }).characters)
  const humanoid = style === 'humanoid'
  const refined = style === 'refined'
  const extras = look.extras ?? []
  const extrasKey = extras.join()
  const legL = useRef()
  const legR = useRef()
  const root = useRef()
  const kneeL = useRef()
  const kneeR = useRef()
  const foreL = useRef()
  const foreR = useRef()
  const fingL = useRef([])
  const fingR = useRef([])
  const body = useRef()
  const armL = useRef()
  const armR = useRef()
  const phone = useRef()
  const cup = useRef()
  const cig = useRef()
  const smoke = useRef()
  const head = useRef()
  const eyes = useRef()
  const brows = useRef()
  const smile = useRef()
  const mouthOpen = useRef()
  useImperativeHandle(ref, () => {
    const parts = { legL, legR, body, armL, armR, phone, cup, cig, smoke, head, eyes, brows, smile, mouthOpen, root, kneeL, kneeR, foreL, foreR }
    return { ...Object.fromEntries(Object.entries(parts).map(([k, r]) => [k, r.current])), fingers: [fingL.current, fingR.current] }
  })

  // Merge the meshes that move together (one draw call per material per
  // joint) while keeping every animated joint separate.
  useLayoutEffect(() => {
    const moving = new Set([armL, armR, head, eyes, brows, smile, mouthOpen, phone, cup, cig, smoke, foreL, foreR].map((r) => r.current))
    ;[...fingL.current, ...fingR.current].forEach((g) => g && moving.add(g))
    const skip = (o) => moving.has(o)
    const undo = [body, head, eyes, brows, armL, armR].map((r) => batchMeshes(r.current, { skip: (o) => o !== r.current && skip(o) }))
    return () => undo.forEach((fn) => fn())
  }, [mats, look.hair, look.accessory, look.outfit, look.beard, extrasKey, humanoid])
  const cuffMat = look.outfit === 'blazer' ? mats.white : mats.shirtShade

  if (humanoid)
    return (
      <group {...props}>
        <group ref={root}>
          {/* legs: thigh from the hip, shin from the knee */}
          {[-1, 1].map((side) => (
            <group key={side} ref={side < 0 ? legL : legR} position={[side * 0.085, 0.76, 0]}>
              <mesh material={mats.pants} position={[0, -0.18, 0]} castShadow>
                <capsuleGeometry args={[0.072, 0.22, 4, 10]} />
              </mesh>
              <group ref={side < 0 ? kneeL : kneeR} position={[0, -0.36, 0]}>
                <mesh material={mats.pants}>
                  <sphereGeometry args={[0.062, 12, 10]} />
                </mesh>
                <mesh material={mats.pants} position={[0, -0.17, 0]}>
                  <capsuleGeometry args={[0.056, 0.23, 4, 10]} />
                </mesh>
                <mesh material={mats.shoe} position={[0, -0.345, 0.045]} rotation-x={Math.PI / 2}>
                  <capsuleGeometry args={[0.05, 0.1, 6, 12]} />
                </mesh>
                <mesh material={mats.sole} position={[0, -0.385, 0.045]}>
                  <boxGeometry args={[0.105, 0.024, 0.21]} />
                </mesh>
              </group>
            </group>
          ))}

          <group ref={body}>
            <group position-y={0.4}>
              <mesh material={mats.pants} position={[0, 0.38, 0]}>
                <cylinderGeometry args={[0.16, 0.15, 0.12, 20]} />
              </mesh>
              <mesh material={mats.shirt} position={[0, 0.57, 0]} castShadow>
                <capsuleGeometry args={[0.17, 0.16, 8, 20]} />
              </mesh>
              <mesh material={mats.gear} position={[0, 0.43, 0]} rotation-x={Math.PI / 2}>
                <torusGeometry args={[0.163, 0.016, 8, 32]} />
              </mesh>
              <mesh material={mats.skin} position={[0, 0.88, 0]}>
                <cylinderGeometry args={[0.046, 0.054, 0.15, 14]} />
              </mesh>
              <Outfit kind={look.outfit} mats={mats} long />
              <BodyExtras extras={extras} mats={mats} />

              {[-1, 1].map((side) => (
                <group key={side} ref={side < 0 ? armL : armR} position={[side * 0.205, 0.73, 0]}>
                  <mesh material={mats.shirt}>
                    <sphereGeometry args={[0.062, 14, 12]} />
                  </mesh>
                  <mesh material={mats.shirt} position={[0, -0.12, 0]}>
                    <capsuleGeometry args={[0.05, 0.17, 4, 10]} />
                  </mesh>
                  <group ref={side < 0 ? foreL : foreR} position={[0, -0.25, 0]}>
                    <mesh material={mats.shirt}>
                      <sphereGeometry args={[0.05, 12, 10]} />
                    </mesh>
                    <mesh material={mats.shirt} position={[0, -0.11, 0]}>
                      <capsuleGeometry args={[0.043, 0.15, 4, 10]} />
                    </mesh>
                    <mesh material={cuffMat} position={[0, -0.2, 0]} rotation-x={Math.PI / 2}>
                      <torusGeometry args={[0.043, 0.012, 6, 16]} />
                    </mesh>
                    <mesh material={mats.skin} position={[0, -0.255, 0.005]} scale={[1, 1.2, 0.78]}>
                      <sphereGeometry args={[0.052, 14, 12]} />
                    </mesh>
                    {side > 0 && <HandProps look={look} mats={mats} cup={cup} cig={cig} phone={phone} />}
                  </group>
                </group>
              ))}
            </group>
          </group>

          <group ref={smoke} position={[0.03, 1.5, 0.3]} userData={{ vape: look.smokeType === 'vape' }} visible={false}>
            {[0, 1, 2].map((i) => (
              <mesh key={i}>
                <sphereGeometry args={[0.07, 10, 8]} />
                <meshBasicMaterial color="#e9e9ee" transparent opacity={0.5} depthWrite={false} />
              </mesh>
            ))}
          </group>

          <group ref={head} position={[0, 1.44, 0]} scale={0.42}>
            <mesh material={mats.skin} castShadow>
              <sphereGeometry args={[HEAD, 40, 28]} />
            </mesh>
            <FaceReal mats={mats} eyesRef={eyes} browsRef={brows} smileRef={smile} mouthRef={mouthOpen} lashes={LASHES.has(look.hair)} ears={!COVERS.includes(look.hair)} />
            <Hair style={look.hair} mat={mats.hair} accentMat={mats.accent} capped={look.accessory === 'cap'} mats={mats} />
            <Accessory kind={look.accessory} hair={look.hair} mats={mats} />
            <Beard kind={look.beard} mat={mats.hair} />
            <HeadExtras extras={extras} mats={mats} />
          </group>
        </group>
      </group>
    )

  return (
    <group {...props}>
      {[-1, 1].map((side) => (
        <group key={side} ref={side < 0 ? legL : legR} position={[side * 0.09, 0.34, 0]}>
          <mesh material={mats.pants} position={[0, -0.13, 0]} castShadow>
            <capsuleGeometry args={[0.068, 0.14, 4, 10]} />
          </mesh>
          <mesh material={mats.shoe} position={[0, -0.282, 0.035]} rotation-x={Math.PI / 2}>
            <capsuleGeometry args={[0.062, 0.1, 6, 12]} />
          </mesh>
          <mesh material={mats.sole} position={[0, -0.328, 0.035]}>
            <boxGeometry args={[0.13, 0.026, 0.23]} />
          </mesh>
        </group>
      ))}

      <group ref={body}>
        <mesh material={mats.pants} position={[0, 0.38, 0]}>
          <cylinderGeometry args={[0.16, 0.15, 0.12, 20]} />
        </mesh>
        {refined ? (
          <mesh material={mats.shirt} geometry={TORSO} castShadow />
        ) : (
          <mesh material={mats.shirt} position={[0, 0.57, 0]} castShadow>
            <capsuleGeometry args={[0.17, 0.16, 8, 20]} />
          </mesh>
        )}
        <mesh material={mats.gear} position={[0, refined ? 0.43 : 0.43, 0]} rotation-x={Math.PI / 2}>
          <torusGeometry args={[refined ? 0.153 : 0.163, 0.016, 8, 32]} />
        </mesh>
        <mesh material={mats.skin} position={[0, 0.8, 0]}>
          <cylinderGeometry args={[0.07, 0.075, 0.1, 14]} />
        </mesh>
        <Outfit kind={look.outfit} mats={mats} />
        <BodyExtras extras={extras} mats={mats} />

        {[-1, 1].map((side) => (
          <group key={side} ref={side < 0 ? armL : armR} position={[side * 0.215, 0.73, 0]}>
            <mesh material={mats.shirt} position={[0, -0.11, 0]}>
              <capsuleGeometry args={[0.056, 0.15, 4, 10]} />
            </mesh>
            <mesh material={cuffMat} position={[0, -0.205, 0]} rotation-x={Math.PI / 2}>
              <torusGeometry args={[0.05, 0.013, 6, 16]} />
            </mesh>
            {refined && (
              <mesh material={mats.shirt} position={[0, -0.005, 0]}>
                <sphereGeometry args={[0.058, 14, 12]} />
              </mesh>
            )}
            {refined ? <Hand side={side} mat={mats.skin} fingers={side < 0 ? fingL : fingR} /> : (
              <mesh material={mats.skin} position={[0, -0.265, 0]}>
                <sphereGeometry args={[0.062, 14, 12]} />
              </mesh>
            )}
            {side > 0 && (
              <group ref={cup} position={[-0.01, -0.31, 0.06]} visible={false}>
                <mesh material={mats.white}>
                  <cylinderGeometry args={[0.045, 0.038, 0.1, 14]} />
                </mesh>
                <mesh material={mats.accent} position-y={-0.005}>
                  <cylinderGeometry args={[0.047, 0.042, 0.035, 14]} />
                </mesh>
              </group>
            )}
            {side > 0 && (
              <group ref={cig} position={refined ? [-0.012, -0.3, 0.04] : [-0.012, -0.325, 0.07]} rotation-x={refined ? 0.7 : Math.PI / 2} visible={false}>
                {look.smokeType === 'vape' ? (
                  <>
                    <mesh>
                      <boxGeometry args={[0.04, 0.17, 0.028]} />
                      <meshStandardMaterial color={look.cigarette === 'brown' ? '#6b4423' : '#f4f1ea'} roughness={0.35} metalness={0.2} />
                    </mesh>
                    <mesh position-y={0.1}>
                      <cylinderGeometry args={[0.012, 0.015, 0.04, 10]} />
                      <meshStandardMaterial color="#26262b" roughness={0.5} />
                    </mesh>
                    <mesh position={[0, -0.04, 0.0145]}>
                      <boxGeometry args={[0.016, 0.016, 0.002]} />
                      <meshStandardMaterial color="#ff6a00" emissive="#ff4500" emissiveIntensity={1.1} />
                    </mesh>
                  </>
                ) : (
                  <>
                    <mesh>
                      <cylinderGeometry args={[0.011, 0.011, 0.11, 8]} />
                      <meshStandardMaterial color={look.cigarette === 'brown' ? '#6b4423' : '#f4f1ea'} roughness={0.7} />
                    </mesh>
                    <mesh position-y={-0.058}>
                      <cylinderGeometry args={[0.0125, 0.0125, 0.012, 8]} />
                      <meshStandardMaterial color="#ff6a00" emissive="#ff4500" emissiveIntensity={0.9} roughness={0.5} />
                    </mesh>
                    <mesh position-y={0.04}>
                      <cylinderGeometry args={[0.0118, 0.0118, 0.032, 8]} />
                      <meshStandardMaterial color={look.cigarette === 'brown' ? '#c9a36b' : '#a8703c'} roughness={0.8} />
                    </mesh>
                  </>
                )}
              </group>
            )}
            {side > 0 && (
              <group ref={phone} position={[-0.045, -0.28, 0.01]} visible={false}>
                <mesh material={mats.gear}>
                  <boxGeometry args={[0.022, 0.13, 0.065]} />
                </mesh>
                <mesh material={mats.accent} position={[-0.012, 0, 0]}>
                  <boxGeometry args={[0.002, 0.11, 0.05]} />
                </mesh>
              </group>
            )}
          </group>
        ))}

        <group ref={smoke} position={[0.03, 1.12, 0.3]} userData={{ vape: look.smokeType === 'vape' }} visible={false}>
          {[0, 1, 2].map((i) => (
            <mesh key={i}>
              <sphereGeometry args={[0.07, 10, 8]} />
              <meshBasicMaterial color="#e9e9ee" transparent opacity={0.5} depthWrite={false} />
            </mesh>
          ))}
        </group>

        <group ref={head} position={[0, refined ? 1.0 : 1.06, 0]} scale={refined ? 0.8 : 1}>
          <mesh material={mats.skin} castShadow>
            <sphereGeometry args={[HEAD, 40, 28]} />
          </mesh>
          <Face
            eyeK={refined ? 0.82 : 1}
            mats={mats}
            eyesRef={eyes}
            browsRef={brows}
            smileRef={smile}
            mouthRef={mouthOpen}
            lashes={LASHES.has(look.hair)}
            ears={!COVERS.includes(look.hair)}
          />
          <Hair style={look.hair} mat={mats.hair} accentMat={mats.accent} capped={look.accessory === 'cap'} mats={mats} />
          <Accessory kind={look.accessory} hair={look.hair} mats={mats} />
          <Beard kind={look.beard} mat={mats.hair} />
          <HeadExtras extras={extras} mats={mats} />
        </group>
      </group>
    </group>
  )
}

export default memo(Chibi)
