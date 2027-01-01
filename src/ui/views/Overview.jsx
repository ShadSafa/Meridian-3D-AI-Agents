import { PACK, cap } from '../../pack'
import { useScope } from '../../lib/useScope'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { LOST, OPEN_STAGES, SALES_PIPELINES, WON, STAGE_LABEL, isClosedStage } from '../../data/crm'
import { approve } from '../../ai/agents'
import { morningBriefing } from '../../ai/watch'
import { openEmail } from '../../ai/email'
import { advanceDeal, exportDealsCsv, moveDeal } from '../../crm'
import { requestMove } from '../../closeFlow'
import { CURRENT_MONTH, MONTHS } from '../../data/team'
import { fmtDate, fmtMetric, fmtMetricShort, fmtShort, kpiCatalog, kpiOf, monthlyCredits, pctOf, pipelineStats, rankedBy, revenueSeries, teamTotals, timeAgo } from '../../lib/stats'
import { fmtKpi } from '../../agentCfg'
import { useNow } from '../../lib/useNow'
import { barPath, niceMax } from '../../lib/chart'
import { useAnimatedNumber } from '../../lib/useAnimatedNumber'
import { useClickOutside } from '../../lib/useClickOutside'
import { getState, openDeal, openModal, selectMember, setState, setTab, updateSettings, useStore } from '../../store'
import { Avatar, Card, CompanyLogo, Delta, StagePill } from '../bits'
import { approveFile, docsAtStage } from '../../docs/documents'
import { HeldDocs } from '../DocPreview'
import Icon from '../Icon'
import OfficeCard from '../OfficeCard'
import RankBy from '../RankBy'
import { PANELS } from '../panels'
import { metric } from '../../metrics'

function RevenueCard() {
  const members = useStore((s) => s.members)
  const deals = useStore((s) => s.deals)
  const t = teamTotals(members)
  const p = pipelineStats(deals)
  const shown = useAnimatedNumber(t.sales)
  const { prev } = revenueSeries(t, useMemo(() => monthlyCredits(deals), [deals]))
  // Across every sales pipeline: the step before the last, the last step, and the finished cards.
  const sum = (ids) => ids.reduce((a, id) => ({ count: a.count + p.get(id).count, value: a.value + p.get(id).value }), { count: 0, value: 0 })
  const stages = [
    { key: 'late', name: 'Awaiting reply', note: 'Second-to-last steps', ...sum(SALES_PIPELINES.map((x) => x.open[Math.max(0, x.open.length - 2)])) },
    { key: 'last', name: 'Closing soon', note: 'Last steps', ...sum(SALES_PIPELINES.map((x) => x.open.at(-1))) },
    { key: 'done', name: 'Closed', note: 'Finished', done: true, count: p.won.count, value: p.won.value },
  ]

  return (
    <Card className="revenue-card">
      <div className="rc-top">
        <span className="label">Total {metric().lower}</span>
        <span className="chip">
          {CURRENT_MONTH}
          <Icon name="chevron" size={14} />
        </span>
      </div>
      <div className="big-number">
        {fmtMetric(shown)}
        <small>.00</small>
      </div>
      <div className="rc-delta">
        <Delta value={prev > 0 ? ((t.sales - prev) / prev) * 100 : 0} />
        <span>than last month</span>
      </div>
      <div className="rc-actions">
        <button className="btn dark grow" onClick={() => openModal({ stage: 'Qualified' })}>
          <Icon name="plus" size={16} />
          New {PACK.terms.item}
        </button>
        <button className="btn soft grow" onClick={() => openModal({ stage: OPEN_STAGES[0] })}>
          <Icon name="contacts" size={16} />
          Add {PACK.terms.item}
        </button>
      </div>
      <div className="wallets">
        <div className="wallets-head">
          <b>Pipeline</b>
          <span>Total {p.open.count} open {PACK.terms.items} across the sales pipelines</span>
        </div>
        <div className="wallet-row">
          {stages.map(({ key, name, note, done, count, value }) => (
            <button key={key} className="wallet" onClick={() => setTab('pipeline')}>
              <span className={`wallet-name tone-${done ? 'green' : 'amber'}`}>
                <i />
                {name}
              </span>
              <b>{fmtMetricShort(value)}</b>
              <small>{count} {PACK.terms.items}</small>
              <em className={done ? 'ok' : ''}>{note}</em>
            </button>
          ))}
        </div>
      </div>
    </Card>
  )
}

