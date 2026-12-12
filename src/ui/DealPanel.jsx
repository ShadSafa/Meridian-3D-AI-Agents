import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { draftEmail } from '../ai/email'
import { addDealNote, deleteDeal, deleteDealNote, moveDeal, updateDeal } from '../crm'
import { CLOSED, LOST, OPEN_STAGES, STAGE_LABEL, WON, companyOf, emailOf } from '../data/crm'
import { fmtMoney, timeAgo } from '../lib/stats'
import { useNow } from '../lib/useNow'
import { usePortalTarget } from '../lib/usePortalTarget'
import { PACK, cap } from '../pack'
import { closeDeal, setState, useStore } from '../store'
import { Avatar, CompanyLogo, StagePill } from './bits'
import Icon from './Icon'

const TABS = [
  ['overview', 'Overview'],
  ['details', 'Details'],
  ['activity', 'Activity'],
  ['emails', 'Emails'],
  ['notes', 'Notes'],
]
const STEPS = [...OPEN_STAGES, WON]
const DAY = 864e5

function span(ms) {
  if (ms < 6e4) return '<1m'
  if (ms < 36e5) return `${Math.round(ms / 6e4)}m`
  if (ms < DAY) return `${Math.round(ms / 36e5)}h`
  return `${Math.round(ms / DAY)}d`
}

// How long the deal sat in each stage, rebuilt from its stage-change history.
function dwell(deal, now) {
  const moves = (deal.history ?? []).filter((h) => h.kind === 'stage')
  const out = {}
  let stage = moves[0]?.from ?? deal.stage
  let since = deal.createdAt
  for (const m of moves) {
    out[stage] = (out[stage] ?? 0) + (m.at - since)
    stage = m.to
    since = m.at
  }
  out[stage] = (out[stage] ?? 0) + (now - since)
  return out
}

const dateTime = (at) => new Date(at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })

function Progress({ deal, now }) {
  const lost = deal.stage === LOST
  const idx = lost ? -1 : STEPS.indexOf(deal.stage)
  const time = dwell(deal, now)
  const closed = CLOSED.includes(deal.stage)
  const openIdx = OPEN_STAGES.indexOf(deal.stage)
  const prev = closed ? OPEN_STAGES[OPEN_STAGES.length - 1] : OPEN_STAGES[openIdx - 1]
  const next = closed ? null : OPEN_STAGES[openIdx + 1] ?? WON
  const go = (stage) => moveDeal(deal.id, stage, 'You', { force: true })

  return (
    <section className="dp-progress">
      <ol className="dp-steps" aria-label="Progress">
        {STEPS.map((stage, i) => {
          const state = lost ? 'todo' : i < idx ? 'done' : i === idx ? 'current' : 'todo'
          const isEnd = stage === WON
          return (
            <li key={stage} className={`dp-step ${state}${isEnd ? ' end' : ''}`}>
              <button type="button" onClick={() => go(stage)} disabled={stage === deal.stage} title={stage === deal.stage ? 'Current stage' : `Move to ${STAGE_LABEL[stage]}`}>
                <span className="dp-dot">{state === 'done' || (isEnd && state === 'current') ? <Icon name="check" size={13} /> : i + 1}</span>
                <b>{STAGE_LABEL[stage]}</b>
                <small>{time[stage] != null && (state !== 'todo' || lost) ? span(time[stage]) : state === 'current' ? 'now' : ''}</small>
              </button>
            </li>
          )
        })}
      </ol>
      {lost && (
        <p className="dp-lost">
          <i /> This {PACK.terms.item} was marked <b>{STAGE_LABEL[LOST]}</b>
          {time[LOST] != null && ` ${span(time[LOST])} ago`}.
        </p>
      )}
      <div className="dp-move">
        {prev && (
          <button type="button" className="btn light" onClick={() => go(prev)}>
            <span className="flip">
              <Icon name="arrow" size={15} />
            </span>
            {closed ? `Reopen at ${STAGE_LABEL[prev]}` : `Back to ${STAGE_LABEL[prev]}`}
          </button>
        )}
        <span className="grow" />
        {!closed && (
          <button type="button" className="btn light danger" onClick={() => go(LOST)}>
            Mark {STAGE_LABEL[LOST].toLowerCase()}
          </button>
        )}
        {next && (
          <button type="button" className="btn dark" onClick={() => go(next)}>
            {next === WON ? `Mark ${STAGE_LABEL[WON].toLowerCase()}` : `Advance to ${STAGE_LABEL[next]}`}
            <Icon name="arrow" size={15} />
          </button>
        )}
      </div>
    </section>
  )
}

