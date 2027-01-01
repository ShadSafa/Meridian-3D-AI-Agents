import { PACK, cap } from '../../pack'
import { useScope } from '../../lib/useScope'
import { coach } from '../../ai/nova'
import { timeAgo } from '../../lib/stats'
import { isOpen } from '../../data/crm'
import { fmtKpi } from '../../agentCfg'
import { fmtMetric, fmtMoney, kpiCatalog, kpiOf, pctOf, rankedBy, statusOf, teamTotals } from '../../lib/stats'
import { useNow } from '../../lib/useNow'
import { getState, openConfig, selectMember, setState, setTab, useStore } from '../../store'
import { makeMember } from '../../data/looks'
import { FLOOR_SEATS } from '../../config'
import { Avatar, Card } from '../bits'
import TrainerLibrary from '../TrainerLibrary'
import SkillCoverage from '../SkillCoverage'
import Icon from '../Icon'
import RankBy from '../RankBy'
import { metric } from '../../metrics'

function removeRep(id) {
  const { members, deals } = getState()
  if (members.length <= 1) return
  const rest = members.filter((m) => m.id !== id)
  setState({ members: rest, deals: deals.map((d) => (d.ownerId === id ? { ...d, ownerId: rest[0].id } : d)), selectedId: null })
}

// The head agent's card, first in the list: who runs the floor, who reports straight to them, what waits for them.
function HeadCard({ members }) {
  const busy = useStore((s) => s.head.busy)
  const waiting = useStore((s) => s.approvals.length)
  const direct = members.filter((m) => !m.reportsTo || !members.some((x) => x.id === m.reportsTo)).length
  return (
    <Card className="rep head-card">
      <div className="rep-head">
        <Avatar name={PACK.head.name} color={PACK.head.look?.color ?? '#202A44'} size={48} />
        <div className="grow">
          <b>{PACK.head.name}</b>
          <small>{PACK.head.role}</small>
          <small>Runs the floor</small>
        </div>
      </div>
      <div className="rep-meta">
        <span className={`status-chip tone-${busy ? 'ai' : 'green'}`}>{busy ? 'Working' : 'Ready'}</span>
        <span className="rank-badge">Head</span>
      </div>
      <dl className="rep-stats">
        <div>
          <dt>Team</dt>
          <dd>{members.length}</dd>
        </div>
        <div>
          <dt>Direct reports</dt>
          <dd>{direct}</dd>
        </div>
        <div>
          <dt>Waiting</dt>
          <dd>{waiting}</dd>
        </div>
      </dl>
      <div className="rep-actions">
        <button className="btn dark" onClick={() => setState({ novaOpen: true })}>
          <Icon name="sparkle" size={14} />
          Give an order
        </button>
        <button className="icon-btn soft" title="Configure" aria-label={`Configure ${PACK.head.name}`} onClick={() => openConfig({ kind: 'head' })}>
          <Icon name="settings" size={15} />
        </button>
      </div>
    </Card>
  )
}

