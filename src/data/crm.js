import { PACK } from '../pack'
import { seeded } from '../lib/stats'
import { SEED_MEMBERS } from './team'
import { randomValue } from '../metrics'

// ---- pipelines ----
// A pack has one main pipeline (its top-level "stages") and may add more ("pipelines"), each with its own
// stages, team and head. Stage ids are unique across all pipelines, so a stage id tells which pipeline a card is in.
const mainPipeline = { id: 'main', name: 'Pipeline', lead: '', team: [], about: '', ...PACK.pipeline, stages: PACK.stages }
export const PIPELINES = [mainPipeline, ...(PACK.pipelines ?? []).filter((p) => p.stages?.some((s) => s.kind === 'open'))].map((p) => ({
  ...p,
  open: p.stages.filter((s) => s.kind === 'open').map((s) => s.id),
  won: p.stages.find((s) => s.kind === 'won')?.id,
  lost: p.stages.find((s) => s.kind === 'lost')?.id,
  losts: p.stages.filter((s) => s.kind === 'lost').map((s) => s.id), // a pipeline can end in several ways (declined, cancelled, on hold...)
  ids: p.stages.map((s) => s.id),
}))
const stages = PIPELINES.flatMap((p) => p.stages)
const mainP = PIPELINES[0]
export const pipelineById = (id) => PIPELINES.find((p) => p.id === id) ?? mainP
export const pipelineOfStage = (stage) => PIPELINES.find((p) => p.ids.includes(stage)) ?? mainP
export const pipelineOf = (deal) => pipelineOfStage(deal?.stage)
// The words and fields of a pipeline: what one card is called and which form fields it has.
// Anything a pipeline does not set comes from the pack's own terms, so a one-pipeline pack is unchanged.
export const termsOf = (p) => ({
  item: PACK.terms.item,
  items: PACK.terms.items,
  titleLabel: 'Title',
  companyLabel: 'Company',
  valueLabel: 'Value',
  valueRequired: true,
  companyRequired: true,
  course: false,
  attendees: false,
  meddpicc: false,
  rates: false,
  email: true,
  // The card's Details form: what the date, the contact and the two lists are called in this pipeline. A null title or
  // contact: false hides that part (the data stays on the card).
  closeLabel: 'Expected close',
  contactLabel: 'Contact',
  contact: true,
  country: true,
  trainersTitle: "Trainers (for the proposal's Trainer Bios slide)",
  timelineTitle: "Timeline (for the proposal's Timeline & Milestones slide)",
  ...(p?.terms ?? {}),
})
export const termsOfStage = (stage) => termsOf(pipelineOfStage(stage))

// STAGES, OPEN_STAGES, WON and LOST are the main pipeline's (what the dashboard totals and the demo use);
// ALL_OPEN, isOpen, nextStage and the helpers below cover every pipeline.
export const STAGES = mainP.ids
export const OPEN_STAGES = mainP.open
// The stage that credits the owner, and the stage for deals that fell through (main pipeline).
export const WON = mainP.won
export const LOST = mainP.lost
export const LOSTS = mainP.losts
export const CLOSED = [WON, ...LOSTS]
export const ALL_STAGES = stages.map((s) => s.id)
export const ALL_OPEN = PIPELINES.flatMap((p) => p.open)
export const ALL_CLOSED = PIPELINES.flatMap((p) => [p.won, ...p.losts].filter(Boolean))
export const isOpen = (stage) => ALL_OPEN.includes(stage)
export const isClosedStage = (stage) => ALL_CLOSED.includes(stage)
export const isWonStage = (stage) => PIPELINES.some((p) => p.won === stage)
// Pipelines that count toward the sales totals: the main one, and any marked "sales" (a signed consultancy deal, a public enrollment).
// Finishing a card there credits its owner and shows in the reports and on the wall; finishing one elsewhere (proposals, finance...) does not.
export const SALES_PIPELINES = PIPELINES.filter((p, i) => i === 0 || p.sales)
export const SALES_WON = SALES_PIPELINES.map((p) => p.won).filter(Boolean)
export const SALES_OPEN = SALES_PIPELINES.flatMap((p) => p.open)
export const SALES_LOSTS = SALES_PIPELINES.flatMap((p) => p.losts)
export const isSalesWon = (stage) => SALES_WON.includes(stage)
export const isLostStage = (stage) => PIPELINES.some((p) => p.losts.includes(stage))
// The next open stage of a card's own pipeline, or its won stage after the last one.
export const nextStage = (stage) => {
  const p = pipelineOfStage(stage)
  const i = p.open.indexOf(stage)
  return i === -1 ? null : (p.open[i + 1] ?? p.won)
}
export const prevStage = (stage) => {
  const p = pipelineOfStage(stage)
  const i = p.open.indexOf(stage)
  return i > 0 ? p.open[i - 1] : null
}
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
const STAGE_WEIGHTS = mainP.stages.map((s) => [s.id, s.weight ?? 1])

