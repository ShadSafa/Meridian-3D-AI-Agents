import { runAgentTask } from './ai/agents'
import { askNeon, callMeeting, endMeeting } from './ai/neon'
import { coach } from './ai/nova'
import { addDeal, advanceDeal, moveDeal } from './crm'
import { OPEN_STAGES } from './data/crm'
import { makeMember } from './data/looks'
import { getState, selectMember, setState, updateMember } from './store'
import { exportWorkspace, importWorkspace } from './workspace'

const findRep = (key) => {
  const k = String(key ?? '').toLowerCase()
  return getState().members.find((m) => m.id === key || m.name.toLowerCase() === k)
}

// window.MeridianHQ: a small API so a host app can feed real CRM events into the
// dashboard (from a WebSocket, polling loop, webhook relay, etc.).
export function installApi() {
  window.MeridianHQ = {
    getState,
    addDeal({ owner, ownerId, ...deal }) {
      const rep = findRep(ownerId ?? owner) ?? getState().members[0]
      return addDeal({ stage: OPEN_STAGES[0], ...deal, ownerId: rep.id }, 'api')
    },
    moveDeal: (id, stage) => moveDeal(id, stage, 'api'),
    advanceDeal: (id) => advanceDeal(id, 'api'),
    addRep: (rep) => {
      const member = makeMember(rep)
      setState((s) => ({ members: [...s.members, member] }))
      return member
    },
    updateRep: (key, patch) => {
      const rep = findRep(key)
      if (rep) updateMember(rep.id, patch)
    },
    setRepTask: (key, task) => {
      const rep = findRep(key)
      if (rep) updateMember(rep.id, { task })
    },
    celebrate: (key) => {
      const rep = findRep(key)
      if (rep) updateMember(rep.id, { celebrateUntil: Date.now() + 2800 })
    },
    coach: (key) => {
      const rep = findRep(key)
      if (rep) coach(rep.id)
    },
    focus: (key) => selectMember(findRep(key)?.id ?? null),
    showPanel: (panel) => setState({ panel: panel ?? null }),
    callMeeting,
    endMeeting,
    command: askNeon,
    work: (key, dealId) => {
      const rep = findRep(key)
      if (rep) return runAgentTask(rep.id, dealId)
    },
    importWorkspace,
    exportWorkspace,
  }
}
