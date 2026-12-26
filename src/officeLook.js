// Options for how the 3D office looks (Settings > Office look). Pure data, no 3D here: src/scene reads it.
export const FLOORS = [
  ['wood', 'Light wood'],
  ['darkwood', 'Dark wood'],
  ['concrete', 'Concrete'],
  ['carpet', 'Carpet'],
]
// The tones each floor is made of (wood boards or speckle), plus the plain base colour for concrete and carpet.
export const FLOOR_TONES = {
  wood: { tones: ['#c9a37c', '#c09670', '#d1ad86', '#bb8f69', '#c6a07a', '#cda882'], grain: '#7a5435', edge: '#6b4a30', roughness: 0.62 },
  darkwood: { tones: ['#6e4a33', '#664329', '#765036', '#5c3d27', '#6a472e', '#72502f'], grain: '#2e1c10', edge: '#2a1a0f', roughness: 0.55 },
  concrete: { base: '#b9bbbf', speck: ['#a4a6aa', '#cfd1d4'], roughness: 0.85 },
  carpet: { base: '#7d8794', speck: ['#6f7885', '#8b95a2'], roughness: 1 },
}

// Wall colours: the wall glass tint and the accent wall behind the screen.
export const WALLS = [
  ['warm', 'Warm white', { wall: '#F4EFE7', accentWall: '#C9D4C3' }],
  ['white', 'Clean white', { wall: '#F7F7F8', accentWall: '#DDE2EA' }],
  ['sage', 'Sage', { wall: '#E4EBDD', accentWall: '#9FB89A' }],
  ['sky', 'Sky blue', { wall: '#E3EEF7', accentWall: '#9DBBD6' }],
  ['sand', 'Sand', { wall: '#EFE4D2', accentWall: '#D8BE97' }],
]

export const SEASONS = [
  ['none', 'None'],
  ['ramadan', 'Ramadan'],
  ['national', 'National Day'],
  ['christmas', 'Christmas'],
]

export const LIGHTS = [
  ['auto', 'Follow the clock'],
  ['day', 'Daylight'],
  ['evening', 'Warm evening'],
  ['night', 'Night'],
]
// Light levels for each mood: [ambient, hemisphere, sun, sun colour, environment, window brightness].
export const LIGHT_LEVELS = {
  day: { ambient: 0.5, hemi: 0.8, sun: 1.8, sunColor: '#ffffff', env: 0.5, sky: ['#ffffff', '#e6e6ea'], window: 1 },
  evening: { ambient: 0.4, hemi: 0.55, sun: 1.2, sunColor: '#ffb27a', env: 0.35, sky: ['#ffe2cc', '#d9b9a0'], window: 0.8 },
  night: { ambient: 0.22, hemi: 0.3, sun: 0.35, sunColor: '#9db4ff', env: 0.15, sky: ['#8ea0d8', '#2a2f4a'], window: 0.35 },
}

// 'auto' follows the clock: daylight 07:00-17:00, a warm evening until 20:00, night after that.
export const resolveLight = (light, hour) => (light !== 'auto' ? light : hour >= 7 && hour < 17 ? 'day' : hour >= 17 && hour < 20 ? 'evening' : 'night')

export const DECOR = [
  ['rugs', 'Rugs'],
  ['posters', 'Framed posters'],
  ['plants', 'More plants'],
]

// How the people are drawn: the original round cartoon figures, or realistic proportions (small head, long legs, elbows and knees).
export const CHARACTERS = [
  ['refined', 'Refined cartoon'],
  ['cartoon', 'Cartoon'],
  ['humanoid', 'Humanoid (experimental)'],
]
export const DEFAULT_OFFICE = { characters: 'refined', floor: 'wood', wall: 'warm', season: 'none', light: 'day', decor: { rugs: false, posters: false, plants: false } }

// The saved choice, with anything missing or unknown replaced by the default.
export function officeOf(settings) {
  const o = settings?.office ?? {}
  const pick = (list, v, d) => (list.some(([k]) => k === v) ? v : d)
  return {
    characters: pick(CHARACTERS, o.characters, DEFAULT_OFFICE.characters),
    floor: pick(FLOORS, o.floor, DEFAULT_OFFICE.floor),
    wall: pick(WALLS, o.wall, DEFAULT_OFFICE.wall),
    season: pick(SEASONS, o.season, DEFAULT_OFFICE.season),
    light: pick(LIGHTS, o.light, DEFAULT_OFFICE.light),
    decor: { ...DEFAULT_OFFICE.decor, ...(o.decor ?? {}) },
  }
}
export const wallColors = (wall) => WALLS.find(([k]) => k === wall)?.[2] ?? WALLS[0][2]
export const officeKey = (o) => `${o.floor}|${o.wall}|${o.season}|${o.light}|${Object.entries(o.decor).filter(([, v]) => v).map(([k]) => k).join('+')}`