function KpiGrid() {
  const members = useStore((s) => s.members)
  const deals = useStore((s) => s.deals)
  const activity = useStore((s) => s.activity)
  const t = teamTotals(members)
  const p = pipelineStats(deals)
  const winsToday = activity.filter((a) => a.type === 'won').length
  const wonCount = useAnimatedNumber(t.deals)
  const items = [
    { key: 'won', label: `${cap(PACK.terms.items)} ${PACK.stages.find((x) => x.id === WON).label.toLowerCase()}`, value: Math.round(wonCount), icon: 'trophy', note: `+${winsToday} today`, featured: true },
    { key: 'pipe', label: 'Open pipeline', value: fmtMetricShort(p.open.value), icon: 'layers', note: `${p.open.count} open ${PACK.terms.items}` },
    { key: 'rate', label: metric().winRateLabel, value: `${p.winRate}%`, icon: 'target', note: `${p.won.count} ${metric().wonWord} · ${p.lost.count} ${metric().lostWord}` },
    { key: 'avg', label: metric().avg, value: fmtMetric(t.avgDeal), icon: 'dollar', note: `${t.calls.toLocaleString()} ${metric().callsLower}` },
  ]
  return (
    <div className="kpi-grid">
      {items.map((k) => (
        <Card key={k.key} className={`kpi${k.featured ? ' featured' : ''}`}>
          <div className="kpi-top">
            <span>{k.label}</span>
            <i>
              <Icon name={k.icon} size={16} />
            </i>
          </div>
          <b>{k.value}</b>
          <small>{k.note}</small>
        </Card>
      ))}
    </div>
  )
}

function RevenueChart() {
  const members = useStore((s) => s.members)
  const t = teamTotals(members)
  const [hover, setHover] = useState(null)
  const id = useId().replace(/:/g, '')
  const deals = useStore((s) => s.deals)
  const series = revenueSeries(t, useMemo(() => monthlyCredits(deals), [deals]))
  const revenue = series.revenue.slice(-8)
  const targets = series.targets.slice(-8)
  const months = MONTHS.slice(-8)
  const W = 420
  const H = 220
  const pad = { l: 34, r: 6, t: 10, b: 24 }
  const max = niceMax(Math.max(...targets, ...revenue))
  const y = (v) => pad.t + (1 - v / max) * (H - pad.t - pad.b)
  const slot = (W - pad.l - pad.r) / revenue.length
  const bw = Math.min(26, slot * 0.5)

  return (
    <Card className="chart-card">
      <div className="card-head">
        <div>
          <h3>{metric().label} overview</h3>
          <p>{metric().label} against the {metric().targetLower}</p>
        </div>
      </div>
      <div className="chart-box">
        <div className="chart-legend">
          <b>{metric().label} vs target</b>
          <span>
            <i className="lg-ink" />
            {metric().label}
          </span>
          <span>
            <i className="lg-hatch" />
            To target
          </span>
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} className="bars" onMouseLeave={() => setHover(null)}>
          <defs>
            <pattern id={`hatch-${id}`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="6" height="6" className="hatch-bg" />
              <line x1="0" y1="0" x2="0" y2="6" className="hatch-line" />
            </pattern>
          </defs>
          {[0, 0.25, 0.5, 0.75, 1].map((f) => (
            <g key={f}>
              <line x1={pad.l} x2={W - pad.r} y1={y(max * f)} y2={y(max * f)} className="grid-line" />
              <text x={pad.l - 6} y={y(max * f) + 3} className="axis" textAnchor="end">
                {f === 0 ? '0' : `${Math.round((max * f) / 1000)}k`}
              </text>
            </g>
          ))}
          {revenue.map((v, i) => {
            const x = pad.l + slot * i + (slot - bw) / 2
            const gap = Math.max(0, targets[i] - v)
            return (
              <g key={i} onMouseEnter={() => setHover(i)}>
                <rect x={pad.l + slot * i} y={pad.t} width={slot} height={H - pad.t - pad.b} fill="transparent" />
                {gap > 0 && <path d={barPath(x, y(v + gap), bw, y(v) - y(v + gap) - 2)} fill={`url(#hatch-${id})`} />}
                <path d={gap > 0 ? `M${x},${y(0)}V${y(v)}H${x + bw}V${y(0)}Z` : barPath(x, y(v), bw, y(0) - y(v))} className={i === revenue.length - 1 ? 'bar-now' : 'bar-ink'} />
                <text x={x + bw / 2} y={H - 6} className="axis" textAnchor="middle">
                  {months[i]}
                </text>
              </g>
            )
          })}
        </svg>
        {hover !== null && (
          <div className="chart-tip" style={{ left: `${((pad.l + slot * hover + slot / 2) / W) * 100}%` }}>
            <b>{months[hover]}</b>
            <span>{metric().label} {fmtMetric(revenue[hover])}</span>
            <span>Target {fmtMetric(targets[hover])}</span>
          </div>
        )}
      </div>
    </Card>
  )
}