export default function Team() {
  const members = useStore((s) => s.members)
  const deals = useStore((s) => s.deals)
  const nova = useStore((s) => s.nova)
  const now = useNow(1000)
  const t = teamTotals(members)
  const rankBy = useStore((s) => s.rankBy)
  const catalog = kpiCatalog(members)
  const rankKpi = catalog.find((k) => k.key === rankBy)
  const scope = useScope()
  const list = rankedBy(members, rankKpi ? rankBy : 'sales').filter((m) => scope.has(m.id))

  const summary = [
    { label: `Team ${metric().lower}`, value: fmtMetric(t.sales), icon: 'dollar' },
    { label: 'Target reached', value: `${t.progress}%`, icon: 'target' },
    { label: `${metric().callsLabel} made`, value: t.calls.toLocaleString(), icon: 'phone' },
    { label: 'Call → deal', value: `${pctOf(t.deals, t.calls)}%`, icon: 'activity' },
  ]
  // Team-wide KPIs set on the agents (first few), shown after the core tiles.
  const kpiTiles = catalog.slice(0, 4).map((k) => ({ label: k.label, value: fmtKpi(k, fmtMoney), icon: 'target', sub: k.target ? `${pctOf(k.value, k.target)}% of target` : null }))

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h1>Team</h1>
          <p>{members.length} {PACK.terms.workers} on the floor (the first {FLOOR_SEATS} sit in the 3D office). Coach anyone with {PACK.coach.name}, or jump to them in the 3D office.</p>
        </div>
        <div className="head-actions">
          <RankBy />
          <button className="btn dark" onClick={() => openConfig({ kind: 'member', draft: makeMember({ name: '' }) })}>
            <Icon name="plus" size={16} />
            Add {PACK.terms.worker}
          </button>
        </div>
      </div>

      <div className="summary-row">
        {summary.map((s) => (
          <Card key={s.label} className="summary">
            <i>
              <Icon name={s.icon} size={18} />
            </i>
            <div>
              <small>{s.label}</small>
              <b>{s.value}</b>
            </div>
          </Card>
        ))}
      </div>

      {kpiTiles.length > 0 && (
        <div className="summary-row">
          {kpiTiles.map((s) => (
            <Card key={s.label} className="summary">
              <i>
                <Icon name={s.icon} size={18} />
              </i>
              <div>
                <small>{s.label}</small>
                <b>{s.value}</b>
                {s.sub && <small>{s.sub}</small>}
              </div>
            </Card>
          ))}
        </div>
      )}

      <div className="team-grid">
        <HeadCard members={members} />
        {list.map((m, i) => {
          const rk = rankKpi ? kpiOf(m, rankBy) : null
          const pct = pctOf(m.sales, m.target)
          const status = statusOf(m, { nova }, now)
          const open = deals.filter((d) => d.ownerId === m.id && isOpen(d.stage))
          const coaching = nova.mode === 'guiding' && nova.targetId === m.id
          return (
            <Card key={m.id} className="rep">
              <div className="rep-head">
                <Avatar name={m.name} color={m.color} size={48} />
                <div className="grow">
                  <b>{m.name}</b>
                  <small>{m.role}</small>
                  {m.reportsTo && members.find((x) => x.id === m.reportsTo) && <small>Reports to {members.find((x) => x.id === m.reportsTo).name}</small>}
                </div>
              </div>
              <div className="rep-meta">
                <span className={`status-chip tone-${status.tone}`}>{status.label}</span>
                <span className="rank-badge">#{i + 1}</span>
              </div>
              <div className="rep-progress">
                <div>
                  <b>{fmtMetric(m.sales)}</b>
                  <span>of {fmtMetric(m.target)}</span>
                </div>
                <div className="meter big">
                  <i style={{ width: `${Math.min(100, pct)}%` }} />
                </div>
                <small>{pct}% of {metric().targetLower}</small>
              </div>
              <dl className="rep-stats">
                <div>
                  <dt>{cap(PACK.terms.items)}</dt>
                  <dd>{m.deals}</dd>
                </div>
                <div>
                  <dt>{metric().callsLabel}</dt>
                  <dd>{m.calls}</dd>
                </div>
                <div>
                  <dt>Conv.</dt>
                  <dd>{pctOf(m.deals, m.calls)}%</dd>
                </div>
                <div>
                  <dt>Open</dt>
                  <dd>{open.length}</dd>
                </div>
              </dl>
              {m.kpis?.some((k) => k.label) && (
                <ul className="mp-kpis rep-kpis">
                  {m.kpis
                    .filter((k) => k.label)
                    .map((k) => (
                      <li key={k.id} className={rankKpi && rk && k.id === rk.id ? 'ranked' : ''}>
                        <span>{k.label}</span>
                        <b>
                          {fmtKpi(k, fmtMoney)}
                          {k.target > 0 && <small> / {fmtKpi({ ...k, value: k.target }, fmtMoney)}</small>}
                        </b>
                        {k.target > 0 && <i style={{ '--p': `${Math.min(100, Math.round((k.value / k.target) * 100))}%` }} />}
                      </li>
                    ))}
                </ul>
              )}
              {m.coachLog?.length > 0 && (
                <details className="coach-log">
                  <summary>
                    {PACK.coach.name}'s log ({m.coachLog.length})
                  </summary>
                  <ul>
                    {m.coachLog.map((e, i) => (
                      <li key={`${e.at}-${i}`} className={e.kind}>
                        {e.kind === 'pairing' ? 'Pair up: ' : ''}
                        {e.text}
                        <small>{timeAgo(e.at, now)}</small>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              <div className="rep-actions">
                <button className="btn dark" onClick={() => coach(m.id)} disabled={coaching}>
                  <Icon name="sparkle" size={14} />
                  {coaching ? 'Coaching…' : 'Coach'}
                </button>
                <button
                  className="icon-btn soft"
                  title="Show on the 3D floor"
                  aria-label={`Show ${m.name} on the floor`}
                  onClick={() => {
                    setTab('overview')
                    selectMember(m.id)
                  }}
                >
                  <Icon name="grid" size={15} />
                </button>
                <button className="icon-btn soft" title="Configure" aria-label={`Configure ${m.name}`} onClick={() => openConfig({ kind: 'member', id: m.id })}>
                  <Icon name="settings" size={15} />
                </button>
                <button className="icon-btn soft danger" disabled={members.length <= 1} onClick={() => removeRep(m.id)} aria-label={`Remove ${m.name}`} title={`Remove ${PACK.terms.worker}`}>
                  <Icon name="x" size={15} />
                </button>
              </div>
            </Card>
          )
        })}
      </div>

      <Card className="trainers-section">
        <SkillCoverage />
      </Card>
      <Card className="trainers-section">
        <TrainerLibrary />
      </Card>
    </div>
  )
}
