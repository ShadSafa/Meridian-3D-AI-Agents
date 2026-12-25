import { useId, useMemo, useState } from 'react'
import { exportDealsCsv } from '../../crm'
import { LOSTS, OPEN_STAGES, PIPELINES, STAGES, WON, isLostStage } from '../../data/crm'
import { PACK } from '../../pack'
import { MONTHS } from '../../data/team'
import { barPath, hbarPath, niceMax } from '../../lib/chart'
import { fmtKpi } from '../../agentCfg'
import { fmtMetric, fmtMetricShort, fmtMoney, kpiCatalog, kpiOf, monthlyCredits, pctOf, pipelineStats, ranked, revenueSeries, teamTotals } from '../../lib/stats'
import { getState, useStore } from '../../store'
import { liveCommissionRows } from '../../commissionsLive'
import { partnerTotals } from '../../commissions'
import { callStats } from '../../calls'
import { Card } from '../bits'
import Icon from '../Icon'
import { metric } from '../../metrics'

function TrendChart({ revenue, targets }) {
  const [hover, setHover] = useState(null)
  const W = 1240
  const H = 300
  const pad = { l: 56, r: 12, t: 12, b: 28 }
  const max = niceMax(Math.max(...revenue, ...targets))
  const x = (i) => pad.l + (i / (revenue.length - 1)) * (W - pad.l - pad.r)
  const y = (v) => pad.t + (1 - v / max) * (H - pad.t - pad.b)
  const line = (vals) => vals.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join('')
  const area = `${line(revenue)}L${x(revenue.length - 1)},${y(0)}L${x(0)},${y(0)}Z`
  const gid = useId().replace(/:/g, '')

  return (
    <div className="chart-box">
      <svg viewBox={`0 0 ${W} ${H}`} className="bars" onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id={`fade-${gid}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" className="area-top" />
            <stop offset="1" className="area-bottom" />
          </linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <g key={f}>
            <line x1={pad.l} x2={W - pad.r} y1={y(max * f)} y2={y(max * f)} className="grid-line" />
            <text x={pad.l - 8} y={y(max * f) + 3} className="axis" textAnchor="end">
              {fmtMetricShort(max * f)}
            </text>
          </g>
        ))}
        <path d={area} fill={`url(#fade-${gid})`} />
        <path d={line(targets)} className="line-target" />
        <path d={line(revenue)} className="line-main" />
        {revenue.map((v, i) => (
          <g key={i} onMouseEnter={() => setHover(i)}>
            <rect x={x(i) - (W - pad.l - pad.r) / revenue.length / 2} y={pad.t} width={(W - pad.l - pad.r) / revenue.length} height={H - pad.t - pad.b} fill="transparent" />
            <text x={x(i)} y={H - 6} className="axis" textAnchor="middle">
              {MONTHS[i]}
            </text>
          </g>
        ))}
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={y(0)} className="crosshair" />
            <circle cx={x(hover)} cy={y(revenue[hover])} r="5" className="dot-main" />
            <circle cx={x(hover)} cy={y(targets[hover])} r="4" className="dot-target" />
          </g>
        )}
      </svg>
      {hover !== null && (
        <div className="chart-tip" style={{ left: `${(x(hover) / W) * 100}%` }}>
          <b>{MONTHS[hover]}</b>
          <span>{metric().label} {fmtMetric(revenue[hover])}</span>
          <span>Target {fmtMetric(targets[hover])}</span>
        </div>
      )}
    </div>
  )
}

function HBars({ rows, format = fmtMetric }) {
  const [hover, setHover] = useState(null)
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <ul className="hbars">
      {rows.map((r, i) => (
        <li key={r.label} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} className={hover === i ? 'hover' : ''}>
          <span className="hb-label">{r.label}</span>
          <svg viewBox="0 0 100 12" preserveAspectRatio="none" className="hb-track">
            <path d={hbarPath(0, 0, (r.value / max) * 100, 12, 2)} className={i === 0 && r.highlight !== false ? 'bar-now' : 'bar-ink'} />
          </svg>
          <span className="hb-value">{format(r.value)}</span>
          {r.note && <small className="hb-note">{r.note}</small>}
        </li>
      ))}
    </ul>
  )
}

// One chart per KPI the team carries: who is ahead, against the target.
function KpiScorecard({ members }) {
  const catalog = kpiCatalog(members)
  if (!catalog.length) return null
  return (
    <Card className="span-2">
      <div className="card-head">
        <div>
          <h3>KPI scorecard</h3>
          <p>Custom KPIs set in each agent's Config → KPIs tab</p>
        </div>
      </div>
      <div className="kpi-cards">
        {catalog.map((k) => {
          const rows = members
            .map((m) => ({ m, k: kpiOf(m, k.key) }))
            .filter((r) => r.k)
            .sort((a, b) => b.k.value - a.k.value)
            .map(({ m, k: mk }) => ({ label: m.name, value: Number(mk.value) || 0, note: mk.target ? `${pctOf(mk.value, mk.target)}% of target` : undefined }))
          return (
            <div key={k.key} className="kpi-card">
              <h4>
                {k.label}
                <span>
                  {fmtKpi(k, fmtMoney)}
                  {k.target > 0 ? ` of ${fmtKpi({ ...k, value: k.target }, fmtMoney)}` : ''}
                  {k.unit === 'percent' ? ' avg' : ''}
                </span>
              </h4>
              <HBars rows={rows} format={(v) => fmtKpi({ ...k, value: v }, fmtMoney)} />
            </div>
          )
        })}
      </div>
    </Card>
  )
}

