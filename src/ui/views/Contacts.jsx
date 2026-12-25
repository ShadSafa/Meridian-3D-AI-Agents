import { PACK, cap } from '../../pack'
import { useEffect, useMemo, useState } from 'react'
import { COMPANIES, OPEN_STAGES, companyOf, emailOf, isClosedStage, isSalesWon } from '../../data/crm'
import { syncContacts } from '../../crm'
import { EMPTY_CONTACT, cleanContact, saveContact, seedContacts } from '../../contacts'
import { collectedOf, realizedOf } from '../../lib/attendees'
import { fmtMetric, holdersOf, timeAgo } from '../../lib/stats'
import { useNow } from '../../lib/useNow'
import { openModal, setState, useStore } from '../../store'
import { Avatar, Card, CompanyLogo } from '../bits'
import EditModal from '../EditModal'
import Icon from '../Icon'

const STATUSES = ['All', 'Customer', 'Prospect', 'Lead']
const TONE = { Customer: 'green', Prospect: 'amber', Lead: 'blue' }

export default function Contacts() {
  const deals = useStore((s) => s.deals)
  const members = useStore((s) => s.members)
  const query = useStore((s) => s.contactQuery)
  const saved = useStore((s) => s.settings.contacts)
  const [editing, setEditing] = useState(null) // null | a contact | a blank contact
  const [status, setStatus] = useState('All')
  const [sort, setSort] = useState('value')
  const now = useNow(30000)

  // First time: start from the demo accounts and the companies on cards, so nothing disappears.
  useEffect(() => {
    if (saved === undefined) setState((st) => ({ settings: { ...st.settings, contacts: seedContacts({ companies: COMPANIES, deals: st.deals, emailOf }) } }))
  }, [saved])
  // Companies on cards that are not in the book yet (cards made by the CEO, imports) are added.
  useEffect(() => {
    if (saved !== undefined) syncContacts(deals)
  }, [saved, deals])
  const store = (list) => setState((st) => ({ settings: { ...st.settings, contacts: list } }))

  const contacts = useMemo(() => {
    const { parents } = holdersOf(deals)
    return (saved ?? []).map((c) => {
        const mine = deals.filter((d) => d.company.toLowerCase() === c.name.toLowerCase())
        const won = mine.filter((d) => isSalesWon(d.stage))
        const open = mine.filter((d) => !isClosedStage(d.stage))
        // What this account has really paid: attendee payments in event offices, else won values.
        const paid = mine.reduce((s, d) => s + realizedOf(d, d.stage, Boolean(PACK.attendees)), 0)
        const latest = [...mine].sort((a, b) => b.updatedAt - a.updatedAt)[0]
        return {
          ...c,
          color: companyOf(c.name).color,
          status: won.length || paid > 0 ? 'Customer' : open.some((d) => d.stage !== OPEN_STAGES[0]) ? 'Prospect' : 'Lead',
          value: paid,
          openValue: open.filter((d) => !parents.has(d.id)).reduce((s, d) => s + (PACK.attendees ? Math.max(0, d.value - collectedOf(d)) : d.value), 0),
          deals: mine.length,
          owner: members.find((m) => m.id === (c.ownerId || latest?.ownerId)),
          lastAt: latest?.updatedAt,
        }
    })
  }, [deals, members, saved])

  const q = query.trim().toLowerCase()
  const rows = contacts
    .filter((c) => status === 'All' || c.status === status)
    .filter((c) => !q || [c.name, c.contact, c.email, c.jobTitle, c.country].some((v) => String(v ?? '').toLowerCase().includes(q)))
    .sort((a, b) => (sort === 'name' ? (a.contact || a.name).localeCompare(b.contact || b.name) : sort === 'recent' ? (b.lastAt ?? 0) - (a.lastAt ?? 0) : b.value - a.value))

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
          <button className="btn light" onClick={() => openModal({ stage: OPEN_STAGES[0] })}>
            <Icon name="plus" size={16} />
            Add {PACK.terms.item}
          </button>
          <button className="btn dark" onClick={() => setEditing({ ...EMPTY_CONTACT })}>
            <Icon name="plus" size={16} />
            Add contact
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
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id}>
                  <td>
                    <span className="deal-cell">
                      <Avatar name={c.contact || c.name} color={c.color} size={32} />
                      <span>
                        <b>{c.contact || '—'}</b>
                        <small>{[c.jobTitle, c.email].filter(Boolean).join(' · ')}</small>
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
                  <td>
                    <button className="btn light sm" onClick={() => setEditing({ ...EMPTY_CONTACT, ...saved.find((x) => x.id === c.id) })}>
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={10} className="empty-row">
                    {saved?.length ? 'No contacts match.' : 'No contacts yet. Add the first one.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {editing && (
        <EditModal title={editing.id ? `Edit ${editing.contact || editing.name}` : 'Add a contact'} subtitle="Saved with the shared settings. Cards for this company can use these details." onClose={() => setEditing(null)} wide>
          <ContactForm
            initial={editing}
            members={members}
            onCancel={() => setEditing(null)}
            onSave={(c) => {
              store(saveContact(saved ?? [], c))
              setEditing(null)
            }}
            onRemove={
              editing.id
                ? () => {
                    if (!window.confirm(`Remove ${editing.contact || editing.name}? Their cards stay.`)) return
                    store((saved ?? []).filter((x) => x.id !== editing.id))
                    setEditing(null)
                  }
                : null
            }
          />
        </EditModal>
      )}
    </div>
  )
}

function ContactForm({ initial, members, onSave, onCancel, onRemove }) {
  const [f, setF] = useState(initial)
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const countries = Object.keys(PACK.countries ?? {})
  return (
    <form
      className="add-course"
      onSubmit={(e) => {
        e.preventDefault()
        onSave(cleanContact(f))
      }}
    >
      <div className="form-grid">
        <label>
          <span>Contact name</span>
          <input autoFocus value={f.contact} onChange={set('contact')} placeholder="e.g. Dana Amhaz" />
        </label>
        <label>
          <span>Job title</span>
          <input value={f.jobTitle} onChange={set('jobTitle')} placeholder="e.g. HR Director" />
        </label>
        <label>
          <span>Company</span>
          <input value={f.name} onChange={set('name')} placeholder="Client company" />
        </label>
        {countries.length > 0 && (
          <label>
            <span>Country</span>
            <select value={f.country ?? ''} onChange={set('country')}>
              <option value="">Not set</option>
              {countries.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        )}
        <label>
          <span>Email</span>
          <input type="email" value={f.email} onChange={set('email')} />
        </label>
        <label>
          <span>Phone</span>
          <input value={f.phone} onChange={set('phone')} />
        </label>
        <label>
          <span>Owner</span>
          <select value={f.ownerId ?? ''} onChange={set('ownerId')}>
            <option value="">Whoever owns their latest card</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <label className="span-2">
          <span>Notes</span>
          <textarea rows={3} value={f.notes ?? ''} onChange={set('notes')} />
        </label>
      </div>
      <div className="add-course-actions">
        {onRemove && (
          <button type="button" className="btn light sm danger" onClick={onRemove}>
            Remove
          </button>
        )}
        <span className="grow" />
        <button type="button" className="btn light sm" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn dark sm" disabled={!f.name.trim() || !(f.contact.trim() || f.email.trim())}>
          {initial.id ? 'Save contact' : 'Add contact'}
        </button>
      </div>
    </form>
  )
}
