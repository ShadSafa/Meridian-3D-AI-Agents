import { PACK } from '../../pack'
import { useScope } from '../../lib/useScope'
import { useEffect, useMemo, useState } from 'react'
import { PIPELINES, STAGE_LABEL, STAGE_TONE, WON, isClosedStage, isOpen, pipelineOfStage, termsOf, termsOfStage } from '../../data/crm'
import { openEmail } from '../../ai/email'
import { exportDealsCsv } from '../../crm'
import { requestMove } from '../../closeFlow'
import { realizedOf } from '../../lib/attendees'
import { fmtMetric, fmtMetricShort, holdersOf, pipelineStats, timeAgo } from '../../lib/stats'
import { useNow } from '../../lib/useNow'
import { openDeal, openModal, setState, useStore } from '../../store'
import { CompanyLogo } from '../bits'
import Icon from '../Icon'
import { Contributors, Relations } from '../JobTeam'
import PipelineEditor from '../PipelineEditor'
import { canEditPipelines } from '../../pipelineAccess'
import NewPipeline from '../NewPipeline'
import ProcessMap from '../ProcessMap'

function DealCard({ deal, owner, now, focused, drafts }) {
  const closed = isClosedStage(deal.stage)
  const terms = termsOfStage(deal.stage)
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
      <Relations deal={deal} />
      {deal.note && <p className="deal-note">“{deal.note}”</p>}
      <div className="deal-bottom">
        {terms.valueLabel ? <b>{fmtMetric(deal.value)}</b> : <span className="grow" />}
        {terms.email && <button className="mail-btn" onClick={() => openEmail(deal.id)} title={drafts ? 'Open the email' : 'Write email'} aria-label={`Write email to ${deal.company}`}>
          <Icon name="mail" size={14} />
          {drafts > 0 && <i>{drafts}</i>}
        </button>}
        {(deal.files?.length ?? 0) > 0 && (
          <span className="deal-files" title={`${deal.files.length} document${deal.files.length === 1 ? '' : 's'} in the filing cabinet`}>
            <Icon name="file" size={13} />
            {deal.files.length}
          </span>
        )}
        <span className="muted">{timeAgo(deal.updatedAt, now)}</span>
        {owner ? <Contributors deal={deal} /> : null}
      </div>
      <span className="mono id">{deal.id}</span>
    </article>
  )
}

