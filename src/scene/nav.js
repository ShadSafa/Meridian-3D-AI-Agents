import { LAYOUT } from '../data/team'

const { deskX, deskZ, extraDesks, seatOffset, sideGap, corridorZ, clearX, cabin } = LAYOUT

// Live world positions of every character (and Nova), shared with the camera
// and with Nova so they can follow people around without React re-renders.
export const positions = {}

// Ids of characters currently walking somewhere.
export const walking = new Set()

// The first desks are a grid on the left; the rest fill the open floor on the right.
const GRID = deskX.length * deskZ.length
const onRight = (index) => index >= GRID
export function deskOf(index) {
  if (onRight(index)) return extraDesks[(index - GRID) % extraDesks.length]
  return { x: deskX[index % deskX.length], z: deskZ[Math.floor(index / deskX.length)] }
}

export function deskSeat(index) {
  const desk = deskOf(index)
  return { x: desk.x, z: desk.z - seatOffset, yaw: 0 }
}

export const headSeat = { x: cabin.desk.x, z: cabin.desk.z - 0.6, yaw: 0 }
export const visitSpot = { ...cabin.visit, yaw: Math.atan2(headSeat.x - cabin.visit.x, headSeat.z - cabin.visit.z) }

const DOOR_OUT = { x: cabin.doorX, z: cabin.z1 + 0.55 }
const DOOR_IN = { x: cabin.doorX, z: cabin.z1 - 0.9 }
const extraGap = 1.1
// Walkers on the same aisle keep a little apart, but close to the middle of it.
const lane = (index) => ((index % 10) - 4.5) * 0.04
// The aisle between the two desk rows: halfway between the desks' fronts and the chair backs of the row in front.
const AISLE_Z = 2.3
// The gap between the last desk on the left and the first on the right (2.35 to 3.65): its middle is x 3.0.
const MID_GAP = 3.0

// Desk -> walkway -> aisle (own lane) -> open floor.
function toOpenFloor(index) {
  const seat = deskSeat(index)
  // Right-hand desks leave by the gap on their left, the others by the gap on their right.
  // Each rep uses the middle of the gap beside their desk, never close to a desk or a chair.
  let sideX = onRight(index) ? seat.x - extraGap : seat.x + sideGap
  if (!onRight(index) && seat.x === deskX[deskX.length - 1]) sideX = MID_GAP - 0.15
  if (onRight(index) && seat.x === extraDesks[0].x) sideX = MID_GAP + 0.15
  return [
    { x: sideX, z: seat.z },
    { x: sideX, z: corridorZ + lane(index) },
    { x: clearX + lane(index), z: corridorZ + lane(index) },
  ]
}

// The coffee corner by the left wall.
export const coffeeSpot = { x: -9.0, z: 1.55, yaw: -Math.PI / 2 }

export function pathToCoffee(index) {
  const open = toOpenFloor(index).slice(0, 2)
  const z = open[1].z
  return [...open, { x: coffeeSpot.x - 0.05, z }, { x: coffeeSpot.x, z: coffeeSpot.z }]
}

// The lounge sofa (placed in Office.jsx at x -7.4, z 4.2, facing the camera).
// Four seats, one per cushion, 0.8 apart. The back of the sofa faces the desks, so people
// walk round its right-hand end and sit down from the front.
const SOFA = { x: -7.4, z: 4.2 }
export const SOFA_SEATS = 4
const sofaSeats = Array(SOFA_SEATS).fill(null)
export const SOFA_SEAT_HEIGHT = 0.2 // the cushion is higher than an office chair

export function claimSofa(id) {
  const held = sofaSeats.indexOf(id)
  if (held !== -1) return held
  const free = sofaSeats.indexOf(null)
  if (free !== -1) sofaSeats[free] = id
  return free
}

export function releaseSofa(id) {
  const i = sofaSeats.indexOf(id)
  if (i !== -1) sofaSeats[i] = null
}

export const sofaSeat = (seat) => ({ x: SOFA.x + (seat - (SOFA_SEATS - 1) / 2) * 0.8, z: SOFA.z + 0.1, yaw: 0 })

export function pathToSofa(index, seat = 0) {
  const side = toOpenFloor(index)[0]
  const spot = sofaSeat(seat)
  return [side, { x: side.x, z: AISLE_Z }, { x: SOFA.x + 2.3, z: AISLE_Z }, { x: SOFA.x + 2.3, z: SOFA.z + 0.75 }, { x: spot.x, z: SOFA.z + 0.75 }, { x: spot.x, z: spot.z }]
}

// The filing cabinet stands against the back wall, under the clock (placed in
// Office.jsx), facing the camera. People come up the open floor on its right
// and stand in front of it.
export const CABINET = { x: 2.2, z: -LAYOUT.floor.d / 2 + 0.5, yaw: 0 }
const front = { x: Math.sin(CABINET.yaw), z: Math.cos(CABINET.yaw) }
export const cabinetSpot = { x: CABINET.x + front.x * 1.35, z: CABINET.z + front.z * 1.35, yaw: CABINET.yaw + Math.PI }

export function pathToCabinet(index) {
  const open = toOpenFloor(index)
  const out = open[open.length - 1]
  return [...open, { x: out.x, z: cabinetSpot.z }, { x: cabinetSpot.x, z: cabinetSpot.z }]
}

export function pathToCabin(index) {
  const off = (index % 3) * 0.35 - 0.35
  return [...toOpenFloor(index), DOOR_OUT, DOOR_IN, { x: visitSpot.x + off, z: visitSpot.z }]
}

const back = (path, index) => {
  const seat = deskSeat(index)
  return [...path.slice(0, -1).reverse(), { x: seat.x, z: seat.z }]
}

// Walking routes between the three places a rep can be.
export function route(index, from, to, seat = 0) {
  if (from === to) return []
  const leg = { cabin: pathToCabin, coffee: pathToCoffee, cabinet: pathToCabinet, sofa: (i) => pathToSofa(i, seat) }
  if (from === 'desk') return leg[to](index)
  if (to === 'desk') return back(leg[from](index), index)
  return [...route(index, from, 'desk', seat), ...route(index, 'desk', to, seat)]
}

export function placeOf(index, place, seat = 0) {
  if (place === 'sofa') return sofaSeat(seat)
  if (place === 'coffee') return coffeeSpot
  if (place === 'cabinet') return cabinetSpot
  if (place === 'cabin') {
    const p = pathToCabin(index).at(-1)
    return { ...p, yaw: Math.atan2(headSeat.x - p.x, headSeat.z - p.z) }
  }
  return deskSeat(index)
}

export function wrapAngle(a) {
  return ((((a + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI
}

export function dampAngle(current, target, lambda, dt) {
  return current + wrapAngle(target - current) * (1 - Math.exp(-lambda * dt))
}
