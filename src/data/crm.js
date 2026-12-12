import { PACK } from '../pack'
import { seeded } from '../lib/stats'
import { SEED_MEMBERS } from './team'
import { randomValue } from '../metrics'

const stages = PACK.stages
export const STAGES = stages.map((s) => s.id)
export const OPEN_STAGES = stages.filter((s) => s.kind === 'open').map((s) => s.id)
// The stage that credits the owner, and the stage for deals that fell through.
export const WON = stages.find((s) => s.kind === 'won').id
export const LOST = stages.find((s) => s.kind === 'lost').id
export const CLOSED = [WON, LOST]
export const isOpen = (stage) => OPEN_STAGES.includes(stage)
export const STAGE_TONE = Object.fromEntries(stages.map((s) => [s.id, s.tone]))
export const STAGE_LABEL = Object.fromEntries(stages.map((s) => [s.id, s.label]))
export const stageOf = (id) => stages.find((s) => s.id === id)

// Demo clients, each with a primary contact.
export const COMPANIES = PACK.companies
export const DEAL_TITLES = PACK.titles

const FALLBACK_COLORS = ['#2F6FEB', '#F26B3A', '#14B8A6', '#7B61FF', '#1FA971', '#0EA5E9', '#E9B949', '#2A2A2E']
const hash = (text) => [...text].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7)

// Known demo companies carry contact details; anything else gets a stable colour.
export const companyOf = (name = '') =>
  COMPANIES.find((c) => c.name === name) ?? { name, color: FALLBACK_COLORS[hash(name) % FALLBACK_COLORS.length], contact: '', phone: '' }
export const emailOf = (company) => {
  const c = companyOf(company)
  if (!c.contact) return ''
  return `${c.contact.split(' ')[0].toLowerCase()}@${c.name.toLowerCase().replace(/[^a-z0-9]/g, '')}.co`
}

const DAY = 864e5
const STAGE_WEIGHTS = stages.map((s) => [s.id, s.weight ?? 1])

function pickStage(r) {
  const total = STAGE_WEIGHTS.reduce((s, [, w]) => s + w, 0)
  let x = r * total
  for (const [stage, w] of STAGE_WEIGHTS) {
    if ((x -= w) < 0) return stage
  }
  return OPEN_STAGES[0]
}

let dealNumber = 1050
export const nextDealId = () => `${PACK.terms.idPrefix ?? 'ID-'}${++dealNumber}`

// Keeps new ids unique after loading saved or imported deals.
export function syncDealCounter(deals) {
  for (const d of deals) {
    const n = Number(String(d.id).replace(/\D/g, ''))
    if (n > dealNumber) dealNumber = n
  }
}

export function makeDeal(rnd, at = Date.now(), stage) {
  const company = COMPANIES[Math.floor(rnd() * COMPANIES.length)]
  return {
    id: nextDealId(),
    title: DEAL_TITLES[Math.floor(rnd() * DEAL_TITLES.length)],
    company: company.name,
    value: randomValue(rnd),
    stage: stage ?? OPEN_STAGES[0],
    ownerId: SEED_MEMBERS[Math.floor(rnd() * SEED_MEMBERS.length)].id,
    createdAt: at,
    updatedAt: at,
  }
}

const rnd = seeded(7)
const now = Date.now()
export const SEED_DEALS = Array.from({ length: 30 }, () => {
  const created = now - (1 + rnd() * 26) * DAY
  const deal = makeDeal(rnd, created, pickStage(rnd()))
  return { ...deal, updatedAt: created + rnd() * (now - created) }
})
