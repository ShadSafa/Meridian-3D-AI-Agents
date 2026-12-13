import { FLOOR_SEATS } from '../config'
import { LAYOUT } from '../data/team'

const { deskX, deskZ, seatOffset, sideGap, corridorZ, clearX, meeting, cabin } = LAYOUT

// Live world positions of every character (and Nova), shared with the camera
// and with Nova so they can follow people around without React re-renders.
export const positions = {}

// Ids of characters currently walking somewhere.
export const walking = new Set()

// Meeting chairs: one per desk plus Neon's seat at the head of the table.
export const MEETING_SEATS = FLOOR_SEATS + 1
export const HEAD_SEAT = FLOOR_SEATS

export function deskOf(index) {
  return { x: deskX[index % deskX.length], z: deskZ[Math.floor(index / deskX.length)] }
}

export function deskSeat(index) {
  const desk = deskOf(index)
  return { x: desk.x, z: desk.z - seatOffset, yaw: 0 }
}

// Neon sits at angle π (the far side of the table, facing the camera).
const seatAngle = (index) => (index === HEAD_SEAT ? Math.PI : Math.PI + ((index + 1) * Math.PI * 2) / MEETING_SEATS)

const ringPoint = (angle, radius = meeting.ringRadius) => ({
  x: meeting.x + Math.sin(angle) * radius,
  z: meeting.z + Math.cos(angle) * radius,
})

export function meetingSeat(index) {
  const angle = seatAngle(index)
  const p = ringPoint(angle, meeting.seatRadius)
  return { ...p, angle, yaw: Math.atan2(meeting.x - p.x, meeting.z - p.z) }
}

export const headSeat = { x: cabin.desk.x, z: cabin.desk.z - 0.6, yaw: 0 }
export const visitSpot = { ...cabin.visit, yaw: Math.atan2(headSeat.x - cabin.visit.x, headSeat.z - cabin.visit.z) }

const DOOR_OUT = { x: cabin.doorX, z: cabin.z1 + 0.55 }
const DOOR_IN = { x: cabin.doorX, z: cabin.z1 - 0.9 }
const angleOf = (p) => Math.atan2(p.x - meeting.x, p.z - meeting.z)

function ringArc(from, to, radius) {
  const delta = wrapAngle(to - from)
  const steps = Math.max(1, Math.ceil(Math.abs(delta) / 0.35))
  return Array.from({ length: steps + 1 }, (_, k) => ringPoint(from + (delta * k) / steps, radius))
}

const lane = (index) => ((index % 10) - 4.5) * 0.08

// Desk -> walkway -> aisle (own lane) -> open floor.
function toOpenFloor(index) {
  const seat = deskSeat(index)
  const sideX = seat.x + sideGap
  return [
    { x: sideX, z: seat.z },
    { x: sideX, z: corridorZ + lane(index) },
    { x: clearX + lane(index), z: corridorZ + lane(index) },
  ]
}

export function pathToMeeting(index) {
  const open = toOpenFloor(index)
  const target = meetingSeat(index)
  const exit = open[open.length - 1]
  return [...open, ...ringArc(angleOf(exit), target.angle, meeting.ringRadius + (index % 2) * 0.3), { x: target.x, z: target.z }]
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
  return [side, { x: side.x, z: SOFA.z - 1.1 }, { x: SOFA.x + 2.3, z: SOFA.z - 1.1 }, { x: SOFA.x + 2.3, z: SOFA.z + 0.75 }, { x: spot.x, z: SOFA.z + 0.75 }, { x: spot.x, z: spot.z }]
}

// The filing cabinet on the open floor (placed in Office.jsx), facing the same
// way as the sofa (towards the camera). People walk round its right-hand side
// and stand in front of it.
export const CABINET = { x: -1.4, z: 4.3, yaw: 0 }
const front = { x: Math.sin(CABINET.yaw), z: Math.cos(CABINET.yaw) }
export const cabinetSpot = { x: CABINET.x + front.x * 1.35, z: CABINET.z + front.z * 1.35, yaw: CABINET.yaw + Math.PI }

export function pathToCabinet(index) {
  const open = toOpenFloor(index)
  const out = open[open.length - 1]
  const lane2 = 3.4 + lane(index)
  return [...open, { x: out.x, z: lane2 }, { x: cabinetSpot.x + 1.5, z: lane2 }, { x: cabinetSpot.x + 1.5, z: cabinetSpot.z }, { x: cabinetSpot.x, z: cabinetSpot.z }]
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
  const leg = { meeting: pathToMeeting, cabin: pathToCabin, coffee: pathToCoffee, cabinet: pathToCabinet, sofa: (i) => pathToSofa(i, seat) }
  if (from === 'desk') return leg[to](index)
  if (to === 'desk') return back(leg[from](index), index)
  return [...route(index, from, 'desk', seat), ...route(index, 'desk', to, seat)]
}

export function placeOf(index, place, seat = 0) {
  if (place === 'sofa') return sofaSeat(seat)
  if (place === 'meeting') return meetingSeat(index)
  if (place === 'coffee') return coffeeSpot
  if (place === 'cabinet') return cabinetSpot
  if (place === 'cabin') {
    const p = pathToCabin(index).at(-1)
    return { ...p, yaw: Math.atan2(headSeat.x - p.x, headSeat.z - p.z) }
  }
  return deskSeat(index)
}

// Neon: office chair <-> head of the meeting table.
export function headRoute(from, to) {
  if (from === to) return []
  const seat = meetingSeat(HEAD_SEAT)
  const ring = ringPoint(seat.angle)
  const out = [{ x: headSeat.x - 1.35, z: headSeat.z }, DOOR_IN, DOOR_OUT, ring, { x: seat.x, z: seat.z }]
  return to === 'meeting' ? out : [...out.slice(0, -1).reverse(), { x: headSeat.x, z: headSeat.z }]
}

export function wrapAngle(a) {
  return ((((a + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI
}

export function dampAngle(current, target, lambda, dt) {
  return current + wrapAngle(target - current) * (1 - Math.exp(-lambda * dt))
}
