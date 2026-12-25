import { useEffect } from 'react'
import { COMPANIES, DEAL_TITLES, LOST, OPEN_STAGES, WON } from '../data/crm'
import { addDeal, moveDeal } from '../crm'
import { FLOOR_SEATS } from '../config'
import { SOFA_SEATS, walking } from '../scene/nav'
import { isLeader } from '../sync'
import { getState, setState, updateMember } from '../store'
import { randomValue } from '../metrics'

const TICK_MS = 2500

// Fakes a live CRM: reps switch between calls and typing, open deals move
// down the pipeline (later stages move more often), and new leads arrive.
// Nova's coaching makes a rep's deals progress faster for a while.
function step() {
  if (!isLeader()) return
  const s = getState()
  const now = Date.now()

  const members = s.members.map((m) => {
    let next = m
    // A call that was logged ends when its time is up.
    if (m.callUntil && m.callUntil <= now) next = { ...next, callUntil: 0, task: 'typing' }
    // The demo office fakes calls so it looks alive; a real one shows a call only when one is logged.
    if (s.settings.demo && !next.callUntil && Math.random() < 0.12) {
      const callShare = m.accessory === 'headset' ? 0.7 : 0.3
      next = { ...next, task: Math.random() < callShare ? 'calling' : 'typing' }
    }
    if (!s.settings.demo && !next.callUntil && next.task === 'calling') next = { ...next, task: 'typing' }
    if (s.settings.demo && next.task === 'calling' && Math.random() < 0.3) next = { ...next, calls: next.calls + 1 }
    return next
  })
  if (members.some((m, i) => m !== s.members[i])) setState({ members })

  // Now and then someone strolls over for a coffee.
  if (!s.members.some((m) => m.coffee) && Math.random() < 0.12) {
    const idle = s.members.slice(0, FLOOR_SEATS).filter((m) => !m.working && !m.bubble && !m.visiting && !walking.has(m.id))
    const rep = idle[Math.floor(Math.random() * idle.length)]
    if (rep) {
      updateMember(rep.id, { coffee: true })
      setTimeout(() => updateMember(rep.id, { coffee: false }), 11000)
    }
  }
  // Idle agents take a break on the lounge sofa (SOFA_SEATS of them), those with nothing
  // to work on first.
  const onSofa = s.members.filter((m) => m.lounge).length
  if (onSofa < SOFA_SEATS && Math.random() < 0.2) {
    const openBy = new Set(s.deals.filter((d) => OPEN_STAGES.includes(d.stage)).map((d) => d.ownerId))
    const idle = s.members.slice(0, FLOOR_SEATS).filter((m) => !m.working && !m.bubble && !m.visiting && !m.coffee && !m.lounge && !m.filing && !walking.has(m.id) && m.active !== false)
    const bored = idle.filter((m) => !openBy.has(m.id))
    const pool = bored.length ? bored : idle
    const rep = pool[Math.floor(Math.random() * pool.length)]
    if (rep) {
      updateMember(rep.id, { lounge: true })
      setTimeout(() => updateMember(rep.id, { lounge: false }), 22000 + Math.random() * 20000)
    }
  }
  if (!s.settings.demo) return

  if (s.settings.agentMode === 'off' && Math.random() < 0.55) {
    const open = s.deals.filter((d) => OPEN_STAGES.includes(d.stage))
    const weights = open.map((d) => {
      const owner = members.find((m) => m.id === d.ownerId)
      const boost = owner && now < owner.guidedUntil ? 2.4 : 1
      return (OPEN_STAGES.indexOf(d.stage) + 1) * (owner?.skill ?? 1) * boost
    })
    let x = Math.random() * weights.reduce((a, b) => a + b, 0)
    const deal = open.find((_, i) => (x -= weights[i]) < 0)
    if (deal) {
      const owner = members.find((m) => m.id === deal.ownerId)
      if (deal.stage === OPEN_STAGES[OPEN_STAGES.length - 1]) moveDeal(deal.id, Math.random() < 0.55 + (owner?.skill ?? 1) * 0.15 ? WON : LOST, 'rep')
      else moveDeal(deal.id, OPEN_STAGES[OPEN_STAGES.indexOf(deal.stage) + 1], 'rep')
    }
  }

  const openCount = getState().deals.filter((d) => OPEN_STAGES.includes(d.stage)).length
  if (openCount < 24 && Math.random() < 0.1) {
    const owner = members[Math.floor(Math.random() * members.length)]
    addDeal(
      {
        title: DEAL_TITLES[Math.floor(Math.random() * DEAL_TITLES.length)],
        company: COMPANIES[Math.floor(Math.random() * COMPANIES.length)].name,
        value: randomValue(),
        ownerId: owner.id,
      },
      'rep',
    )
  }
}

export function useSimulation() {
  useEffect(() => {
    const id = setInterval(step, TICK_MS)
    return () => clearInterval(id)
  }, [])
}
