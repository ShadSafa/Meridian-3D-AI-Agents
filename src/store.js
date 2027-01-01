import { useSyncExternalStore } from 'react'
import { canActOn } from './lib/canAct'
import { PACK } from './pack'
import { applyAgentOverrides } from './agentCfg'
import { STORAGE_KEY, withClientDesign } from './config'
import { SEED_DEALS, WON, isSalesWon, migrateDeals, syncDealCounter } from './data/crm'
import { creditLateWins } from './salesCredit'
import { SEED_MEMBERS, withNewRoster } from './data/team'
import { setMoneyFormat } from './lib/stats'
import { session } from './session'
import { seedSettings, seedSkills } from './starters'

function load(key) {
  try {
    return JSON.parse(localStorage.getItem(key))
  } catch {
    return null
  }
}

// Shared data from the server when there is one (a brand-new server starts
// from this browser's data, or the demo data), else browser storage.
const saved = session.workspace ?? load(STORAGE_KEY) ?? {}
const settings = seedSettings(withClientDesign(saved.settings))
setMoneyFormat(settings.currency, settings.locale)
applyAgentOverrides(settings.agents)
if (saved.deals) syncDealCounter(saved.deals)

// A tiny global store. React components subscribe with useStore(selector);
// the 3D scene reads getState() every frame without re-rendering.
const boot = creditLateWins(
  (saved.members ? withNewRoster(saved.members).map(seedSkills) : SEED_MEMBERS).map((m) => ({ ...m, bubble: null, visiting: false, working: null, coffee: false, lounge: false })),
  migrateDeals(saved.deals ?? SEED_DEALS),
  { isWon: isSalesWon, mainWon: WON },
)
let state = {
  settings,
  // Transient on-floor state never survives a reload.
  members: boot.members,
  deals: boot.deals,
  activity: [],
  toasts: [],
  tab: 'overview',
  modal: null,
  closing: null, // a card about to be closed, waiting for its reason (see closeFlow.js)
  panel: null,
  focusDeal: null,
  dealOpen: null, // id of the deal shown in the details panel
  adapter: null, // status of the connected system (see src/adapters)
  libraryOpen: false, // the filing cabinet screen
  libraryFolder: null, // deal id of the open folder
  cabinetPulse: 0, // when a document was last filed (the cabinet glows)
  contactQuery: '',
  novaOpen: false,
  expanded: false,
  selectedId: null,
  rankBy: 'sales', // leaderboard metric: 'sales' or a KPI key
  config: null, // { kind: 'member' | 'head' | 'coach', id?, draft? }: the Agent Config popup
  ctxMenu: null, // right-click menu { x, y, kind, id }
  agentsRev: 0,
  autoCoach: true,
  nova: { mode: 'patrol', targetId: null, bubble: null },
  head: { bubble: null, busy: false },
  coachRemarksOpen: false,
  calendarDay: null,
  // The AI workforce list survives a reload (this browser only).
  agentLog: Array.isArray(saved.agentLog) ? saved.agentLog.slice(0, 40) : Array.isArray(load('meridian.agentLog')) ? load('meridian.agentLog').slice(0, 40) : [],
  emails: (saved.emails ?? []).map((e) => (e.status === 'writing' ? { ...e, status: 'draft' } : e)),
  emailOpen: null,
  // What waits for a person (and the AI workforce list) is shared through the server, so every signed-in person sees it.
  approvals: Array.isArray(saved.approvals) ? saved.approvals : [],
  ai: { status: 'checking', model: null, provider: null, models: [], budget: 'off' },
  chat: [
    {
      id: 0,
      role: 'assistant',
      content:
        `Hi, I'm ${PACK.head.name}, your ${PACK.head.role}. I run this office: have a ${PACK.terms.worker} follow up a ${PACK.terms.client}, assign a new ${PACK.terms.item}, move a ${PACK.terms.item} or coach someone, and the team will do it.`,
    },
  ],
  chatBusy: false,
}

const listeners = new Set()

export const getState = () => state

export function setState(update) {
  const patch = typeof update === 'function' ? update(state) : update
  state = { ...state, ...patch }
  listeners.forEach((listener) => listener())
}

export function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// The selector must return something already in the state (not a new object),
// otherwise useSyncExternalStore re-renders forever.
export function useStore(selector) {
  return useSyncExternalStore(subscribe, () => selector(state))
}

let lastId = 0
export const nextId = () => ++lastId

export function updateMember(id, patch) {
  setState((s) => ({
    members: s.members.map((m) => (m.id === id ? { ...m, ...(typeof patch === 'function' ? patch(m) : patch) } : m)),
  }))
}

export function pushActivity(entry) {
  setState((s) => ({ activity: [{ id: nextId(), at: Date.now(), ...entry }, ...s.activity].slice(0, 60) }))
}

export function pushChat(message) {
  setState((s) => ({ chat: [...s.chat, { id: nextId(), ...message }].slice(-60) }))
}

