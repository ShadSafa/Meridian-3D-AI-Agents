import { useState } from 'react'
import { retryTask, skipFees, submitFees } from '../ai/projects'
import { fmtMetric } from '../lib/stats'
import { PACK } from '../pack'
import { setState, useStore } from '../store'
import { Avatar } from './bits'

const STATUS = { todo: 'Waiting', working: 'Working', done: 'Done', 'needs-input': 'Needs you', failed: 'Failed' }
const PROJECT = { running: 'In progress', waiting: 'Waiting for you', attention: 'Needs attention', done: 'Ready for your approval', stopped: 'Stopped' }
const SOURCE = { catalogue: 'From the catalogue', drafted: 'Suggested, not in the catalogue', placeholder: 'Placeholder' }

function Fees({ deal }) {
  const p = deal.project
  const [amounts, setAmounts] = useState(() => p.brief.topics.map(() => ''))
  const [attendees, setAttendees] = useState(String(p.brief.attendees))
  const ready = amounts.every((a) => Number(a) > 0) && Number(attendees) > 0
  const total = amounts.reduce((n, a) => n + (Number(a) || 0), 0)
  return (
    <div className="pj-fees">
      <h4>Fees needed</h4>
      <p className="hint">One fee per training, for a group of {attendees || p.brief.attendees} attendees. {PACK.head.name} waits for these before the deck is written.</p>
      <div className="pj-fee-grid">
        {p.brief.topics.map((t, i) => (
          <label key={t}>
            <span>{t}</span>
            <input type="number" min="0" step="any" value={amounts[i]} onChange={(e) => setAmounts((a) => a.map((x, j) => (j === i ? e.target.value : x)))} placeholder="Fee" />
          </label>
        ))}
        <label>
          <span>Attendees per training</span>
          <input type="number" min="1" value={attendees} onChange={(e) => setAttendees(e.target.value)} />
        </label>
        <div className="pj-total">
          <span>Total</span>
          <b>{fmtMetric(total)}</b>
        </div>
      </div>
      <div className="pj-actions">
        <button type="button" className="btn dark" disabled={!ready} onClick={() => submitFees(deal.id, amounts.map(Number), Number(attendees))}>
          Save the fees and continue
        </button>
        <button type="button" className="btn light" onClick={() => skipFees(deal.id)}>
          Continue without fees
        </button>
      </div>
    </div>
  )
}

// What the head agent planned for a card made from a brief: who does what, how far it is, and what needs you.
export default function ProjectTab({ deal }) {
  const members = useStore((s) => s.members)
  const p = deal.project
  const name = (id) => (id === 'head' ? PACK.head.name : (members.find((m) => m.id === id)?.name ?? 'Someone'))
  const person = (id) => members.find((m) => m.id === id)
  const needsFees = p.tasks.find((t) => t.id === 'pricing')?.status === 'needs-input'
  const done = p.tasks.filter((t) => t.status === 'done').length
  const fees = p.data.fees
  const review = p.data.review
  return (
    <div className="dp-pane pj">
      <div className="pj-top">
        <span className={`pj-status ${p.status}`}>{PROJECT[p.status] ?? p.status}</span>
        <small>
          {done} of {p.tasks.length} tasks done · owner {name(p.ownerId)}
        </small>
        {p.data.fileId && (
          <button type="button" className="btn light sm" onClick={() => setState({ libraryOpen: true, libraryFolder: deal.id })}>
            Open in the cabinet
          </button>
        )}
      </div>

      <ul className="pj-tasks">
        {p.tasks.map((t) => {
          const m = person(t.assigneeId)
          return (
            <li key={t.id} className={`pj-task ${t.status}`}>
              <span className="pj-dot" />
              <div className="pj-main">
                <b>{t.title}</b>
                <small>
                  {m ? <Avatar name={m.name} color={m.color} size={16} /> : null} {name(t.assigneeId)}
                  {t.assigneeId === 'head' ? ' (checks the work)' : ''}
                </small>
                {t.note && <p>{t.note}</p>}
              </div>
              <span className="pj-badge">{STATUS[t.status] ?? t.status}</span>
              {t.status === 'failed' && (
                <button type="button" className="btn light sm" onClick={() => retryTask(deal.id, t.id)}>
                  Retry
                </button>
              )}
            </li>
          )
        })}
      </ul>

      {needsFees && <Fees deal={deal} />}
      {!needsFees && fees && (
        <div className="pj-block">
          <h4>Fees</h4>
          <p>
            {fees.lines.map((l) => `${l.topic}: ${l.fee ? fmtMetric(l.fee) : 'to be confirmed'}`).join(' · ')}. {fees.tbc ? 'Total to be confirmed' : `Total ${fmtMetric(fees.total)}`} for {fees.attendees} attendees per training.
          </p>
        </div>
      )}

      {review && (review.problems.length > 0 || review.notes.length > 0) && (
        <div className="pj-block">
          <h4>{PACK.head.name}&apos;s check</h4>
          {review.problems.map((x) => (
            <p key={x} className="pj-problem">
              {x}
            </p>
          ))}
          {review.notes.map((x) => (
            <p key={x}>{x}</p>
          ))}
        </div>
      )}

      {p.data.topics?.length > 0 && (
        <div className="pj-block">
          <h4>Topics</h4>
          {p.data.topics.map((t, i) =>
            t ? (
              <p key={i}>
                <b>{t.title}</b>: {SOURCE[t.source]}
                {t.courseTitle && t.courseTitle !== t.title ? ` (“${t.courseTitle}”)` : ''}
                {t.related?.length ? `. Closest in the catalogue: ${t.related.map((r) => r.title).join(', ')}` : ''}
              </p>
            ) : null,
          )}
        </div>
      )}

      {p.data.research && (
        <details className="pj-block">
          <summary>
            <b>Research on {p.brief.client}</b>
            <small> {p.data.research.mode === 'web' ? 'from the web' : p.data.research.mode === 'model' ? 'general knowledge, not verified' : 'not done'}</small>
          </summary>
          {p.data.research.summary && <p className="pj-text">{p.data.research.summary}</p>}
          {p.data.research.sources?.length > 0 && (
            <ul className="pj-sources">
              {p.data.research.sources.map((s) => (
                <li key={s.url}>
                  <a href={s.url} target="_blank" rel="noreferrer noopener">
                    {s.title}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </details>
      )}

      <details className="pj-block">
        <summary>
          <b>The brief</b>
        </summary>
        <p className="pj-text">{p.brief.text}</p>
      </details>
    </div>
  )
}
