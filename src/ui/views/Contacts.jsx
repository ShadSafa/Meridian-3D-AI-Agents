import { PACK, cap } from '../../pack'
import { useMemo, useState } from 'react'
import { COMPANIES, OPEN_STAGES, WON, emailOf, isClosedStage } from '../../data/crm'
import { collectedOf, realizedOf } from '../../lib/attendees'
import { fmtMetric, timeAgo } from '../../lib/stats'
import { useNow } from '../../lib/useNow'
import { openModal, setState, useStore } from '../../store'
import { Avatar, Card, CompanyLogo } from '../bits'
import Icon from '../Icon'

const STATUSES = ['All', 'Customer', 'Prospect', 'Lead']
const TONE = { Customer: 'green', Prospect: 'amber', Lead: 'blue' }

export default function Contacts() {
  const deals = useStore((s) => s.deals)
  const members = useStore((s) => s.members)
  const query = useStore((s) => s.contactQuery)
  const [status, setStatus] = useState('All')
  const [sort, setSort] = useState('value')
  const now = useNow(30000)

  const contacts = useMemo(
    () =>
      COMPANIES.map((c) => {
        const mine = deals.filter((d) => d.company === c.name)
        const won = mine.filter((d) => d.stage === WON)
        const open = mine.filter((d) => !isClosedStage(d.stage))
        // What this account has really paid: attendee payments in event offices, else won values.
        const paid = mine.reduce((s, d) => s + realizedOf(d, WON, Boolean(PACK.attendees)), 0)
        const latest = [...mine].sort((a, b) => b.updatedAt - a.updatedAt)[0]
        return {
          ...c,
          email: emailOf(c.name),
          status: won.length || paid > 0 ? 'Customer' : open.some((d) => d.stage !== OPEN_STAGES[0]) ? 'Prospect' : 'Lead',
          value: paid,
          openValue: open.reduce((s, d) => s + (PACK.attendees ? Math.max(0, d.value - collectedOf(d)) : d.value), 0),
          deals: mine.length,
          owner: members.find((m) => m.id === latest?.ownerId),
          lastAt: latest?.updatedAt,
        }
      }),
    [deals, members],
  )

  const q = query.trim().toLowerCase()
  const rows = contacts
    .filter((c) => status === 'All' || c.status === status)
    .filter((c) => !q || [c.name, c.contact, c.email].some((v) => v.toLowerCase().includes(q)))
    .sort((a, b) => (sort === 'name' ? a.contact.localeCompare(b.contact) : sort === 'recent' ? (b.lastAt ?? 0) - (a.lastAt ?? 0) : b.value - a.value))

  const counts = Object.fromEntries(STATUSES.map((s) => [s, s === 'All' ? contacts.length : contacts.filter((c) => c.status === s).length]))

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h1>Contacts</h1>
          <p>Every {PACK.terms.client} account, with its {PACK.terms.items}, value and owner.</p>
        </div>
        <div className="hello-actions">
          <label className="search-field">
            <Icon name="search" size={16} />
            <input value={query} onChange={(e) => setState({ contactQuery: e.target.value })} placeholder="Search contacts" />
          </label>
          <button className="btn dark" onClick={() => openModal({ stage: OPEN_STAGES[0] })}>
            <Icon name="plus" size={16} />
            Add {PACK.terms.item}
          </button>
        </div>
      </div>

      <Card className="table-card">
        <div className="card-head">
          <div className="segmented">
            {STATUSES.map((s) => (
              <button key={s} className={status === s ? 'active' : ''} onClick={() => setStatus(s)}>
                {s} <span>{counts[s]}</span>
              </button>
            ))}
          </div>
          <select className="select" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort contacts">
            <option value="value">Sort by {PACK.attendees ? 'fees collected' : 'lifetime value'}</option>
            <option value="recent">Sort by last activity</option>
            <option value="name">Sort by name</option>
          </select>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Contact</th>
                <th>Company</th>
                <th>Phone</th>
                <th>Owner</th>
                <th>Status</th>
                <th>{cap(PACK.terms.items)}</th>
                <th>Open</th>
                <th>{PACK.attendees ? 'Fees collected' : 'Lifetime value'}</th>
                <th>Last activity</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.name}>
                  <td>
                    <span className="deal-cell">
                      <Avatar name={c.contact} color={c.color} size={32} />
                      <span>
                        <b>{c.contact}</b>
                        <small>{c.email}</small>
                      </span>
                    </span>
                  </td>
                  <td>
                    <span className="owner-cell">
                      <CompanyLogo name={c.name} size={24} />
                      {c.name}
                    </span>
                  </td>
                  <td className="muted">{c.phone}</td>
                  <td>
                    {c.owner ? (
                      <span className="owner-cell">
                        <Avatar name={c.owner.name} color={c.owner.color} size={24} />
                        {c.owner.name}
                      </span>
                    ) : (
                      <span className="muted">Unassigned</span>
                    )}
                  </td>
                  <td>
                    <span className={`pill tone-${TONE[c.status]}`}>{c.status}</span>
                  </td>
                  <td className="num">{c.deals}</td>
                  <td className="num">{fmtMetric(c.openValue)}</td>
                  <td className="num strong">{fmtMetric(c.value)}</td>
                  <td className="muted">{c.lastAt ? timeAgo(c.lastAt, now) : '—'}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={9} className="empty-row">
                    No contacts match.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
