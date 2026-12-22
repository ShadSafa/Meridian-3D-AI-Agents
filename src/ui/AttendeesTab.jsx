import { useState } from 'react'
import { addAttendees, applySeatFee, recordPayment, removeAttendee, removePayment, setRsvp, updateAttendee, updateEvent } from '../attendees'
import { RSVPS, RSVP_LABEL, attendeeStats, attendeesCsv, dueOf, paidOf, payState } from '../lib/attendees'
import { fmtMetric } from '../lib/stats'
import { toast } from '../store'
import { metric } from '../metrics'
import { PACK } from '../pack'
import EditModal from './EditModal'
import Icon from './Icon'

const PAY_LABEL = { none: '—', unpaid: 'Unpaid', partial: 'Part paid', paid: 'Paid' }
const FILTERS = [
  ['all', 'All'],
  ['invited', 'No reply'],
  ['yes', 'Confirmed'],
  ['unpaid', 'To collect'],
]

// Commits on blur / Enter so typing a number does not rewrite the deal on every key.
function Field({ label, value, onCommit, type = 'text', ...rest }) {
  const [text, setText] = useState(String(value ?? ''))
  const [prev, setPrev] = useState(value)
  if (value !== prev) {
    setPrev(value)
    setText(String(value ?? ''))
  }
  const commit = () => text !== String(value ?? '') && onCommit(text)
  return (
    <label>
      <span>{label}</span>
      <input type={type} value={text} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} {...rest} />
    </label>
  )
}

