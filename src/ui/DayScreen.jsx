import { useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { pipelineOfStage, termsOf } from '../data/crm'
import { collectEvents, parseDate, weeksFrom } from '../lib/calendarEvents'
import { openDeal, setState, useStore } from '../store'
import { Avatar, StagePill } from './bits'
import { Contributors, Relations } from './JobTeam'

const KIND = { event: 'Training or event date', close: 'Expected close', milestone: 'Milestone', post: 'Social post' }
const ORDER = ['event', 'milestone', 'close', 'post']

// Opened by a click on a day of the wall calendar: every job with something on that day.
export default function DayScreen() {
  const day = useStore((s) => s.calendarDay)
  const deals = useStore((s) => s.deals)
  const members = useStore((s) => s.members)
  const close = () => setState({ calendarDay: null })

  useEffect(() => {
    if (!day) return
    const onKey = (e) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [day])

  const date = useMemo(() => (day ? parseDate(day) : null), [day])
  const rows = useMemo(() => {
    if (!date) return []
    return collectEvents(deals, weeksFrom(date))
      .filter((e) => e.key === day)
      .map((e) => ({ ...e, deal: deals.find((d) => d.id === e.dealId) }))
      .filter((e) => e.deal)
      .sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind))
  }, [deals, date, day])

  if (!day || !date) return null
  const title = date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  return createPortal(
    <div className="modal-layer" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal tpl-modal day-modal" role="dialog" aria-modal="true" aria-label={title}>
        <header>
          <div>
            <h3>{title}</h3>
            <p>{rows.length === 0 ? 'Nothing is planned for this day.' : `${rows.length} job${rows.length === 1 ? '' : 's'} on this day. Click one to open its card.`}</p>
          </div>
          <button className="btn light" onClick={close}>
            Close
          </button>
        </header>
        {rows.length > 0 && (
          <ul className="day-list">
            {rows.map((r, i) => {
              const owner = members.find((m) => m.id === r.deal.ownerId)
              return (
                <li key={`${r.dealId}-${r.kind}-${i}`}>
                  <button type="button" onClick={() => (close(), openDeal(r.dealId))} title={`Open ${r.dealId}`}>
                    <span className={`day-kind k-${r.kind}`}>{r.kind === 'close' ? termsOf(pipelineOfStage(r.deal.stage)).closeLabel : KIND[r.kind]}</span>
                    <span className="day-main">
                      <span>
                        <b className="job-no">{r.dealId}</b> <b>{r.kind === 'post' ? r.label : r.deal.title}</b>
                      </span>
                      <small>
                        {r.deal.company} · {pipelineOfStage(r.deal.stage).name}
                        {r.kind === 'close' || r.kind === 'milestone' ? ` · ${r.label}` : ''}
                      </small>
                      <Relations deal={r.deal} />
                    </span>
                    <StagePill stage={r.deal.stage} />
                    <span className="day-people">
                      {owner && <Avatar name={owner.name} color={owner.color} size={26} />}
                      <span className="day-owner">{owner?.name}</span>
                      <Contributors deal={r.deal} max={3} />
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>,
    document.body,
  )
}