// How many cards each pipeline has in progress, finished and closed. Only the pipelines marked as sales add to the revenue totals.
// Partner commissions, per partner (only when turned on in Settings).
// Calls logged on cards in the last 7 days, per rep.
function CallActivity({ deals, members }) {
  const [since] = useState(() => Date.now() - 7 * 86400_000)
  const rows = callStats(deals, members, since)
  return (
    <Card>
      <div className="card-head">
        <div>
          <h3>Calls, last 7 days</h3>
          <p>Logged on cards. "Answered" means a person picked up</p>
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="empty-note">No calls logged yet. Log one from the Calls tab of a card.</p>
      ) : (
        <table className="fp-table">
          <thead>
            <tr>
              <th>Rep</th>
              <th>Calls</th>
              <th>Answered</th>
              <th>Meetings agreed</th>
              <th>Minutes</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.member.id}>
                <td>{r.member.name}</td>
                <td>{r.made}</td>
                <td>
                  {r.answered} ({r.rate}%)
                </td>
                <td>{r.meetings}</td>
                <td>{r.minutes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  )
}

function PartnerCommissions() {
  const deals = useStore((s) => s.deals)
  const on = useStore((s) => Boolean(s.settings.partnerCommissions))
  const rows = useMemo(() => (on ? liveCommissionRows({ ...getState(), deals }) : []), [on, deals])
  const totals = partnerTotals(rows)
  if (!on) return null
  return (
    <Card>
      <div className="card-head">
        <div>
          <h3>Partner commissions</h3>
          <p>Due once the client has paid. Nothing is paid from here: mark it paid on the card</p>
        </div>
      </div>
      {totals.length === 0 ? (
        <p className="empty-note">No {PACK.terms.item} has a partner yet. Add one in a card's details.</p>
      ) : (
        <table className="fp-table">
          <thead>
            <tr>
              <th>Partner</th>
              <th>Cards</th>
              <th>If won</th>
              <th>Waiting for client</th>
              <th>Due</th>
              <th>Paid</th>
              <th>No rate</th>
            </tr>
          </thead>
          <tbody>
            {totals.map((t) => (
              <tr key={t.partner}>
                <td>{t.partner}</td>
                <td>{t.cards}</td>
                <td>{fmtMetricShort(t.open)}</td>
                <td>{fmtMetricShort(t.hold)}</td>
                <td>{fmtMetricShort(t.due)}</td>
                <td>{fmtMetricShort(t.paid)}</td>
                <td>{t.missing}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  )
}

function FinishedByPipeline({ deals }) {
  const rows = PIPELINES.map((p, i) => {
    const mine = deals.filter((d) => p.ids.includes(d.stage))
    return { id: p.id, name: p.name, sales: i === 0 || Boolean(p.sales), open: mine.filter((d) => p.open.includes(d.stage)).length, done: mine.filter((d) => d.stage === p.won).length, closed: mine.filter((d) => p.losts.includes(d.stage)).length }
  })
  return (
    <Card>
      <div className="card-head">
        <div>
          <h3>Cards by pipeline</h3>
          <p>In progress, finished and closed. Pipelines marked "sales" also add to the revenue and the wall</p>
        </div>
      </div>
      <table className="fp-table">
        <thead>
          <tr>
            <th>Pipeline</th>
            <th>In progress</th>
            <th>Finished</th>
            <th>Closed</th>
            <th>Revenue</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{r.name}</td>
              <td>{r.open}</td>
              <td>{r.done}</td>
              <td>{r.closed}</td>
              <td>{r.sales ? 'Counted' : 'Not a sale'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}

// Why cards were closed (declined, cancelled...), across every pipeline, from the reasons people gave.
function CloseReasons({ deals }) {
  const closed = deals.filter((d) => isLostStage(d.stage))
  const counts = {}
  for (const d of closed) counts[d.closeReason || 'No reason recorded'] = (counts[d.closeReason || 'No reason recorded'] ?? 0) + 1
  const rows = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value, note: `${pctOf(value, closed.length)}%`, highlight: false }))
  const recent = closed.filter((d) => d.closeNote).sort((a, b) => (b.closedAt ?? 0) - (a.closedAt ?? 0)).slice(0, 5)
  return (
    <Card>
      <div className="card-head">
        <div>
          <h3>Why cards were closed</h3>
          <p>{closed.length} closed across all pipelines, by the reason given</p>
        </div>
      </div>
      {rows.length ? <HBars rows={rows} format={(v) => String(v)} /> : <p className="muted">Nothing closed yet.</p>}
      {recent.length > 0 && (
        <ul className="cr-notes">
          {recent.map((d) => (
            <li key={d.id}>
              <b>{d.company || d.title}</b>: {d.closeReason}. {d.closeNote}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function Funnel({ deals }) {
  const reached = (idx) => deals.filter((d) => (LOSTS.includes(d.stage) ? OPEN_STAGES.length - 1 : STAGES.indexOf(d.stage)) >= idx).length
  const steps = [...OPEN_STAGES, WON].map((stage, i) => ({ stage, count: reached(i) }))
  const top = Math.max(1, steps[0].count)
  const W = 1240
  const H = 200
  const slot = W / steps.length
  const bw = Math.min(44, slot * 0.4)
  return (
    <svg viewBox={`0 -28 ${W} ${H + 72}`} className="bars funnel">
      {steps.map((s, i) => {
        const h = (s.count / top) * H
        const x = slot * i + (slot - bw) / 2
        return (
          <g key={s.stage}>
            <path d={barPath(x, H - h, bw, h, 4)} className={s.stage === WON ? 'bar-now' : 'bar-ink'} />
            <text x={x + bw / 2} y={H - h - 8} className="value-label" textAnchor="middle">
              {s.count}
            </text>
            <text x={x + bw / 2} y={H + 18} className="axis" textAnchor="middle">
              {s.stage}
            </text>
            {i > 0 && (
              <text x={x + bw / 2} y={H + 36} className="axis muted-axis" textAnchor="middle">
                {pctOf(s.count, steps[i - 1].count)}% from {steps[i - 1].stage.toLowerCase()}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}

export default function Reports() {
  const members = useStore((s) => s.members)
  const deals = useStore((s) => s.deals)
  const t = teamTotals(members)
  const p = pipelineStats(deals)
  const { revenue, targets } = revenueSeries(t, useMemo(() => monthlyCredits(deals), [deals]))
  const byRep = useMemo(() => ranked(members).map((m) => ({ label: m.name, value: m.sales, note: `${pctOf(m.sales, m.target)}% of target` })), [members])
  const byStage = STAGES.map((stage) => ({ label: stage, value: stage === WON ? p.won.value : p.get(stage).value, note: `${p.get(stage).count} ${PACK.terms.items}`, highlight: false }))
  const ytd = revenue.reduce((a, b) => a + b, 0)

  const tiles = PACK.attendees
    ? [
        { label: `${metric().label}, last 12 months`, value: fmtMetric(ytd) },
        { label: `Collected on ${PACK.terms.items}`, value: fmtMetric(p.collected) },
        { label: 'Still to collect', value: fmtMetric(p.outstanding) },
        { label: metric().winRateLabel, value: `${p.winRate}%` },
      ]
    : [
        { label: `${metric().label}, last 12 months`, value: fmtMetric(ytd) },
        { label: 'Best month', value: fmtMetricShort(Math.max(...revenue)) },
        { label: metric().winRateLabel, value: `${p.winRate}%` },
        { label: metric().avg, value: fmtMetric(t.avgDeal) },
      ]

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h1>Reports</h1>
          <p>{metric().label}, pipeline and team performance. Hover any chart for exact numbers.</p>
        </div>
        <div className="hello-actions">
          <button className="btn light" onClick={() => window.print()}>
            Print
          </button>
          <button className="btn dark" onClick={() => exportDealsCsv(deals, members)}>
            <Icon name="download" size={16} />
            Export CSV
          </button>
        </div>
      </div>

      <div className="summary-row">
        {tiles.map((tile) => (
          <Card key={tile.label} className="summary plain">
            <div>
              <small>{tile.label}</small>
              <b>{tile.value}</b>
            </div>
          </Card>
        ))}
      </div>

      <div className="reports-grid">
        <Card className="span-2">
          <div className="card-head">
            <div>
              <h3>{metric().label} trend</h3>
              <p>Monthly {metric().lower} against target, last 12 months</p>
            </div>
            <div className="chart-legend inline">
              <span>
                <i className="lg-ink" />
                {metric().label}
              </span>
              <span>
                <i className="lg-dash" />
                Target
              </span>
            </div>
          </div>
          <TrendChart revenue={revenue} targets={targets} />
        </Card>
        <Card>
          <div className="card-head">
            <div>
              <h3>{metric().label} by {PACK.terms.worker}</h3>
              <p>This month</p>
            </div>
          </div>
          <HBars rows={byRep} />
        </Card>
        <Card>
          <div className="card-head">
            <div>
              <h3>Pipeline value by stage</h3>
              <p>All {PACK.terms.items} in the CRM</p>
            </div>
          </div>
          <HBars rows={byStage} />
        </Card>
        <Card className="span-2">
          <div className="card-head">
            <div>
              <h3>Conversion funnel</h3>
              <p>How many {PACK.terms.items} reached each stage</p>
            </div>
          </div>
          <Funnel deals={deals} />
        </Card>
        <FinishedByPipeline deals={deals} />
        <CallActivity deals={deals} members={members} />
        <PartnerCommissions />
        <CloseReasons deals={deals} />
        <KpiScorecard members={members} />
      </div>
    </div>
  )
}
