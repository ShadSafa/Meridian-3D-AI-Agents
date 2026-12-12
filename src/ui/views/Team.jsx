import { PACK, cap } from '../../pack'
import { coach } from '../../ai/nova'
import { OPEN_STAGES } from '../../data/crm'
import { fmtMoney, pctOf, ranked, statusOf, teamTotals } from '../../lib/stats'
import { useNow } from '../../lib/useNow'
import { selectMember, setTab, useStore } from '../../store'
import { Avatar, Card } from '../bits'
import Icon from '../Icon'

export default function Team() {
  const members = useStore((s) => s.members)
  const deals = useStore((s) => s.deals)
  const meeting = useStore((s) => s.meeting)
  const nova = useStore((s) => s.nova)
  const now = useNow(1000)
  const t = teamTotals(members)
  const list = ranked(members)

  const summary = [
    { label: 'Team revenue', value: fmtMoney(t.sales), icon: 'dollar' },
    { label: 'Target reached', value: `${t.progress}%`, icon: 'target' },
    { label: 'Calls made', value: t.calls.toLocaleString(), icon: 'phone' },
    { label: 'Call → deal', value: `${pctOf(t.deals, t.calls)}%`, icon: 'activity' },
  ]

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h1>Team</h1>
          <p>{members.length} {PACK.terms.workers} on the floor. Coach anyone with {PACK.coach.name}, or jump to them in the 3D office.</p>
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

      <div className="team-grid">
        {list.map((m, i) => {
          const pct = pctOf(m.sales, m.target)
          const status = statusOf(m, { meeting, nova }, now)
          const open = deals.filter((d) => d.ownerId === m.id && OPEN_STAGES.includes(d.stage))
          const coaching = nova.mode === 'guiding' && nova.targetId === m.id
          return (
            <Card key={m.id} className="rep">
              <div className="rep-head">
                <Avatar name={m.name} color={m.color} size={48} />
                <div className="grow">
                  <b>{m.name}</b>
                  <small>{m.role}</small>
                </div>
                <span className="rank-badge">#{i + 1}</span>
              </div>
              <span className={`status-chip tone-${status.tone}`}>{status.label}</span>
              <div className="rep-progress">
                <div>
                  <b>{fmtMoney(m.sales)}</b>
                  <span>of {fmtMoney(m.target)}</span>
                </div>
                <div className="meter big">
                  <i style={{ width: `${Math.min(100, pct)}%` }} />
                </div>
                <small>{pct}% of monthly target</small>
              </div>
              <dl className="rep-stats">
                <div>
                  <dt>{cap(PACK.terms.items)}</dt>
                  <dd>{m.deals}</dd>
                </div>
                <div>
                  <dt>Calls</dt>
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
              <div className="rep-actions">
                <button className="btn dark grow" onClick={() => coach(m.id)} disabled={coaching}>
                  <Icon name="sparkle" size={16} />
                  {coaching ? 'Coaching…' : 'Coach'}
                </button>
                <button
                  className="btn light grow"
                  onClick={() => {
                    setTab('overview')
                    selectMember(m.id)
                  }}
                >
                  <Icon name="grid" size={16} />
                  On floor
                </button>
              </div>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