export default function Pipeline() {
  const allDeals = useStore((s) => s.deals)
  const scope = useScope()
  const deals = useMemo(() => (scope.ids ? allDeals.filter((d) => scope.has(d.ownerId)) : allDeals), [allDeals, scope])
  const members = useStore((s) => s.members)
  const emails = useStore((s) => s.emails)
  const focusDeal = useStore((s) => s.focusDeal)
  const [over, setOver] = useState(null)
  const [owner, setOwner] = useState('all')
  const wanted = sessionStorage.getItem('mhq.openPipeline')
  // Opening a card from elsewhere (an agent note, search) shows the pipeline the card is in.
  const focusedPid = deals.find((d) => d.id === focusDeal) ? pipelineOfStage(deals.find((d) => d.id === focusDeal).stage).id : null
  const [pid, setPid] = useState(PIPELINES.some((p) => p.id === wanted) ? wanted : (focusedPid ?? PIPELINES[0].id))
  const [mode, setMode] = useState(PIPELINES.some((p) => p.id === wanted) ? 'edit' : 'board')
  useEffect(() => sessionStorage.removeItem('mhq.openPipeline'), [])
  // When a card is opened from elsewhere, switch to its pipeline's board (adjusted while rendering, not in an effect).
  const [seenFocus, setSeenFocus] = useState(null)
  if (focusDeal && focusDeal !== seenFocus) {
    setSeenFocus(focusDeal)
    if (focusedPid) setPid(focusedPid)
    setMode('board')
  } else if (!focusDeal && seenFocus) setSeenFocus(null)
  const line = PIPELINES.find((p) => p.id === pid) ?? PIPELINES[0]
  const lineDeals = useMemo(() => deals.filter((d) => line.ids.includes(d.stage)), [deals, line])
  const isMain = line.id === PIPELINES[0].id
  const terms = termsOf(line)
  const now = useNow(10000)
  const stats = pipelineStats(deals)
  const lineOpen = line.open.reduce((a, st) => ({ count: a.count + stats.get(st).count, value: a.value + stats.get(st).value }), { count: 0, value: 0 })

  useEffect(() => {
    if (!focusDeal) return
    const look = setTimeout(() => document.getElementById(`deal-${focusDeal}`)?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' }), 80)
    const t = setTimeout(() => setState({ focusDeal: null }), 2500)
    return () => {
      clearTimeout(look)
      clearTimeout(t)
    }
  }, [focusDeal, pid, mode])

  // Cards another sales card opened show their amount but are not added to the column totals.
  const { parents } = useMemo(() => holdersOf(deals), [deals])
  const columns = useMemo(() => {
    const mine = owner === 'all' ? lineDeals : lineDeals.filter((d) => d.ownerId === owner)
    return line.ids.map((stage) => {
      const list = mine.filter((d) => d.stage === stage).sort((a, b) => b.updatedAt - a.updatedAt)
      return { stage, list: isClosedStage(stage) ? list.slice(0, 8) : list, count: list.length, value: list.filter((d) => !parents.has(d.id)).reduce((s, d) => s + (stage === WON ? realizedOf(d, WON, Boolean(PACK.attendees)) : d.value), 0) }
    })
  }, [lineDeals, owner, line, parents])

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h1>{PIPELINES.length > 1 ? line.name : 'Pipeline'}</h1>
          <p>
            {isMain ? (
              <>
                {lineOpen.count} open {terms.items} worth {fmtMetric(lineOpen.value)} · drag a card to move it. Dropping on <b>{STAGE_LABEL[WON] ?? WON}</b> credits the {PACK.terms.worker} and they celebrate on the floor. {line.about}
              </>
            ) : (
              <>
                {lineDeals.filter((d) => isOpen(d.stage)).length} open {terms.items} · drag a card to move it. {line.about}
              </>
            )}
            {line.lead && PIPELINES.length > 1 && (
              <>
                {' '}
                Led by <b>{line.lead}</b>
                {line.team?.length ? ` · ${line.team.join(', ')}` : ''}.
              </>
            )}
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
          <button className="btn dark" onClick={() => openModal({ stage: line.open[0] })}>
            <Icon name="plus" size={16} />
            New {terms.item}
          </button>
        </div>
      </div>

      <div className="pipe-row">
      {PIPELINES.length > 1 && (
        <div className="pipe-tabs" role="tablist" aria-label="Pipelines">
          {PIPELINES.map((p) => {
            const open = deals.filter((d) => p.open.includes(d.stage)).length
            return (
              <button key={p.id} role="tab" aria-selected={p.id === line.id} className={`pipe-tab${p.id === line.id ? ' on' : ''}`} onClick={() => setPid(p.id)}>
                {p.name}
                <span>{open}</span>
              </button>
            )
          })}
          {canEditPipelines() && <NewPipeline />}
        </div>
      )}
      <div className="pipe-mode" role="tablist" aria-label="View">
        <button role="tab" aria-selected={mode === 'board'} className={mode === 'board' ? 'on' : ''} onClick={() => setMode('board')}>
          Board
        </button>
        <button role="tab" aria-selected={mode === 'map'} className={mode === 'map' ? 'on' : ''} onClick={() => setMode('map')}>
          Process map
        </button>
        {canEditPipelines() && (
          <button role="tab" aria-selected={mode === 'edit'} className={mode === 'edit' ? 'on' : ''} onClick={() => setMode('edit')}>
            Edit
          </button>
        )}
      </div>
      </div>

      {mode === 'edit' ? (
        <PipelineEditor key={line.id} pipeline={line} />
      ) : mode === 'map' ? (
        <ProcessMap pipeline={line} />
      ) : (
      <div className="board" style={{ '--cols': line.ids.length }}>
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
              requestMove(e.dataTransfer.getData('text/plain'), col.stage)
              setOver(null)
            }}
          >
            <header>
              <span className={`stage-name tone-${STAGE_TONE[col.stage]}`}>
                <i />
                {STAGE_LABEL[col.stage] ?? col.stage}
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
              {col.list.length === 0 && <p className="drop-hint">Drop {terms.items} here</p>}
            </div>
          </section>
        ))}
      </div>
      )}
    </div>
  )
}