export function toast(message) {
  const id = nextId()
  setState((s) => ({ toasts: [...s.toasts, { id, ...message }].slice(-4) }))
  setTimeout(() => setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 4500)
}

export const setNova = (patch) => setState((s) => ({ nova: { ...s.nova, ...patch } }))
export const setHead = (patch) => setState((s) => ({ head: { ...s.head, ...patch } }))
export const selectMember = (id) => setState({ selectedId: id })
export const setRankBy = (rankBy) => setState({ rankBy })
export function openConfig(config) {
  if (config?.kind === 'member' && config.id && !canActOn(state.members, config.id)) {
    setState({ ctxMenu: null })
    return toast({ tone: 'error', title: 'Not yours to configure', body: 'This rep does not report to you.' })
  }
  setState({ config, ctxMenu: null })
}
export const closeConfig = () => setState({ config: null })
export const openAgentMenu = (menu) => setState({ ctxMenu: menu })
export const closeAgentMenu = () => state.ctxMenu && setState({ ctxMenu: null })
// Saves the head or coach overrides and re-mounts the app so every label updates.
export function saveAgentOverride(kind, patch) {
  const agents = { ...state.settings.agents, [kind]: patch ? { ...state.settings.agents?.[kind], ...patch } : undefined }
  applyAgentOverrides(agents)
  setState({ settings: { ...state.settings, agents }, agentsRev: state.agentsRev + 1 })
}
export const findMember = (id) => state.members.find((m) => m.id === id)
export function setTab(tab) {
  setState({ tab, expanded: false })
  if (window.location.hash.slice(1) !== tab) window.history.pushState(null, '', tab === 'overview' ? window.location.pathname + window.location.search : `#${tab}`)
}
export const openModal = (modal) => setState({ modal })
export const togglePanel = (panel) => setState((s) => ({ panel: s.panel === panel ? null : panel }))
export const closeModal = () => setState({ modal: null })
export const openDeal = (id) => setState({ dealOpen: id, ctxMenu: null })
export const closeDeal = () => setState({ dealOpen: null })

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Private mode or full storage: the dashboard still works, it just won't persist.
  }
}

export function updateSettings(patch) {
  const next = { ...state.settings, ...patch }
  setMoneyFormat(next.currency, next.locale)
  setState({ settings: next })
}

let lastLog = state.agentLog
subscribe(() => {
  if (state.agentLog !== lastLog) save('meridian.agentLog', (lastLog = state.agentLog))
})

// Persist the workspace (team, deals, settings) a moment after it changes.
let saveTimer
let lastSaved = {}
subscribe(() => {
  const { members, deals, settings, emails } = state
  if (members === lastSaved.members && deals === lastSaved.deals && settings === lastSaved.settings && emails === lastSaved.emails) return
  lastSaved = { members, deals, settings, emails }
  clearTimeout(saveTimer)
  // With the server, sync.js saves to it instead.
  if (!session.server) saveTimer = setTimeout(() => save(STORAGE_KEY, { members, deals, settings, emails }), 400)
})

// The persisted part of a member: everything except what only exists on the 3D floor.
export const TRANSIENT = ['bubble', 'visiting', 'working', 'coffee', 'lounge', 'filing', 'atCabinet']
export const persistable = ({ members, deals, emails, settings, approvals, agentLog }) => ({
  members: members.map((m) => Object.fromEntries(Object.entries(m).filter(([k]) => !TRANSIENT.includes(k)))),
  deals,
  emails,
  settings,
  approvals,
  agentLog: agentLog.slice(0, 40),
})

// Replaces the shared data with what the server has (changes from other
// people), keeping each member's on-floor state.
export function applyWorkspace(data) {
  const prev = JSON.stringify(state.settings.agents ?? {})
  const nextSettings = seedSettings(withClientDesign(data.settings))
  setMoneyFormat(nextSettings.currency, nextSettings.locale)
  applyAgentOverrides(nextSettings.agents)
  syncDealCounter(data.deals)
  setState((s) => {
    const credited = creditLateWins(
      withNewRoster(data.members).map(seedSkills).map((m) => ({ bubble: null, visiting: false, working: null, coffee: false, lounge: false, ...s.members.find((x) => x.id === m.id), ...m })),
      migrateDeals(data.deals),
      { isWon: isSalesWon, mainWon: WON },
    )
    return {
    settings: nextSettings,
    deals: credited.deals,
    emails: (data.emails ?? []).map((e) => (e.status === 'writing' ? { ...e, status: 'draft' } : e)),
    members: credited.members,
    approvals: Array.isArray(data.approvals) ? data.approvals : s.approvals,
    agentLog: Array.isArray(data.agentLog) ? data.agentLog.slice(0, 40) : s.agentLog,
    agentsRev: JSON.stringify(nextSettings.agents ?? {}) === prev ? s.agentsRev : s.agentsRev + 1,
    }
  })
}
