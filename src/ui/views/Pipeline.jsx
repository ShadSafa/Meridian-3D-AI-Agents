import { PACK } from '../../pack'
import { useEffect, useMemo, useState } from 'react'
import { CLOSED as DONE, OPEN_STAGES, STAGES, STAGE_TONE, WON } from '../../data/crm'
import { draftEmail } from '../../ai/email'
import { exportDealsCsv, moveDeal } from '../../crm'
import { realizedOf } from '../../lib/attendees'
import { fmtMetric, fmtMetricShort, pipelineStats, timeAgo } from '../../lib/stats'
import { useNow } from '../../lib/useNow'
import { openDeal, openModal, setState, useStore } from '../../store'
import { Avatar, CompanyLogo } from '../bits'
import Icon from '../Icon'

const CLOSED = new Set(DONE)

function DealCard({ deal, owner, now, focused, drafts }) {
  const closed = CLOSED.has(deal.stage)
  return (
    <article
      className={`deal${focused ? ' focused' : ''}${closed ? ' closed' : ''}`}
      draggable={!closed}
      tabIndex={0}
      role="button"
      aria-label={`Open ${deal.company} details`}
      onClick={(e) => !e.target.closest('button') && openDeal(deal.id)}
      onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && openDeal(deal.id)}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', deal.id)
        e.dataTransfer.effectAllowed = 'move'
      }}
    >
      <div className="deal-top">
        <CompanyLogo name={deal.company} size={30} />
        <div className="grow">
          <b>{deal.company}</b>
          <small>{deal.title}</small>
        </div>
      </div>
      {deal.note && <p className="deal-note">“{deal.note}”</p>}
      <div className="deal-bottom">
        <b>{fmtMetric(deal.value)}</b>
        <button className="mail-btn" onClick={() => draftEmail(deal.id)} title="Write email" aria-label={`Write email to ${deal.company}`}>
          <Icon name="mail" size={14} />
          {drafts > 0 && <i>{drafts}</i>}
        </button>
        {(deal.files?.length ?? 0) > 0 && (
          <span className="deal-files" title={`${deal.files.length} document${deal.files.length === 1 ? '' : 's'} in the filing cabinet`}>
            <Icon name="file" size={13} />
            {deal.files.length}
          </span>
        )}
        <span className="muted">{timeAgo(deal.updatedAt, now)}</span>
        {owner && <Avatar name={owner.name} color={owner.color} size={24} />}
      </div>
      <span className="mono id">{deal.id}</span>
    </article>
  )
}

export default function Pipeline() {
  const deals = useStore((s) => s.deals)
  const members = useStore((s) => s.members)
  const emails = useStore((s) => s.emails)
  const focusDeal = useStore((s) => s.focusDeal)
  const [over, setOver] = useState(null)
  const [owner, setOwner] = useState('all')
  const now = useNow(10000)
  const stats = pipelineStats(deals)

  useEffect(() => {
    if (!focusDeal) return
    document.getElementById(`deal-${focusDeal}`)?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' })
    const t = setTimeout(() => setState({ focusDeal: null }), 2500)
    return () => clearTimeout(t)
  }, [focusDeal])

  const columns = useMemo(() => {
    const mine = owner === 'all' ? deals : deals.filter((d) => d.ownerId === owner)
    return STAGES.map((stage) => {
      const list = mine.filter((d) => d.stage === stage).sort((a, b) => b.updatedAt - a.updatedAt)
      return { stage, list: CLOSED.has(stage) ? list.slice(0, 8) : list, count: list.length, value: list.reduce((s, d) => s + (stage === WON ? realizedOf(d, WON, Boolean(PACK.attendees)) : d.value), 0) }
    })
  }, [deals, owner])

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h1>Pipeline</h1>
          <p>
            {stats.open.count} open {PACK.terms.items} worth {fmtMetric(stats.open.value)} · drag a card to move it. Dropping on <b>{WON}</b> credits the {PACK.terms.worker} and they celebrate on the floor.
          </p>
        </div>
        <div className="hello-actions">
          <select className="select" value={owner} onChange={(e) => setOwner(e.target.value)} aria-label="Filter by owner">
            <option value="all">All {PACK.terms.workers}</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <button className="btn light" onClick={() => exportDealsCsv(deals, members)}>
            <Icon name="download" size={16} />
            Export CSV
          </button>
          <button className="btn dark" onClick={() => openModal({ stage: OPEN_STAGES[0] })}>
            <Icon name="plus" size={16} />
            New {PACK.terms.item}
          </button>
        </div>
      </div>

      <div className="board" style={{ '--cols': STAGES.length }}>
        {columns.map((col) => (
          <section
            key={col.stage}
            className={`column${over === col.stage ? ' over' : ''}`}
            onDragOver={(e) => {
              e.preventDefault()
              setOver(col.stage)
            }}
            onDragLeave={() => setOver((o) => (o === col.stage ? null : o))}
            onDrop={(e) => {
              e.preventDefault()
              moveDeal(e.dataTransfer.getData('text/plain'), col.stage)
              setOver(null)
            }}
          >
            <header>
              <span className={`stage-name tone-${STAGE_TONE[col.stage]}`}>
                <i />
                {col.stage}
              </span>
              <span className="count">{col.count}</span>
              <b>{fmtMetricShort(col.value)}</b>
            </header>
            <div className="column-body">
              {col.list.map((d) => (
                <div key={d.id} id={`deal-${d.id}`}>
                  <DealCard deal={d} owner={members.find((m) => m.id === d.ownerId)} now={now} focused={focusDeal === d.id} drafts={emails.filter((e) => e.dealId === d.id).length} />
                </div>
              ))}
              {col.list.length === 0 && <p className="drop-hint">Drop {PACK.terms.items} here</p>}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