function Overview({ deal, owner, now, emails }) {
  const company = companyOf(deal.company)
  const contact = deal.contact || company.contact
  return (
    <div className="dp-pane">
      <Progress deal={deal} now={now} />
      <div className="dp-facts">
        <div>
          <small>Value</small>
          <b>{fmtMoney(deal.value)}</b>
        </div>
        <div>
          <small>Owner</small>
          <b>{owner?.name ?? '—'}</b>
        </div>
        <div>
          <small>Age</small>
          <b>{span(now - deal.createdAt)}</b>
        </div>
        <div>
          <small>Expected close</small>
          <b>{deal.expectedClose ? new Date(`${deal.expectedClose}T12:00`).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '—'}</b>
        </div>
      </div>
      {contact && (
        <p className="dp-contact">
          <Icon name="contacts" size={15} /> {contact}
          {(deal.email || emailOf(deal.company)) && <span> · {deal.email || emailOf(deal.company)}</span>}
          {(deal.phone || company.phone) && <span> · {deal.phone || company.phone}</span>}
        </p>
      )}
      {deal.note && (
        <blockquote className="dp-note">
          <small>Latest agent note</small>“{deal.note}”
        </blockquote>
      )}
      <div className="dp-actions">
        <button type="button" className="btn soft" onClick={() => draftEmail(deal.id)}>
          <Icon name="mail" size={16} />
          Write email{emails ? ` (${emails} saved)` : ''}
        </button>
      </div>
    </div>
  )
}

function Details({ deal, members }) {
  const company = companyOf(deal.company)
  const initial = useMemo(
    () => ({ title: deal.title, company: deal.company, value: String(deal.value), ownerId: deal.ownerId, contact: deal.contact ?? '', email: deal.email ?? '', phone: deal.phone ?? '', expectedClose: deal.expectedClose ?? '' }),
    [deal],
  )
  const [form, setForm] = useState(initial)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const dirty = Object.keys(initial).some((k) => form[k] !== initial[k])
  const valid = form.title.trim() && form.company.trim() && Number(form.value) >= 0 && form.ownerId
  const [confirm, setConfirm] = useState(false)

  return (
    <form
      className="dp-pane"
      onSubmit={(e) => {
        e.preventDefault()
        if (dirty && valid) updateDeal(deal.id, { ...form, title: form.title.trim(), company: form.company.trim(), value: Number(form.value) })
      }}
    >
      <div className="form-grid">
        <label className="span-2">
          <span>{cap(PACK.terms.item)} title</span>
          <input value={form.title} onChange={set('title')} />
        </label>
        <label>
          <span>Company</span>
          <input value={form.company} onChange={set('company')} />
        </label>
        <label>
          <span>Value</span>
          <input type="number" min="0" step="10" value={form.value} onChange={set('value')} />
        </label>
        <label>
          <span>Owner</span>
          <select value={form.ownerId} onChange={set('ownerId')}>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Expected close</span>
          <input type="date" value={form.expectedClose} onChange={set('expectedClose')} />
        </label>
        <label>
          <span>Contact</span>
          <input value={form.contact} onChange={set('contact')} placeholder={company.contact || 'Contact name'} />
        </label>
        <label>
          <span>Email</span>
          <input type="email" value={form.email} onChange={set('email')} placeholder={emailOf(form.company) || 'name@company.com'} />
        </label>
        <label>
          <span>Phone</span>
          <input value={form.phone} onChange={set('phone')} placeholder={company.phone || '+1 555 0100'} />
        </label>
      </div>
      <div className="dp-foot">
        <button
          type="button"
          className={`btn light danger${confirm ? ' armed' : ''}`}
          onClick={() => (confirm ? deleteDeal(deal.id) : setConfirm(true))}
          onBlur={() => setConfirm(false)}
        >
          {confirm ? 'Click again to delete' : `Delete ${PACK.terms.item}`}
        </button>
        <span className="grow" />
        <button type="button" className="btn light" disabled={!dirty} onClick={() => setForm(initial)}>
          Reset
        </button>
        <button type="submit" className="btn dark" disabled={!dirty || !valid}>
          Save changes
        </button>
      </div>
    </form>
  )
}

function Activity({ deal, emails, now }) {
  const rows = useMemo(() => {
    const list = (deal.history ?? []).map((h) => {
      if (h.kind === 'stage') return { at: h.at, icon: 'arrow', tone: h.to === WON ? 'green' : h.to === LOST ? 'red' : 'blue', title: `Moved to ${STAGE_LABEL[h.to] ?? h.to}`, sub: `from ${STAGE_LABEL[h.from] ?? h.from} · by ${h.by}` }
      if (h.kind === 'agent') return { at: h.at, icon: 'sparkle', tone: 'violet', title: h.title ?? 'Agent work', sub: `${h.by}: “${h.text}”` }
      if (h.kind === 'edit') return { at: h.at, icon: 'settings', tone: 'gray', title: h.text, sub: '' }
      return { at: h.at, icon: 'plus', tone: 'gray', title: `Added as ${STAGE_LABEL[h.to] ?? h.to}`, sub: `by ${h.by}` }
    })
    if (!list.some((r) => r.title.startsWith('Added'))) list.push({ at: deal.createdAt, icon: 'plus', tone: 'gray', title: 'Created', sub: '' })
    for (const e of emails) list.push({ at: e.at, icon: 'mail', tone: 'amber', title: e.subject ? `Email drafted: ${e.subject}` : 'Email drafted', sub: '' })
    return list.sort((a, b) => b.at - a.at)
  }, [deal, emails])
  return (
    <div className="dp-pane">
      <ol className="dp-timeline">
        {rows.map((r, i) => (
          <li key={i} className={`tone-${r.tone}`}>
            <i>
              <Icon name={r.icon} size={13} />
            </i>
            <div>
              <b>{r.title}</b>
              {r.sub && <small>{r.sub}</small>}
            </div>
            <time title={dateTime(r.at)}>{timeAgo(r.at, now)}</time>
          </li>
        ))}
      </ol>
    </div>
  )
}

