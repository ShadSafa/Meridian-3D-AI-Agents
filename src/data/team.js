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
  // Neon's glass office in the back-right corner.
  cabin: { x0: 4.4, z1: -1.7, doorX: 5.2, desk: { x: 7.5, z: -4.6 }, visit: { x: 7.1, z: -3.55 } },
  screen: { x: -3.2, y: 2.7, w: 7, h: 3.5 },
}

const SEED = [
  { id: 'emma', name: 'Emma', role: 'Senior Closer', color: '#F26B3A', skin: '#f3c9a8', hair: 'bun', hairColor: '#2b1a12', accessory: 'headset', outfit: 'blazer', sales: 41250, target: 45000, deals: 14, calls: 186, skill: 1.3 },
  { id: 'jake', name: 'Jake', role: 'Account Executive', color: '#2F6FEB', skin: '#d8a27c', hair: 'spiky', hairColor: '#17171c', accessory: 'glasses', outfit: 'tee', sales: 37480, target: 42000, deals: 12, calls: 164, skill: 1.15 },
  { id: 'sophie', name: 'Sophie', role: 'SDR Lead', color: '#1FA971', skin: '#f7d6bd', hair: 'long', hairColor: '#6b3a22', accessory: null, outfit: 'hoodie', sales: 33900, target: 40000, deals: 13, calls: 241, skill: 1.1 },
  { id: 'ryan', name: 'Ryan', role: 'Account Executive', color: '#0EA5E9', skin: '#c58a63', hair: 'short', hairColor: '#121212', accessory: 'cap', outfit: 'hoodie', sales: 22640, target: 40000, deals: 8, calls: 133, skill: 0.85 },
  { id: 'chloe', name: 'Chloe', role: 'Growth Rep', color: '#7B61FF', skin: '#efc3a0', hair: 'bob', hairColor: '#3B2A4F', accessory: null, outfit: 'tee', sales: 28870, target: 38000, deals: 10, calls: 171, skill: 1.0 },
  { id: 'daniel', name: 'Daniel', role: 'Enterprise AE', color: '#1F2A44', skin: '#b67852', hair: 'short', hairColor: '#2a1c12', accessory: 'glasses', outfit: 'blazer', sales: 39960, target: 50000, deals: 7, calls: 98, skill: 1.05 },
  { id: 'grace', name: 'Grace', role: 'Sales Rep', color: '#14B8A6', skin: '#e9b892', hair: 'hijab', hairColor: '#E8DCCB', accessory: 'headset', outfit: 'blazer', sales: 25310, target: 36000, deals: 9, calls: 152, skill: 0.95 },
  { id: 'leo', name: 'Leo', role: 'SDR', color: '#4F46E5', skin: '#c8916a', hair: 'short', hairColor: '#1a1a1a', accessory: 'headset', outfit: 'hoodie', sales: 19650, target: 32000, deals: 7, calls: 204, skill: 0.9 },
  { id: 'max', name: 'Max', role: 'Junior Rep', color: '#E9B949', skin: '#d39e75', hair: 'curly', hairColor: '#3a2416', accessory: 'headset', outfit: 'hoodie', sales: 14780, target: 30000, deals: 6, calls: 119, skill: 0.8 },
]

// Neon, the AI head of sales, runs the floor from the glass office.
export const HEAD = {
  id: 'neon',
  name: 'Neon',
  role: 'AI Head of Sales',
  look: { skin: '#e2b48c', color: '#2A2A2E', hair: 'short', hairColor: '#9a9aa1', accessory: 'glasses', outfit: 'blazer' },
}

export const SEED_MEMBERS = SEED.map((m) => ({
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