function pickStage(r) {
  const total = STAGE_WEIGHTS.reduce((s, [, w]) => s + w, 0)
  let x = r * total
  for (const [stage, w] of STAGE_WEIGHTS) {
    if ((x -= w) < 0) return stage
  }
  return OPEN_STAGES[0]
}

// Cards saved under an old step name move to the step the pack says replaced it (pack.stageRenames).
export const migrateStage = (stage) => PACK.stageRenames?.[stage] ?? stage
export const migrateDeals = (deals) => (PACK.stageRenames ? deals.map((d) => (PACK.stageRenames[d.stage] && !ALL_STAGES.includes(d.stage) ? { ...d, stage: PACK.stageRenames[d.stage] } : d)) : deals)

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
// Demo attendees for event-style packs, so the Attendees tab is not empty.
const GIVEN = ['Rita', 'Ziad', 'Karim', 'Hala', 'Fadi', 'Dana', 'Omar', 'Layla', 'Walid', 'Nadine', 'Samir', 'Joumana', 'Tarek', 'Reem']
const FAMILY = ['Haddad', 'Khoury', 'Nassar', 'Saab', 'Aoun', 'Barakat', 'Mansour', 'Fares', 'Daher']
const ATTENDEE_STAGES = PACK.attendeeStages ?? ['Invitations', 'Registrations', 'Payment']
function seedAttendees(rnd, deal) {
  if (!ATTENDEE_STAGES.length) return deal
  const stageIdx = STAGES.indexOf(deal.stage)
  if (stageIdx < STAGES.indexOf(ATTENDEE_STAGES[0]) || LOSTS.includes(deal.stage)) return deal
  const count = 6 + Math.floor(rnd() * 8)
  const fee = Math.max(50, Math.round(deal.value / count / 10) * 10)
  const co = deal.company.toLowerCase().replace(/[^a-z0-9]/g, '')
  const late = deal.stage === ATTENDEE_STAGES[0]
  const attendees = Array.from({ length: count }, (_, i) => {
    const name = `${GIVEN[Math.floor(rnd() * GIVEN.length)]} ${FAMILY[Math.floor(rnd() * FAMILY.length)]}`
    const r = rnd()
    const rsvp = late ? (r < 0.25 ? 'yes' : 'invited') : r < 0.7 ? 'yes' : r < 0.82 ? 'maybe' : r < 0.9 ? 'no' : 'invited'
    const owes = rsvp === 'yes'
    const paidAll = deal.stage === WON || (deal.stage === ATTENDEE_STAGES[2] && rnd() < 0.55)
    const payments = owes && paidAll ? [{ id: `p${i}`, at: deal.updatedAt, amount: fee, method: 'transfer', credited: false }] : []
    return { id: `${deal.id}-a${i}`, name, email: `${name.toLowerCase().replace(/\s+/g, '.')}@${co}.co`, phone: '', rsvp, fee, waived: false, payments, invitedAt: deal.createdAt }
  })
  const date = new Date(now + (7 + Math.floor(rnd() * 30)) * DAY).toISOString().slice(0, 10)
  return { ...deal, attendees, seats: count + 2, seatFee: fee, eventDate: date, venue: 'Beirut HQ, Verdun' }
}

export const SEED_DEALS = Array.from({ length: 30 }, () => {
  const created = now - (1 + rnd() * 26) * DAY
  const deal = makeDeal(rnd, created, pickStage(rnd()))
  const seeded = { ...deal, updatedAt: created + rnd() * (now - created) }
  return PACK.attendees ? seedAttendees(rnd, seeded) : seeded
})
