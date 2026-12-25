import { PACK } from '../pack'
import { pastMonths } from '../metrics'
import { seedSkills } from '../starters'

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
  // More desks on the open floor to the right of the first ten.
  extraDesks: [
    { x: 4.4, z: 1.2 },
    { x: 6.6, z: 1.2 },
    { x: 8.8, z: 1.2 },
    { x: 4.4, z: 3.9 },
    { x: 6.6, z: 3.9 },
    { x: 8.8, z: 3.9 },
    // Three empty desks for future reps, in front of Jad, the sales and marketing director and Hana.
    { x: -3.2, z: 3.9 },
    { x: -0.8, z: 3.9 },
    { x: 1.6, z: 3.9 },
  ],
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

export const SEED_MEMBERS = PACK.roster.map((m) => seedSkills({
  ...m,
  task: m.accessory === 'headset' ? 'calling' : 'typing',
  celebrateUntil: 0,
  guidedUntil: 0,
  callUntil: 0,
  lastDeal: null,
  lastTip: null,
  bubble: null,
  visiting: false,
  working: null,
}))

// Team revenue for the 11 months before the current one.
const past = pastMonths(PACK.roster.reduce((sum, m) => sum + (m.target ?? 0), 0))
export const PAST_REVENUE = past.main
export const PAST_TARGET = past.target

const now = new Date()
export const MONTHS = Array.from({ length: 12 }, (_, i) => {
  const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1)
  return d.toLocaleString('en-US', { month: 'short' })
})
export const CURRENT_MONTH = now.toLocaleString('en-US', { month: 'long' })

// A saved workspace keeps its own team; people added to the pack since it was saved join it at the end.
// A rep renamed in the pack (roster entry with "aka") gets the new name in a workspace saved under the old one.
const renamed = (m) => {
  const now = PACK.roster.find((r) => r.id === m.id)
  // Only the old default name is replaced, and only once: a name you typed yourself (nameKept) stays.
  return now && !m.nameKept && !m.nameMigrated && now.name !== m.name && (now.aka ?? []).includes(m.name) ? { ...m, name: now.name, nameMigrated: true } : m
}
export const withNewRoster = (members) => [...members.map(renamed), ...SEED_MEMBERS.filter((m) => !members.some((x) => x.id === m.id))]