function TopPerformers() {
  const members = useStore((s) => s.members)
  const rankBy = useStore((s) => s.rankBy)
  const kpi = rankBy === 'sales' ? null : kpiCatalog(members).find((k) => k.key === rankBy)
  const by = kpi ? rankBy : 'sales'
  const list = useMemo(() => rankedBy(members, by), [members, by])
  return (
    <Card className="performers">
      <div className="card-head">
        <div>
          <h3>Top performers</h3>
          <p>Ranked by {kpi ? kpi.label.toLowerCase() : `${metric().lower} this month`}</p>
        </div>
        <RankBy />
        <button className="link" onClick={() => setTab('team')}>
          View all
        </button>
      </div>
      <ol>
        {list.map((m, i) => {
          const k = kpi ? kpiOf(m, by) : null
          const pct = kpi ? (k?.target ? pctOf(k.value, k.target) : 0) : pctOf(m.sales, m.target)
          return (
            <li key={m.id}>
              <button onClick={() => selectMember(m.id)}>
                <span className={`rank${i < 3 ? ' top' : ''}`}>{i + 1}</span>
                <Avatar name={m.name} color={m.color} size={34} />
                <span className="grow">
                  <b>{m.name}</b>
                  <span className="meter">
                    <i style={{ width: `${Math.min(100, pct)}%` }} />
                  </span>
                </span>
                <span className="amt">
                  <b>{kpi ? (k ? fmtKpi(k, fmtShort) : '–') : fmtMetricShort(m.sales)}</b>
                  <small>{kpi && !k?.target ? '' : `${pct}%`}</small>
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </Card>
  )
}

function TargetCard() {
  const members = useStore((s) => s.members)
  const t = teamTotals(members)
  return (
    <Card className="target-card">
      <h3>{metric().targetLabel}</h3>
      <div className="target-bar">
        <i style={{ width: `${Math.min(100, t.progress)}%` }} />
      </div>
      <div className="target-meta">
        <span>
          <b>{fmtMetric(t.sales)}</b> achieved of
        </span>
        <b>{fmtMetric(t.target)}</b>
      </div>
    </Card>
  )
}

const MODES = [
  ['auto', 'Auto'],
  ['approve', 'Approve'],
  ['off', 'Off'],
]

function WorkforceCard() {
  const ai = useStore((s) => s.ai)
  const mode = useStore((s) => s.settings.agentMode)
  const scope = useScope()
  const allLog = useStore((s) => s.agentLog)
  const allApprovals = useStore((s) => s.approvals)
  const members = useStore((s) => s.members)
  const allDeals = useStore((s) => s.deals)
  // A manager sees the work of their own rep and the reps that report to them.
  const log = useMemo(() => allLog.filter((e) => scope.has(e.repId)), [allLog, scope])
  const approvals = useMemo(() => allApprovals.filter((a) => scope.has(a.repId)), [allApprovals, scope])
  const deals = useMemo(() => (scope.ids ? allDeals.filter((d) => scope.has(d.ownerId)) : allDeals), [allDeals, scope])
  const now = useNow(10000)
  const rep = (id) => members.find((m) => m.id === id)
  const [reading, setReading] = useState(null)
  // Documents made or revised and waiting for your look (not already shown as an approval above).
  const reviews = useMemo(
    () => deals.flatMap((d) => (d.files ?? []).filter((f) => f.status === 'ready' && !approvals.some((a) => a.fileId === f.id)).map((f) => ({ deal: d, file: f }))).sort((a, b) => b.file.updatedAt - a.file.updatedAt),
    [deals, approvals],
  )

  return (
    <Card className="nova-card">
      <div className="card-head">
        <div className="nc-title">
          <span className="nc-icon">
            <Icon name="sparkle" size={16} />
          </span>
          <div>
            <h3>AI workforce</h3>
            <p>
              <span className={`pulse ${ai.status}`} />
              {ai.model ? `${ai.provider ?? "AI"} · ${ai.model}` : 'Built-in agents'}
            </p>
          </div>
        </div>
        <div className="segmented small">
          {MODES.map(([key, label]) => (
            <button key={key} className={mode === key ? 'active' : ''} onClick={() => updateSettings({ agentMode: key })} title={`Agents: ${label}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {approvals.length > 0 && (
        <div className="approvals">
          <div className="approvals-head">
            <b>{approvals.length} waiting for your approval</b>
            {approvals.length > 1 && (
              <div>
                <button className="btn light sm" onClick={() => approvals.forEach((a) => approve(a.id, true))}>
                  Approve all
                </button>
                <button className="btn light sm" onClick={() => approvals.forEach((a) => approve(a.id, false))}>
                  Reject all
                </button>
              </div>
            )}
          </div>
          <div className="scroll-list">
          {approvals.map((a) => (
            <div key={a.id} className="approval-wrap">
            <div className="approval">
              <Avatar name={rep(a.repId)?.name ?? '?'} color={rep(a.repId)?.color} size={26} />
              <span className="grow open-card" role="button" tabIndex={0} title="Open this card" onClick={() => openDeal(a.dealId)} onKeyDown={(e) => e.key === 'Enter' && openDeal(a.dealId)}>
                <b>
                  <span className="job-no">{a.dealId}</span> {a.company}: {a.to ? `${a.from} → ${a.to}` : a.title}
                </b>
                <small>“{a.text}”</small>
                {a.headAdvice?.summary && (
                  <small className={`head-view ${a.headAdvice.verdict}`} title={a.headAdvice.next?.join(' · ')}>
                    <b>{PACK.head.name}: {a.headAdvice.verdict === 'approve' ? 'Approve' : a.headAdvice.verdict === 'hold' ? 'Hold' : 'Note'}.</b> {a.headAdvice.summary}
                  </small>
                )}
              </span>
              {(a.fileId || docsAtStage(deals.find((d) => d.id === a.dealId), a.from).length > 0) && (
                <button className="btn light sm" aria-expanded={reading === a.id} onClick={() => setReading(reading === a.id ? null : a.id)}>
                  {reading === a.id ? 'Hide' : 'Read'}
                </button>
              )}
              <button className="icon-btn sm" onClick={() => approve(a.id, true)} aria-label="Approve">
                <Icon name="check" size={14} />
              </button>
              <button className="icon-btn sm" onClick={() => approve(a.id, false)} aria-label="Reject">
                <Icon name="x" size={14} />
              </button>
            </div>
            {reading === a.id && (
              <div className="approval-doc">
                <HeldDocs dealId={a.dealId} from={a.from} />
                <button className="btn light sm" onClick={() => setState({ libraryOpen: true, libraryFolder: a.dealId })}>
                  Open in the cabinet to add remarks
                </button>
              </div>
            )}
            </div>
          ))}
          </div>
        </div>
      )}

      {reviews.length > 0 && (
        <div className="approvals reviews">
          <div className="approvals-head">
            <b>{reviews.length} document{reviews.length === 1 ? '' : 's'} ready for your review</b>
          </div>
          <div className="scroll-list">
          {reviews.map(({ deal, file }) => (
            <div key={file.id} className="approval-wrap">
              <div className="approval">
                <Avatar name={rep(file.byId)?.name ?? '?'} color={rep(file.byId)?.color} size={26} />
                <span className="grow open-card" role="button" tabIndex={0} title="Open the filing cabinet" onClick={() => setState({ libraryOpen: true, libraryFolder: deal.id })} onKeyDown={(e) => e.key === 'Enter' && setState({ libraryOpen: true, libraryFolder: deal.id })}>
                  <b>
                    <span className="job-no">{deal.id}</span> {file.title}
                  </b>
                  <small>
                    {deal.company} · {rep(file.byId)?.name ?? 'Rep'} · v{file.version}
                  </small>
                </span>
                <button className="btn light sm" onClick={() => setState({ libraryOpen: true, libraryFolder: deal.id })}>
                  Review
                </button>
                <button className="icon-btn sm" onClick={() => approveFile(deal.id, file.id)} aria-label="Approve" title="Approve this document">
                  <Icon name="check" size={14} />
                </button>
              </div>
            </div>
          ))}
          </div>
        </div>
      )}

      <ul className="agent-log">
        {log.length === 0 && <li className="muted-row">{cap(PACK.terms.workers)} will start working their {PACK.terms.items} in a few seconds…</li>}
        {log.map((e) => (
          <li key={e.id} onClick={() => (setTab('pipeline'), setState({ focusDeal: e.dealId }), openDeal(e.dealId))} title="Open this card">
            <Avatar name={rep(e.repId)?.name ?? '?'} color={rep(e.repId)?.color} size={28} />
            <span className="grow">
              <b>
                <span>
                  {rep(e.repId)?.name} · <span className="job-no">{e.dealId}</span> {e.title}
                </span>
                <em>{timeAgo(e.at, now)}</em>
              </b>
              <small>
                {e.company}
                {e.to ? ` · ${e.from} → ${e.to}` : ''}
              </small>
              <q>{e.text}</q>
            </span>
            <button type="button" className="icon-btn sm log-x" aria-label="Remove from this list" title="Remove from this list" onClick={(ev) => (ev.stopPropagation(), setState((st) => ({ agentLog: st.agentLog.filter((x) => x.id !== e.id) })))}>
              <Icon name="x" size={12} />
            </button>
          </li>
        ))}
      </ul>
      {log.length > 0 && (
        <p className="log-clear">
          <button type="button" className="link-btn" onClick={() => setState({ agentLog: [] })}>
            Clear list
          </button>
        </p>
      )}
      <div className="row-actions">
        <button className="btn light grow" onClick={() => setState({ novaOpen: true })}>
          <Icon name="sparkle" size={16} />
          Command {PACK.head.name}
        </button>
      </div>
    </Card>
  )
}

const FILTERS = [
  ['all', `All ${PACK.terms.items}`],
  ['open', 'Open'],
  [WON, WON],
  [LOST, LOST],
]

function RowMenu({ deal, onClose }) {
  const ref = useRef()
  useClickOutside(ref, onClose)
  const open = !isClosedStage(deal.stage)
  const act = (fn) => () => {
    fn()
    onClose()
  }
  return (
    <div className="menu" ref={ref}>
      {open && <button onClick={act(() => advanceDeal(deal.id))}>Move to next stage</button>}
      {open && <button onClick={act(() => moveDeal(deal.id, WON))}>Mark as {PACK.stages.find((x) => x.id === WON).label.toLowerCase()}</button>}
      {open && <button onClick={act(() => requestMove(deal.id, LOST))}>Mark as {PACK.stages.find((x) => x.id === LOST).label.toLowerCase()}</button>}
      <button onClick={act(() => openEmail(deal.id))}>Open or write email</button>
      <button onClick={act(() => selectMember(deal.ownerId))}>Show rep on floor</button>
    </div>
  )
}

function DealsTable() {
  const scope = useScope()
  const allDeals = useStore((s) => s.deals)
  const deals = useMemo(() => (scope.ids ? allDeals.filter((d) => scope.has(d.ownerId)) : allDeals), [allDeals, scope])
  const members = useStore((s) => s.members)
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('all')
  const [filterOpen, setFilterOpen] = useState(false)
  const [menu, setMenu] = useState(null)
  const [checked, setChecked] = useState(() => new Set())
  const filterRef = useRef()
  const closeFilter = useCallback(() => setFilterOpen(false), [])
  useClickOutside(filterRef, closeFilter, filterOpen)
  const ownerOf = (id) => members.find((m) => m.id === id)

  // Press a column name to sort by it; press it again to turn the order round. Newest first until then.
  const [sort, setSort] = useState({ key: 'date', dir: -1 })
  const pick = (key) => setSort((s0) => (s0.key === key ? { key, dir: -s0.dir } : { key, dir: key === 'owner' || key === 'status' ? 1 : -1 }))
  const rows = useMemo(() => {
    const query = q.trim().toLowerCase()
    const label = (d) => STAGE_LABEL[d.stage] ?? d.stage
    const by = {
      id: (a, b) => (Number(String(a.id).replace(/\D/g, '')) || 0) - (Number(String(b.id).replace(/\D/g, '')) || 0),
      fee: (a, b) => (a.value ?? 0) - (b.value ?? 0),
      status: (a, b) => label(a).localeCompare(label(b)),
      owner: (a, b) => (members.find((m) => m.id === a.ownerId)?.name ?? '').localeCompare(members.find((m) => m.id === b.ownerId)?.name ?? ''),
      date: (a, b) => (a.updatedAt ?? 0) - (b.updatedAt ?? 0),
    }
    return [...deals]
      .filter((d) => (filter === 'all' ? true : filter === 'open' ? !isClosedStage(d.stage) : d.stage === filter))
      .filter((d) => !query || [d.id, d.title, d.company, members.find((m) => m.id === d.ownerId)?.name ?? ''].some((v) => v.toLowerCase().includes(query)))
      .sort((a, b) => sort.dir * by[sort.key](a, b) || b.updatedAt - a.updatedAt)
  }, [deals, members, q, filter, sort])
  const visible = rows

  const toggle = (id) =>
    setChecked((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const bulk = (fn) => {
    checked.forEach((id) => fn(id))
    setChecked(new Set())
  }

  return (
    <Card className="deals-card">
      <div className="card-head">
        <div>
          <h3>Recent activities</h3>
          <p>Latest {PACK.terms.item} updates across the team</p>
        </div>
        <div className="head-actions">
          <label className="search-field sm">
            <Icon name="search" size={16} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" />
          </label>
          <button className="icon-btn" onClick={() => exportDealsCsv(deals, members)} aria-label="Export CSV" title="Export CSV">
            <Icon name="download" size={16} />
          </button>
          <div className="filter-wrap" ref={filterRef}>
            <button className={`btn light${filter !== 'all' ? ' on' : ''}`} onClick={() => setFilterOpen((o) => !o)}>
              {filter === 'all' ? 'Filter' : FILTERS.find((f) => f[0] === filter)[1]}
              <Icon name="filter" size={16} />
            </button>
            {filterOpen && (
              <div className="menu right">
                {FILTERS.map(([key, label]) => (
                  <button
                    key={key}
                    className={filter === key ? 'active' : ''}
                    onClick={() => {
                      setFilter(key)
                      setFilterOpen(false)
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {checked.size > 0 && (
        <div className="bulk-bar">
          <b>{checked.size} selected</b>
          <button onClick={() => bulk((id) => advanceDeal(id))}>Advance stage</button>
          <button onClick={() => bulk((id) => moveDeal(id, WON))}>Mark {PACK.stages.find((x) => x.id === WON).label.toLowerCase()}</button>
          <button onClick={() => setChecked(new Set())}>Clear</button>
        </div>
      )}

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th className="cb">
                <input
                  type="checkbox"
                  aria-label="Select all"
                  checked={visible.length > 0 && visible.every((d) => checked.has(d.id))}
                  onChange={(e) => setChecked(e.target.checked ? new Set(visible.map((d) => d.id)) : new Set())}
                />
              </th>
              <th aria-sort={sort.key === 'id' ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}>
                <button type="button" className="th-sort" onClick={() => pick('id')}>
                  {cap(PACK.terms.item)} ID
                  <span className="th-arrow">{sort.key === 'id' ? (sort.dir > 0 ? '▲' : '▼') : '↕'}</span>
                </button>
              </th>
              <th>Activity</th>
              <th aria-sort={sort.key === 'fee' ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}>
                <button type="button" className="th-sort" onClick={() => pick('fee')}>
                  {metric().valueLabel}
                  <span className="th-arrow">{sort.key === 'fee' ? (sort.dir > 0 ? '▲' : '▼') : '↕'}</span>
                </button>
              </th>
              <th aria-sort={sort.key === 'status' ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}>
                <button type="button" className="th-sort" onClick={() => pick('status')}>
                  Status
                  <span className="th-arrow">{sort.key === 'status' ? (sort.dir > 0 ? '▲' : '▼') : '↕'}</span>
                </button>
              </th>
              <th aria-sort={sort.key === 'owner' ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}>
                <button type="button" className="th-sort" onClick={() => pick('owner')}>
                  Owner
                  <span className="th-arrow">{sort.key === 'owner' ? (sort.dir > 0 ? '▲' : '▼') : '↕'}</span>
                </button>
              </th>
              <th aria-sort={sort.key === 'date' ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}>
                <button type="button" className="th-sort" onClick={() => pick('date')}>
                  Date
                  <span className="th-arrow">{sort.key === 'date' ? (sort.dir > 0 ? '▲' : '▼') : '↕'}</span>
                </button>
              </th>
              <th />
            </tr>
          </thead>
          <tbody>
            {visible.map((d) => {
              const owner = ownerOf(d.ownerId)
              return (
                <tr key={d.id} className={checked.has(d.id) ? 'selected' : ''}>
                  <td className="cb">
                    <input type="checkbox" aria-label={`Select ${d.id}`} checked={checked.has(d.id)} onChange={() => toggle(d.id)} />
                  </td>
                  <td className="mono">{d.id}</td>
                  <td className="open-card" role="button" tabIndex={0} title="Open this card" onClick={() => (setTab('pipeline'), setState({ focusDeal: d.id }), openDeal(d.id))} onKeyDown={(e) => e.key === 'Enter' && (setTab('pipeline'), setState({ focusDeal: d.id }), openDeal(d.id))}>
                    <span className="deal-cell">
                      <CompanyLogo name={d.company} size={28} />
                      <span>
                        <b>{d.title}</b>
                        <small>{d.company}</small>
                      </span>
                    </span>
                  </td>
                  <td className="num">{fmtMetric(d.value)}</td>
                  <td>
                    <StagePill stage={d.stage} />
                  </td>
                  <td>
                    {owner && (
                      <span className="owner-cell">
                        <Avatar name={owner.name} color={owner.color} size={24} />
                        {owner.name}
                      </span>
                    )}
                  </td>
                  <td className="muted">{fmtDate(d.updatedAt)}</td>
                  <td className="menu-cell">
                    <button className="icon-btn ghost" onClick={() => setMenu(menu === d.id ? null : d.id)} aria-label="Row actions">
                      <Icon name="dots" size={18} stroke={3} />
                    </button>
                    {menu === d.id && <RowMenu deal={d} onClose={() => setMenu(null)} />}
                  </td>
                </tr>
              )
            })}
            {visible.length === 0 && (
              <tr>
                <td colSpan={8} className="empty-row">
                  No {PACK.terms.items} match your search.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="table-foot">
        <span>
          Showing {visible.length} of {rows.length} {PACK.terms.items}
        </span>
        <button className="link" onClick={() => setTab('pipeline')}>
          Open pipeline <Icon name="arrow" size={14} />
        </button>
      </div>
    </Card>
  )
}

function EmailsPanel() {
  const emails = useStore((s) => s.emails)
  const members = useStore((s) => s.members)
  const now = useNow(10000)
  const rep = (id) => members.find((m) => m.id === id)
  return (
    <Card className="emails-card">
      <div className="card-head">
        <div>
          <h3>Email drafts</h3>
          <p>Written by your reps with the local AI. Open one to edit and send.</p>
        </div>
      </div>
      {emails.length === 0 ? (
        <p className="empty-note">
          No emails yet. Use <b>Write email</b> on any {PACK.terms.item} (Pipeline, Recent activities, or a {PACK.terms.worker} in the office), or tell {PACK.head.name} “{PACK.roster[4].name}, email {PACK.companies[5].name}”.
        </p>
      ) : (
        <ul className="email-list">
          {emails.map((e) => (
            <li key={e.id}>
              <button onClick={() => setState({ emailOpen: e.id })}>
                <Avatar name={rep(e.repId)?.name ?? '?'} color={rep(e.repId)?.color} size={32} />
                <span className="grow">
                  <b>{e.status === 'writing' ? 'Writing…' : e.subject}</b>
                  <small>
                    {rep(e.repId)?.name} → {e.contact || e.company} · {e.company}
                  </small>
                </span>
                <span className={`pill ${e.status === 'sent' ? 'tone-green' : e.status === 'writing' ? 'tone-amber' : 'tone-gray'}`}>{e.status === 'sent' ? 'Sent' : e.status === 'writing' ? 'Writing' : 'Draft'}</span>
                <em>{timeAgo(e.at, now)}</em>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

// The head agent's morning briefing: what needs the boss today. Items open the card they talk about.
function BriefingCard() {
  const deals = useStore((s) => s.deals)
  const approvals = useStore((s) => s.approvals)
  const settings = useStore((s) => s.settings)
  const members = useStore((s) => s.members)
  const now = useNow(60000)
  const b = useMemo(() => morningBriefing({ deals, approvals, settings, members }, now), [deals, approvals, settings, members, now])
  return (
    <Card className="nova-card">
      <div className="card-head">
        <div className="nc-title">
          <span className="nc-icon">
            <Icon name="bell" size={16} />
          </span>
          <div>
            <h3>Morning briefing</h3>
            <p>From {PACK.head.name}</p>
          </div>
        </div>
      </div>
      <p className="brief-head">{b.headline}</p>
      {b.items.length > 0 && (
        <ul className="brief-list">
          {b.items.map((i, n) => (
            <li key={n} className={`tone-${i.tone}`}>
              <button disabled={!i.dealId && !i.panel} onClick={() => (i.dealId ? (setTab('pipeline'), setState({ focusDeal: i.dealId }), openDeal(i.dealId)) : setState({ panel: i.panel }))}>
                <i />
                <span>{i.text}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

const WIDGETS = { briefing: BriefingCard, revenue: RevenueCard, kpis: KpiGrid, chart: RevenueChart, performers: TopPerformers, target: TargetCard, deals: DealsTable, emails: EmailsPanel, workforce: WorkforceCard }

function WidgetPanel() {
  const open = useStore((s) => s.panel)
  // Expand shows the same panel in a wide window over the office, so long lists and tables fit.
  const [expandedFor, setExpandedFor] = useState(null)
  const expanded = Boolean(open) && expandedFor === open
  const setExpanded = (v) => setExpandedFor(v ? open : null)
  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      if (expanded) setExpandedFor(null)
      else setState({ panel: null })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, expanded])
  const meta = PANELS.find((p) => p.id === open)
  const Widget = WIDGETS[open]
  if (!Widget) return null
  const panel = (
    <div key={open} className={`floating-panel${meta.wide ? ' wide' : ''}${expanded ? ' expanded' : ''}`}>
      <div className="panel-bar">
        <button className="icon-btn sm expand-arrow" onClick={() => setExpanded(!expanded)} aria-expanded={expanded} aria-label={expanded ? 'Collapse' : 'Expand'} title={expanded ? 'Collapse' : 'Expand'}>
          <Icon name={expanded ? 'arrow' : 'arrowLeft'} size={14} stroke={2.6} />
        </button>
        <button className="icon-btn sm" onClick={() => setState({ panel: null })} aria-label="Close panel">
          <Icon name="x" size={14} />
        </button>
      </div>
      <Widget />
    </div>
  )
  return expanded
    ? createPortal(
        <div className="modal-layer expanded-layer" onMouseDown={(e) => e.target === e.currentTarget && setExpanded(false)}>
          {panel}
        </div>,
        document.body,
      )
    : panel
}

const today = () => new Date().toISOString().slice(0, 10)

export default function Overview() {
  // The briefing opens by itself the first time you come in each day.
  useEffect(() => {
    try {
      if (localStorage.getItem('briefing-day') === today() || getState().panel) return
      localStorage.setItem('briefing-day', today())
      setState({ panel: 'briefing' })
    } catch {
      /* no storage: the panel is still in the dock */
    }
  }, [])
  return (
    <div className="floor-view">
      <OfficeCard panel={<WidgetPanel />} />
    </div>
  )
}