function Emails({ deal, emails, now }) {
  return (
    <div className="dp-pane">
      <div className="dp-actions">
        <button type="button" className="btn dark" onClick={() => draftEmail(deal.id)}>
          <Icon name="mail" size={16} />
          Write new email
        </button>
      </div>
      {emails.length === 0 ? (
        <p className="dp-empty">No emails drafted for this {PACK.terms.item} yet.</p>
      ) : (
        <ul className="dp-emails">
          {emails.map((e) => (
            <li key={e.id}>
              <button type="button" onClick={() => setState({ emailOpen: e.id })}>
                <Icon name="mail" size={16} />
                <span className="grow">
                  <b>{e.status === 'writing' ? 'Writing…' : e.subject || '(no subject)'}</b>
                  <small>
                    To {e.to || e.contact || e.company} · {STAGE_LABEL[e.stage] ?? e.stage}
                  </small>
                </span>
                <time>{timeAgo(e.at, now)}</time>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Notes({ deal, now }) {
  const [text, setText] = useState('')
  const notes = deal.notes ?? []
  const add = () => {
    addDealNote(deal.id, text)
    setText('')
  }
  return (
    <div className="dp-pane">
      <textarea className="dp-compose" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a note, e.g. what the client asked for or what to do next…" onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === 'Enter' && add()} />
      <div className="dp-actions">
        <button type="button" className="btn dark" disabled={!text.trim()} onClick={add}>
          <Icon name="plus" size={16} />
          Add note
        </button>
      </div>
      {notes.length === 0 ? (
        <p className="dp-empty">No notes yet. Notes stay with this {PACK.terms.item}.</p>
      ) : (
        <ul className="dp-notes">
          {notes.map((n) => (
            <li key={n.id}>
              <p>{n.text}</p>
              <small>
                {timeAgo(n.at, now)}
                <button type="button" onClick={() => deleteDealNote(deal.id, n.id)}>
                  Delete
                </button>
              </small>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// Details panel for one pipeline card: progress, editable fields, history,
// emails and notes.
function Panel({ id }) {
  const deal = useStore((s) => s.deals.find((d) => d.id === id))
  const [tab, setTab] = useState('overview')
  const members = useStore((s) => s.members)
  const allEmails = useStore((s) => s.emails)
  const emailOpen = useStore((s) => s.emailOpen)
  const target = usePortalTarget()
  const now = useNow(10000)
  useEffect(() => {
    if (!id) return
    const onKey = (e) => e.key === 'Escape' && !emailOpen && closeDeal()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [id, emailOpen])

  if (!id || !deal) return null
  const owner = members.find((m) => m.id === deal.ownerId)
  const emails = allEmails.filter((e) => e.dealId === deal.id)
  const counts = { emails: emails.length, notes: (deal.notes ?? []).length }

  return createPortal(
    <div className="modal-layer" onPointerDown={(e) => e.target === e.currentTarget && closeDeal()}>
      <div className="modal deal-panel" role="dialog" aria-label={`${deal.company} details`}>
        <header>
          <div className="dp-head">
            <CompanyLogo name={deal.company} size={42} />
            <div>
              <h3>{deal.company}</h3>
              <p>
                {deal.title} · <span className="mono">{deal.id}</span>
              </p>
            </div>
          </div>
          <div className="dp-head-right">
            <StagePill stage={deal.stage} />
            {owner && <Avatar name={owner.name} color={owner.color} size={28} />}
            <button type="button" className="icon-btn ghost" onClick={closeDeal} aria-label="Close">
              <Icon name="x" size={18} />
            </button>
          </div>
        </header>

        <div className="segmented small cfg-tabs" role="tablist">
          {TABS.map(([key, label]) => (
            <button key={key} role="tab" aria-selected={tab === key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>
              {label}
              {counts[key] > 0 && <span>{counts[key]}</span>}
            </button>
          ))}
        </div>

        {tab === 'overview' && <Overview deal={deal} owner={owner} now={now} emails={counts.emails} />}
        {tab === 'details' && <Details key={`${deal.id}:${deal.updatedAt}`} deal={deal} members={members} />}
        {tab === 'activity' && <Activity deal={deal} emails={emails} now={now} />}
        {tab === 'emails' && <Emails deal={deal} emails={emails} now={now} />}
        {tab === 'notes' && <Notes deal={deal} now={now} />}
      </div>
    </div>,
    target,
  )
}

export default function DealPanel() {
  const id = useStore((s) => s.dealOpen)
  return id ? <Panel key={id} id={id} /> : null
}
