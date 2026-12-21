import { DEFAULT_SETTINGS } from './config'
import { ALL_STAGES, OPEN_STAGES, SEED_DEALS, nextDealId, syncDealCounter } from './data/crm'
import { makeMember } from './data/looks'
import { SEED_MEMBERS } from './data/team'
import { seedSkills } from './starters'
import { getState, setState, toast, updateSettings } from './store'

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

export function exportWorkspace() {
  const { settings, members, deals } = getState()
  const data = { app: 'meridian-hq', version: 1, exportedAt: new Date().toISOString(), settings, members, deals }
  download(`meridian-hq-workspace-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2), 'application/json')
}

function normaliseDeal(d, members) {
  const owner = members.find((m) => m.id === d.ownerId || m.name.toLowerCase() === String(d.owner ?? '').toLowerCase()) ?? members[0]
  const created = Date.parse(d.createdAt ?? d.created ?? '') || Date.now()
  return {
    id: d.id ?? nextDealId(),
    title: String(d.title ?? 'Untitled deal'),
    company: String(d.company ?? 'Unknown company'),
    value: Number(String(d.value ?? 0).replace(/[^0-9.]/g, '')) || 0,
    stage: ALL_STAGES.find((s) => s.toLowerCase() === String(d.stage ?? '').toLowerCase()) ?? OPEN_STAGES[0],
    ownerId: owner?.id,
    createdAt: created,
    updatedAt: Date.parse(d.updatedAt ?? '') || created,
  }
}

// Accepts a file exported by exportWorkspace(), or any { members, deals } JSON.
export function importWorkspace(json) {
  const data = typeof json === 'string' ? JSON.parse(json) : json
  const members = (data.members ?? []).map(makeMember).map(seedSkills)
  if (!members.length) throw new Error('The file has no "members" array.')
  const deals = (data.deals ?? []).map((d) => normaliseDeal(d, members))
  syncDealCounter(deals)
  setState({ members, deals, activity: [], selectedId: null })
  if (data.settings) updateSettings(data.settings)
  toast({ tone: 'info', title: 'Workspace imported', body: `${members.length} reps · ${deals.length} deals` })
}

function parseCsv(text) {
  const rows = []
  let row = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cell)
      if (row.some((c) => c.trim())) rows.push(row)
      row = []
      cell = ''
    } else cell += ch
  }
  row.push(cell)
  if (row.some((c) => c.trim())) rows.push(row)
  return rows
}

// CSV columns (any order, case-insensitive): title, company, value, stage, owner, created.
// Owners are matched to reps by name; unknown owners get added as new reps.
export function importDealsCsv(text) {
  const [header, ...rows] = parseCsv(text)
  if (!header) throw new Error('The CSV file is empty.')
  const cols = header.map((h) => h.trim().toLowerCase())
  const col = (row, ...names) => {
    const i = cols.findIndex((c) => names.includes(c))
    return i === -1 ? undefined : row[i]?.trim()
  }
  let members = [...getState().members]
  const raw = rows.map((r) => ({
    title: col(r, 'title', 'deal', 'deal title', 'name'),
    company: col(r, 'company', 'account', 'client'),
    value: col(r, 'value', 'amount', 'price'),
    stage: col(r, 'stage', 'status'),
    owner: col(r, 'owner', 'rep', 'assigned to'),
    created: col(r, 'created', 'date', 'created at'),
  }))
  for (const d of raw) {
    if (d.owner && !members.some((m) => m.name.toLowerCase() === d.owner.toLowerCase())) members = [...members, makeMember({ name: d.owner })]
  }
  const deals = raw.map((d) => normaliseDeal(d, members))
  setState((s) => ({ members, deals: [...deals, ...s.deals] }))
  toast({ tone: 'info', title: 'Deals imported', body: `${deals.length} deals added to the pipeline` })
}

export function resetDemo() {
  syncDealCounter(SEED_DEALS)
  setState({ members: SEED_MEMBERS, deals: SEED_DEALS, activity: [], selectedId: null })
  updateSettings(DEFAULT_SETTINGS)
  toast({ tone: 'info', title: 'Demo data restored' })
}

export function startEmpty() {
  setState({ members: [makeMember({ name: getState().settings.adminName || 'You' })], deals: [], activity: [], selectedId: null })
  updateSettings({ demo: false, agentMode: 'approve' })
  toast({ tone: 'info', title: 'Fresh workspace', body: 'Add your team and deals to get started.' })
}
