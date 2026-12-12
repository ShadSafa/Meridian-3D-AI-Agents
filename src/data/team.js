import { PACK } from '../pack'

// Office floor plan, in world units. The camera looks at it from the +z side.
export const LAYOUT = {
  floor: { w: 20, d: 13 },
  wallHeight: 5,
  deskX: [-8, -5.6, -3.2, -0.8, 1.6],
  deskZ: [-2.3, 1.2],
  seatOffset: 0.55, // chair sits this far behind the desk centre
  sideGap: 1.2, // walkway between two desks, measured from a seat
  corridorZ: -0.75, // aisle between the two desk rows
  clearX: 3.1, // everything right of this line is open floor
  meeting: { x: 6.7, z: 2.75, tableRadius: 1.3, seatRadius: 1.9, ringRadius: 2.55 },
  // The head agent's glass office in the back-right corner.
  cabin: { x0: 4.4, z1: -1.7, doorX: 5.2, desk: { x: 7.5, z: -4.6 }, visit: { x: 7.1, z: -3.55 } },
  screen: { x: -3.2, y: 2.7, w: 7, h: 3.5 },
}

// Neon-style head agent from the office pack: runs the floor from the glass office.
export const HEAD = {
  id: PACK.head.id ?? 'head',
  name: PACK.head.name,
  role: PACK.head.role,
  look: PACK.head.look,
}

export const SEED_MEMBERS = PACK.roster.map((m) => ({
  ...m,
  task: m.accessory === 'headset' ? 'calling' : 'typing',
  celebrateUntil: 0,
  guidedUntil: 0,
  lastDeal: null,
  lastTip: null,
  bubble: null,
  visiting: false,
  working: null,
}))

// Team revenue for the 11 months before the current one.
export const PAST_REVENUE = [168400, 174900, 181200, 177300, 192800, 205100, 199400, 214600, 226300, 219800, 238500]
export const PAST_TARGET = [200000, 205000, 210000, 215000, 225000, 235000, 240000, 250000, 262000, 272000, 290000]

const now = new Date()
export const MONTHS = Array.from({ length: 12 }, (_, i) => {
  const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1)
  return d.toLocaleString('en-US', { month: 'short' })
})
export const CURRENT_MONTH = now.toLocaleString('en-US', { month: 'long' })
