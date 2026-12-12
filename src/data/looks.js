import { PACK } from '../pack'

// Everything the Character Studio can change about a rep's 3D look.
export const SKIN_TONES = ['#f6d2b8', '#f3c9a8', '#e9b892', '#d8a27c', '#c58a63', '#b67852', '#8d5a3b', '#6b4029']
export const HAIR_STYLES = [
  ['short', 'Short'],
  ['spiky', 'Spiky'],
  ['bun', 'Bun'],
  ['long', 'Long'],
  ['bob', 'Bob'],
  ['curly', 'Curly'],
  ['hijab', 'Hijab'],
]
export const HAIR_COLORS = ['#121212', '#2b1a12', '#5a3a22', '#8a5a2b', '#c99a5b', '#b0b0b5', '#3B2A4F', '#E8DCCB']
export const OUTFITS = [
  ['blazer', 'Blazer'],
  ['hoodie', 'Hoodie'],
  ['tee', 'T-shirt'],
]
export const ACCESSORIES = [
  ['', 'None'],
  ['headset', 'Headset'],
  ['glasses', 'Glasses'],
  ['cap', 'Cap'],
]
export const SHIRT_COLORS = ['#F26B3A', '#2F6FEB', '#1FA971', '#0EA5E9', '#7B61FF', '#1F2A44', '#14B8A6', '#E9B949', '#E5484D', '#2A2A2E']

let counter = 0


// Fills in anything missing so imported or new reps always render.
export function makeMember(partial = {}) {
  const name = partial.name?.trim() || `New ${PACK.terms.worker}`
  return {
    id: partial.id ?? `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}${counter++}`,
    name,
    role: partial.role ?? PACK.defaultRole ?? 'Team member',
    color: partial.color ?? SHIRT_COLORS[counter % SHIRT_COLORS.length],
    skin: partial.skin ?? SKIN_TONES[2],
    hair: partial.hair ?? 'short',
    hairColor: partial.hairColor ?? HAIR_COLORS[1],
    accessory: partial.accessory || null,
    outfit: partial.outfit ?? 'tee',
    sales: Number(partial.sales) || 0,
    target: Number(partial.target) || 30000,
    deals: Number(partial.deals) || 0,
    calls: Number(partial.calls) || 0,
    skill: Number(partial.skill) || 1,
    task: partial.task ?? 'typing',
    kpis: partial.kpis ?? [],
    skills: partial.skills ?? [],
    // Behaviour (Agent Config popup)
    active: partial.active ?? true,
    autonomy: partial.autonomy ?? 'inherit', // inherit | auto | approve
    tone: partial.tone ?? '',
    instructions: partial.instructions ?? '',
    signature: partial.signature ?? '',
    model: partial.model ?? '',
    temperature: partial.temperature ?? 0.8,
    celebrateUntil: 0,
    guidedUntil: 0,
    lastDeal: null,
    lastTip: null,
  }
}
