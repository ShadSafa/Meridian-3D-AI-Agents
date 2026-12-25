import { useState } from 'react'
import { OUTCOMES, OUTCOME_LABEL, isOnCall, minutesLeft } from '../calls'
import { deleteCall, endCall, logCall } from '../crm'
import { timeAgo } from '../lib/stats'
import { findMember, useStore } from '../store'
import Icon from './Icon'

// The Calls tab of a card: log a call (who, how long, what came of it) and see the calls made on this card.
// "On the call now" marks the rep busy for those minutes, so the CEO, Compass and the AI reps leave them alone.
export default function CallsTab({ deal, now }) {
  const members = useStore((s) => s.members).filter((m) => m.active !== false)
  const [by, setBy] = useState(deal.ownerId)
  const [minutes, setMinutes] = useState(10)
  const [outcome, setOutcome] = useState('connected')
  const [note, setNote] = useState('')
  const [live, setLive] = useState(false)
  const calls = deal.calls ?? []
  const caller = members.find((m) => m.id === by)
  const submit = () => {
    logCall(deal.id, { by, minutes, outcome, note, live })
    setNote('')
    setLive(false)
  }
  return (
    <div className="dp-pane">
      <div className="call-form">
        <label className="field">
          <span>Who called</span>
          <select value={by} onChange={(e) => setBy(e.target.value)}>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Minutes</span>
          <input type="number" min="1" max="120" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        </label>
        <label className="field span-2">
          <span>What came of it</span>
          <select value={outcome} onChange={(e) => setOutcome(e.target.value)}>
            {OUTCOMES.map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <textarea className="dp-compose" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What was said, what was agreed, what happens next…" />
      <label className="call-live">
        <input type="checkbox" checked={live} onChange={(e) => setLive(e.target.checked)} />
        <span>
          {caller?.name ?? 'They'} {live ? 'are' : 'is'} on the call now (busy for {Math.max(1, Math.round(Number(minutes)) || 1)} min)
        </span>
      </label>
      <div className="dp-actions">
        <button type="button" className="btn dark" onClick={submit}>
          <Icon name="phone" size={16} />
          Log call
        </button>
        {isOnCall(findMember(deal.ownerId), now) && (
          <button type="button" className="btn" onClick={() => endCall(deal.ownerId)}>
            End call ({minutesLeft(findMember(deal.ownerId), now)} min left)
          </button>
        )}
      </div>
      {calls.length === 0 ? (
        <p className="dp-empty">No calls logged yet.</p>
      ) : (
        <ul className="dp-notes">
          {calls.map((c) => (
            <li key={c.id}>
              <p>
                <b>{OUTCOME_LABEL[c.outcome]}</b> · {c.minutes} min · {findMember(c.by)?.name ?? 'Someone'}
                {c.note ? `. ${c.note}` : ''}
              </p>
              <small>
                {timeAgo(c.at, now)}
                <button type="button" aria-label="Delete this call log" title="Delete this call log" onClick={() => deleteCall(deal.id, c.id)}>
                  ✕ Delete
                </button>
              </small>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
