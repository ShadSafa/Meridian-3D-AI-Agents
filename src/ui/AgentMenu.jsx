import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { runAgentTask } from '../ai/agents'
import { coach } from '../ai/nova'
import { openEmail } from '../ai/email'
import { isOpen } from '../data/crm'
import { usePortalTarget } from '../lib/usePortalTarget'
import { PACK } from '../pack'
import { closeAgentMenu, findMember, openConfig, openDeal, selectMember, setState, updateMember, useStore } from '../store'
import Icon from './Icon'

// A break asked for by hand: the rep walks to the couch, stays a minute, then goes back to the desk.
const breakTimers = new Map()
function takeBreak(id) {
  clearTimeout(breakTimers.get(id))
  updateMember(id, { lounge: true })
  breakTimers.set(id, setTimeout(() => updateMember(id, { lounge: false }), 60000))
}
function endBreak(id) {
  clearTimeout(breakTimers.get(id))
  updateMember(id, { lounge: false })
}

// The right-click menu on an agent in the 3D office.
export default function AgentMenu() {
  const menu = useStore((s) => s.ctxMenu)
  const deals = useStore((s) => s.deals)
  const portal = usePortalTarget()
  const open = Boolean(menu)

  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && closeAgentMenu()
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', closeAgentMenu)
    window.addEventListener('wheel', closeAgentMenu, { passive: true })
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', closeAgentMenu)
      window.removeEventListener('wheel', closeAgentMenu)
    }
  }, [open])

  if (!menu) return null
  const rep = menu.kind === 'member' ? findMember(menu.id) : null
  const name = menu.kind === 'member' ? rep?.name : menu.kind === 'head' ? PACK.head.name : PACK.coach.name
  if (menu.kind === 'member' && !rep) return null
  const top = rep && deals.filter((d) => d.ownerId === rep.id && isOpen(d.stage)).sort((a, b) => b.value - a.value)[0]

  const run = (fn) => () => {
    closeAgentMenu()
    fn()
  }
  const items = [
    ['settings', 'Config…', run(() => openConfig({ kind: menu.kind, id: menu.id }))],
    ...(rep
      ? [
          ['sparkle', 'Select', run(() => selectMember(rep.id))],
          ['activity', `Work next ${PACK.terms.item}`, run(() => runAgentTask(rep.id)), !top || rep.active === false || Boolean(rep.working)],
          ['mail', top ? `Write email to ${top.company}` : 'Write email', run(() => top && openEmail(top.id)), !top],
          ['kanban', top ? `Open ${top.company}` : `Open ${PACK.terms.item}`, run(() => top && openDeal(top.id)), !top],
          rep.lounge ? ['home', 'Back to the desk', run(() => endBreak(rep.id))] : ['moon', 'Take a break on the couch', run(() => takeBreak(rep.id)), Boolean(rep.working)],
          ['target', `Coach with ${PACK.coach.name}`, run(() => coach(rep.id))],
        ]
      : []),
    ...(menu.kind === 'coach' ? [['activity', 'Remarks…', run(() => setState({ coachRemarksOpen: true }))]] : []),
    ...(menu.kind === 'head' ? [['sparkle', `Ask ${PACK.head.name}`, run(() => setState({ novaOpen: true }))]] : []),
  ]

  // Keep the menu on screen.
  const x = Math.min(menu.x, window.innerWidth - 230)
  const y = Math.min(menu.y, window.innerHeight - (items.length * 40 + 70))

  return createPortal(
    <div className="ctx-layer" onPointerDown={closeAgentMenu} onContextMenu={(e) => { e.preventDefault(); closeAgentMenu() }}>
      <div className="ctx-menu" role="menu" style={{ left: x, top: Math.max(8, y) }} onPointerDown={(e) => e.stopPropagation()}>
        <div className="ctx-title">{name}</div>
        {items.map(([icon, label, onClick, disabled]) => (
          <button key={label} role="menuitem" disabled={disabled} onClick={onClick}>
            <Icon name={icon} size={15} />
            {label}
          </button>
        ))}
      </div>
    </div>,
    portal,
  )
}
