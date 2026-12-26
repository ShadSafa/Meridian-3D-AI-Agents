import { PACK } from '../pack'
import { SHIRT_COLORS, SKIN_TONES, HAIR_COLORS } from './lookOptions.js'

export * from './lookOptions.js'

let counter = 0


// Fills in anything missing so imported or new reps always render.
export function makeMember(partial = {}) {
  const name = partial.name?.trim() || `New ${PACK.terms.worker}`
  return {
    id: partial.id ?? `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}${counter++}`,
    name,
    role: partial.role ?? PACK.defaultRole ?? 'Team member',
    color: partial.color ?? SHIRT_COLORS[counter % SHIRT_COLORS.length],
    gender: partial.gender ?? '',
    skin: partial.skin ?? SKIN_TONES[2],
    hair: partial.hair ?? 'short',
    hairColor: partial.hairColor ?? HAIR_COLORS[1],
    accessory: partial.accessory || null,
    outfit: partial.outfit ?? 'tee',
    beard: partial.beard ?? '',
    extras: partial.extras ?? [],
    deskItem: partial.deskItem ?? '',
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
    callUntil: 0,
    lastDeal: null,
    lastTip: null,
  }
}