// Everything about one attendee in a dialog: details, RSVP, fee and payments.
function AttendeeModal({ deal, id, onClose }) {
  const a = (deal.attendees ?? []).find((x) => x.id === id)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('transfer')
  if (!a) return null
  const balance = Math.max(0, dueOf(a) - paidOf(a))
  const state = payState(a)
  return (
    <EditModal title={a.name} subtitle={`${PAY_LABEL[state]} · due ${fmtMetric(dueOf(a))} · paid ${fmtMetric(paidOf(a))} · balance ${fmtMetric(balance)}`} onClose={onClose}>
      <div className="form-grid">
        <Field label="Name" value={a.name} onCommit={(v) => v.trim() && updateAttendee(deal.id, a.id, { name: v.trim() })} />
        <label>
          <span>RSVP</span>
          <select value={a.rsvp} onChange={(e) => setRsvp(deal.id, a.id, e.target.value)}>
            {RSVPS.map((r) => (
              <option key={r} value={r}>
                {RSVP_LABEL[r]}
              </option>
            ))}
          </select>
        </label>
        <Field label="Email" type="email" value={a.email ?? ''} onCommit={(v) => updateAttendee(deal.id, a.id, { email: v.trim() })} />
        <Field label="Phone" value={a.phone ?? ''} onCommit={(v) => updateAttendee(deal.id, a.id, { phone: v.trim() })} />
        <Field label="Fee" type="number" min="0" step="any" value={a.fee ?? 0} onCommit={(v) => updateAttendee(deal.id, a.id, { fee: v })} />
        <label className="at-waive">
          <span>Fee waived</span>
          <input type="checkbox" checked={Boolean(a.waived)} onChange={(e) => updateAttendee(deal.id, a.id, { waived: e.target.checked })} />
        </label>
      </div>

      <h4 className="at-sub">Record a payment</h4>
      <div className="form-grid">
        <label>
          <span>Amount</span>
          <input type="number" min="0" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={balance ? String(balance) : '0'} />
        </label>
        <label>
          <span>Method</span>
          <select value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="transfer">Transfer</option>
            <option value="card">Card</option>
            <option value="cash">Cash</option>
            <option value="invoice">Invoice</option>
          </select>
        </label>
      </div>
      <div className="add-course-actions">
        <button
          type="button"
          className="btn dark sm"
          disabled={!(Number(amount) > 0)}
          onClick={() => {
            recordPayment(deal.id, a.id, amount, method)
            setAmount('')
          }}
        >
          Save payment
        </button>
      </div>
      {(a.payments ?? []).length > 0 && (
        <ul className="at-pay-list">
          {a.payments.map((p) => (
            <li key={p.id}>
              <span className="grow">
                {fmtMetric(p.amount)} · {p.method} · {new Date(p.at).toLocaleDateString()}
              </span>
              <button type="button" className="btn light sm danger" onClick={() => removePayment(deal.id, a.id, p.id)}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="add-course-actions">
        <button
          type="button"
          className="btn light sm danger"
          onClick={() => {
            if (!window.confirm(`Remove ${a.name} from this list?`)) return
            removeAttendee(deal.id, a.id)
            onClose()
          }}
        >
          Remove attendee
        </button>
        <span className="grow" />
        <button type="button" className="btn dark sm" onClick={onClose}>
          Done
        </button>
      </div>
    </EditModal>
  )
}

export default function AttendeesTab({ deal }) {
  const [paste, setPaste] = useState('')
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [adding, setAdding] = useState(false)
  const [openId, setOpenId] = useState(null)
  const [limit, setLimit] = useState(50)
  const s = attendeeStats(deal)
  const q = search.trim().toLowerCase()
  const list = (deal.attendees ?? [])
    .filter((a) => (filter === 'all' ? true : filter === 'unpaid' ? ['unpaid', 'partial'].includes(payState(a)) : a.rsvp === filter))
    .filter((a) => !q || [a.name, a.email, a.phone].some((v) => String(v ?? '').toLowerCase().includes(q)))
  const shown = list.slice(0, limit)

  const add = () => {
    const n = addAttendees(deal.id, paste)
    if (n) {
      setPaste('')
      setAdding(false)
    } else toast({ tone: 'info', title: 'No new attendees', body: 'Paste one per line: Name, email, phone. Duplicates are skipped.' })
  }
  const copyEmails = async () => {
    const emails = list.map((a) => a.email).filter(Boolean).join(', ')
    try {
      await navigator.clipboard.writeText(emails)
      toast({ tone: 'info', title: 'Emails copied', body: `${emails ? emails.split(',').length : 0} addresses` })
    } catch {
      toast({ tone: 'info', title: 'Could not copy', body: 'Your browser blocked clipboard access.' })
    }
  }
  const download = () => {
    const url = URL.createObjectURL(new Blob([attendeesCsv(deal)], { type: 'text/csv' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `${deal.id}-attendees.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="dp-pane at">
      <div className="dp-facts">
        <div>
          <small>Confirmed</small>
          <b>
            {s.yes}
            {s.seats ? ` / ${s.seats}` : ''}
            {s.full ? ' · full' : ''}
          </b>
        </div>
        <div>
          <small>No reply</small>
          <b>{s.pending}</b>
        </div>
        <div>
          <small>Collected</small>
          <b>
            {fmtMetric(s.collected)} <em>of {fmtMetric(s.expected)}</em>
          </b>
        </div>
        <div>
          <small>Outstanding</small>
          <b>{fmtMetric(s.outstanding)}</b>
        </div>
      </div>

      <p className="dp-empty at-hint">Each payment you record counts toward the owner's {metric().label.toLowerCase()} right away; winning this {PACK.terms.item} adds nothing on top.</p>

      <div className="form-grid at-event">
        <Field label="Date" type="date" value={deal.eventDate ?? ''} onCommit={(v) => updateEvent(deal.id, { eventDate: v })} />
        <Field label="RSVP by" type="date" value={deal.rsvpBy ?? ''} onCommit={(v) => updateEvent(deal.id, { rsvpBy: v })} />
        <Field label="Venue" value={deal.venue ?? ''} onCommit={(v) => updateEvent(deal.id, { venue: v })} placeholder="Room, hotel or online" />
        <Field label="Seats" type="number" min="0" value={deal.seats ?? ''} onCommit={(v) => updateEvent(deal.id, { seats: v })} />
        <Field label="Fee per attendee" type="number" min="0" step="any" value={deal.seatFee ?? ''} onCommit={(v) => updateEvent(deal.id, { seatFee: v })} />
        <div className="at-apply">
          <button type="button" className="btn light" disabled={!deal.seatFee || !s.total} onClick={() => applySeatFee(deal.id)}>
            Apply fee to all
          </button>
        </div>
      </div>

      <div className="dp-actions">
        <button type="button" className="btn dark" onClick={() => setAdding(true)}>
          <Icon name="plus" size={16} />
          Add attendees
        </button>
        <span className="grow" />
        <button type="button" className="btn light" disabled={!list.length} onClick={copyEmails}>
          Copy emails
        </button>
        <button type="button" className="btn light" disabled={!s.total} onClick={download}>
          Export CSV
        </button>
      </div>

      <div className="at-tools">
        <div className="segmented small" role="tablist">
          {FILTERS.map(([key, label]) => (
            <button key={key} role="tab" aria-selected={filter === key} className={filter === key ? 'active' : ''} onClick={() => setFilter(key)}>
              {label}
            </button>
          ))}
        </div>
        {s.total > 8 && <input className="at-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or email" aria-label="Search attendees" />}
      </div>

      {list.length === 0 ? (
        <p className="dp-empty">{s.total ? 'Nobody matches this filter.' : 'No attendees yet. Use "Add attendees" to paste a list and start tracking replies and fees.'}</p>
      ) : (
        <>
          <ul className="at-list compact">
            {shown.map((a) => {
              const state = payState(a)
              return (
                <li key={a.id}>
                  <button type="button" className="at-row" onClick={() => setOpenId(a.id)} aria-label={`Open ${a.name}`}>
                    <span className="at-who">
                      <b>{a.name}</b>
                      <small>{[a.email, a.phone].filter(Boolean).join(' · ') || 'No contact details'}</small>
                    </span>
                    <span className={`at-rsvp-tag ${a.rsvp}`}>{RSVP_LABEL[a.rsvp]}</span>
                    <span className={`at-pill ${state}`}>{PAY_LABEL[state]}</span>
                    <span className="at-bal">{state === 'none' ? '' : fmtMetric(Math.max(0, dueOf(a) - paidOf(a)))}</span>
                  </button>
                </li>
              )
            })}
          </ul>
          {list.length > shown.length && (
            <button type="button" className="btn light sm" onClick={() => setLimit((n) => n + 50)}>
              Show more ({list.length - shown.length} more)
            </button>
          )}
        </>
      )}
      {adding && (
        <EditModal title="Add attendees" subtitle="One per line: name, email, phone. People already on the list are skipped." onClose={() => setAdding(false)}>
          <textarea className="at-paste-box" autoFocus rows={8} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={'Rita Haddad, rita@cedarbank.co, +961 3 555 010\nziad@levanttelecom.co'} />
          <div className="add-course-actions">
            <button type="button" className="btn light sm" onClick={() => setAdding(false)}>
              Cancel
            </button>
            <button type="button" className="btn dark sm" disabled={!paste.trim()} onClick={add}>
              Add attendees
            </button>
          </div>
        </EditModal>
      )}
      {openId && <AttendeeModal deal={deal} id={openId} onClose={() => setOpenId(null)} />}
    </div>
  )
}
