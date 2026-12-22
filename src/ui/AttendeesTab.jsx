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

function PayBox({ deal, a }) {
  const [open, setOpen] = useState(false)
  const balance = Math.max(0, dueOf(a) - paidOf(a))
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('transfer')
  return (
    <>
      <button
        type="button"
        className="btn light"
        onClick={() => {
          setAmount(String(balance || ''))
          setOpen(true)
        }}
        disabled={dueOf(a) === 0 && paidOf(a) === 0}
      >
        {balance > 0 ? 'Record payment' : 'Payments'}
      </button>
      {open && (
        <EditModal title={`Payments: ${a.name}`} subtitle={`Due ${fmtMetric(dueOf(a))} · paid ${fmtMetric(paidOf(a))} · balance ${fmtMetric(balance)}`} onClose={() => setOpen(false)}>
          <div className="form-grid">
            <label>
              <span>Amount</span>
              <input autoFocus type="number" min="0" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} />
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
          {(a.payments ?? []).length > 0 && (
            <ul className="at-pay-list">
              {a.payments.map((p) => (
                <li key={p.id}>
                  <span className="grow">
                    {fmtMetric(p.amount)} · {p.method} · {new Date(p.at).toLocaleDateString()}
                  </span>
                  <button type="button" className="btn light sm danger" onClick={() => removePayment(deal.id, a.id, p.id)} aria-label="Remove payment">
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="add-course-actions">
            <button type="button" className="btn light sm" onClick={() => setOpen(false)}>
              Close
            </button>
            <button
              type="button"
              className="btn dark sm"
              disabled={!(Number(amount) > 0)}
              onClick={() => {
                recordPayment(deal.id, a.id, amount, method)
                setOpen(false)
              }}
            >
              Save payment
            </button>
          </div>
        </EditModal>
      )}
    </>
  )
}

export default function AttendeesTab({ deal }) {
  const [paste, setPaste] = useState('')
  const [filter, setFilter] = useState('all')
  const s = attendeeStats(deal)
  const list = (deal.attendees ?? []).filter((a) => (filter === 'all' ? true : filter === 'unpaid' ? ['unpaid', 'partial'].includes(payState(a)) : a.rsvp === filter))

  const add = () => {
    const n = addAttendees(deal.id, paste)
    if (n) setPaste('')
    else toast({ tone: 'info', title: 'No new attendees', body: 'Paste one per line: Name, email, phone. Duplicates are skipped.' })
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

      <label className="at-paste">
        <span>Add attendees (one per line: name, email, phone)</span>
        <textarea rows={3} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={'Rita Haddad, rita@cedarbank.co, +961 3 555 010\nziad@levanttelecom.co'} />
      </label>
      <div className="dp-actions">
        <button type="button" className="btn dark" disabled={!paste.trim()} onClick={add}>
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

      <div className="segmented small" role="tablist">
        {FILTERS.map(([key, label]) => (
          <button key={key} role="tab" aria-selected={filter === key} className={filter === key ? 'active' : ''} onClick={() => setFilter(key)}>
            {label}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <p className="dp-empty">{s.total ? 'Nobody matches this filter.' : 'No attendees yet. Paste a list above to start tracking replies and fees.'}</p>
      ) : (
        <ul className="at-list">
          {list.map((a) => {
            const state = payState(a)
            return (
              <li key={a.id}>
                <div className="at-who">
                  <b>{a.name}</b>
                  <small>{[a.email, a.phone].filter(Boolean).join(' · ') || 'No contact details'}</small>
                </div>
                <select className={`at-rsvp ${a.rsvp}`} value={a.rsvp} onChange={(e) => setRsvp(deal.id, a.id, e.target.value)} aria-label={`RSVP for ${a.name}`}>
                  {RSVPS.map((r) => (
                    <option key={r} value={r}>
                      {RSVP_LABEL[r]}
                    </option>
                  ))}
                </select>
                <div className="at-fee">
                  <input type="number" min="0" step="any" defaultValue={a.fee} key={a.fee} onBlur={(e) => Number(e.target.value) !== a.fee && updateAttendee(deal.id, a.id, { fee: e.target.value })} aria-label={`Fee for ${a.name}`} />
                  <label>
                    <input type="checkbox" checked={Boolean(a.waived)} onChange={(e) => updateAttendee(deal.id, a.id, { waived: e.target.checked })} /> Waive
                  </label>
                </div>
                <span className={`at-pill ${state}`}>{PAY_LABEL[state]}</span>
                <PayBox deal={deal} a={a} key={a.payments?.length ?? 0} />
                <button type="button" className="icon-btn ghost" onClick={() => removeAttendee(deal.id, a.id)} aria-label={`Remove ${a.name}`}>
                  <Icon name="x" size={16} />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
