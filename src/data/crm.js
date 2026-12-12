import { seeded } from '../lib/stats'
import { SEED_MEMBERS } from './team'

export const STAGES = ['Lead', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost']
export const OPEN_STAGES = ['Lead', 'Qualified', 'Proposal', 'Negotiation']

export const STAGE_TONE = {
  Lead: 'blue',
  Qualified: 'violet',
  Proposal: 'amber',
  Negotiation: 'amber',
  Won: 'green',
  Lost: 'red',
}

// Fictional client companies, each with a primary contact.
export const COMPANIES = [
  { name: 'Nimbus Labs', color: '#2F6FEB', contact: 'Sana Khan', phone: '+92 300 412 7781' },
  { name: 'Arc Retail', color: '#F26B3A', contact: 'Ali Raza', phone: '+92 321 556 0192' },
  { name: 'BlueOak Bank', color: '#1F2A44', contact: 'Mehwish Iqbal', phone: '+92 333 870 2210' },
  { name: 'Zentra Health', color: '#14B8A6', contact: 'David Chen', phone: '+1 415 555 0143' },
  { name: 'Kite Logistics', color: '#0EA5E9', contact: 'Usman Tariq', phone: '+92 345 220 9984' },
  { name: 'Mira Foods', color: '#E9B949', contact: 'Maria Lopez', phone: '+34 612 555 019' },
  { name: 'Pixel Forge', color: '#7B61FF', contact: 'Hira Sheikh', phone: '+92 312 778 4410' },
  { name: 'Atlas Motors', color: '#2A2A2E', contact: 'James Carter', phone: '+44 7700 900 412' },
  { name: 'Lumen Edu', color: '#1FA971', contact: 'Noor Fatima', phone: '+92 301 665 2307' },
  { name: 'Sora Travel', color: '#E5484D', contact: 'Kiran Shah', phone: '+971 50 555 0187' },
  { name: 'Vertex Cloud', color: '#4F46E5', contact: 'Farhan Malik', phone: '+92 322 119 6650' },
  { name: 'Harbor Homes', color: '#B45309', contact: 'Ahmed Farooq', phone: '+92 336 404 7712' },
]

export const DEAL_TITLES = [
  'Annual SaaS License',
  'Website Redesign',
  'CRM Migration',
  'Cloud Hosting Plan',
  'Mobile App Build',
  'Support Retainer',
  'Analytics Suite',
  'Security Audit',
  'Marketing Automation',
  'Hardware Refresh',
  'Team Training',
  'API Integration',
]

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
const STAGE_WEIGHTS = [
  ['Lead', 5],
  ['Qualified', 5],
  ['Proposal', 5],
  ['Negotiation', 4],
  ['Won', 6],
  ['Lost', 2],
]

function pickStage(r) {
  const total = STAGE_WEIGHTS.reduce((s, [, w]) => s + w, 0)
  let x = r * total
  for (const [stage, w] of STAGE_WEIGHTS) {
    if ((x -= w) < 0) return stage
  }
  return 'Lead'
}

let dealNumber = 1050
export const nextDealId = () => `DL-${++dealNumber}`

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
    value: Math.round((1200 + rnd() * 7800) / 10) * 10,
    stage: stage ?? 'Lead',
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
