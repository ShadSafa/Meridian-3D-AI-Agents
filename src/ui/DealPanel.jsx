import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { draftEmail, openEmail } from '../ai/email'
import CoursePicker from './CoursePicker'
import ListEditor from './ListEditor'
import { addDealNote, deleteDeal, linkedCards, deleteDealNote, markCommissionPaid, updateDeal } from '../crm'
import { liveCommissionRows } from '../commissionsLive'
import { fmtMetricShort } from '../lib/stats'
import { requestMove } from '../closeFlow'
import { askHead, applySuggestions } from '../ai/headAdvice'
import { MEDDPICC } from '../meddpicc'
import { RATES } from '../rates'
import { PIPELINES, WON, companyOf, emailOf, isClosedStage, isLostStage, isOpen, isSalesWon, isWonStage, pipelineOfStage, stageOf, termsOf } from '../data/crm'
import { fmtMetric, holdersOf, timeAgo } from '../lib/stats'
import { useNow } from '../lib/useNow'
import { usePortalTarget } from '../lib/usePortalTarget'
import { PACK, cap } from '../pack'
import { closeDeal, getState, setState, setTab, useStore } from '../store'
import { Avatar, CompanyLogo, StagePill } from './bits'
import AttendeesTab from './AttendeesTab'
import CallsTab from './CallsTab'
import { DocumentsTab } from './DocFiles'
import ProjectTab from './ProjectTab'
import JobTeam from './JobTeam'
import Icon from './Icon'
import { attendeeStats } from '../lib/attendees'
import { metric } from '../metrics'

const TABS = [
  ['overview', 'Overview'],
  ['details', 'Details'],
  ['activity', 'Activity'],
  ['emails', 'Emails'],
  ['calls', 'Calls'],
  ['notes', 'Notes'],
]
// Training and event offices (pack flag "attendees") also track who is coming and who has paid.
const tabsFor = (deal) => {
  const terms = termsOf(pipelineOfStage(deal.stage))
  const base = PACK.attendees && terms.attendees ? [TABS[0], ['attendees', 'Attendees'], ['documents', 'Documents'], ...TABS.slice(1)] : [TABS[0], ['documents', 'Documents'], ...TABS.slice(1)]
  return terms.email ? base : base.filter(([key]) => key !== 'emails')
}
const isMainDeal = (deal) => pipelineOfStage(deal.stage).id === PIPELINES[0].id && !pipelineOfStage(deal.stage).terms
const DAY = 864e5

// What taking a won deal back does to the owner's numbers.
function creditNote(deal, owner, verb) {
  const who = owner?.name ?? 'The owner'
  return `${verb} takes back the credit for this win: ${fmtMetric(deal.value)} comes off ${who}'s sales and their closed deals drop by 1. The leaderboard, team figures and reports update right away.`
}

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

const lab = (id) => stageOf(id)?.label ?? id

function Progress({ deal, now, owner, ask }) {
  const line = pipelineOfStage(deal.stage)
  const STEPS = [...line.open, line.won]
  const wonId = line.won
  const lost = line.losts.includes(deal.stage)
  const lostId = lost ? deal.stage : line.lost
  const idx = lost ? -1 : STEPS.indexOf(deal.stage)
  const time = dwell(deal, now)
  const closed = isClosedStage(deal.stage)
  const openIdx = line.open.indexOf(deal.stage)
  const prev = closed ? line.open[line.open.length - 1] : line.open[openIdx - 1]
  const next = closed ? null : (line.open[openIdx + 1] ?? wonId)
  const go = (stage) => {
    const move = () => requestMove(deal.id, stage, { force: true })
    if (!isSalesWon(deal.stage) || isSalesWon(stage)) return move()
    ask({
      title: `Move ${deal.company} out of ${WON}?`,
      body: creditNote(deal, owner, 'Moving it'),
      confirm: `Move to ${stage}`,
      run: move,
    })
  }

  return (
    <section className="dp-progress">
      <ol className="dp-steps" aria-label="Progress">
        {STEPS.map((stage, i) => {
          const state = lost ? 'todo' : i < idx ? 'done' : i === idx ? 'current' : 'todo'
          const isEnd = stage === wonId
          return (
            <li key={stage} className={`dp-step ${state}${isEnd ? ' end' : ''}`}>
              <button type="button" onClick={() => go(stage)} disabled={stage === deal.stage} title={stage === deal.stage ? 'Current stage' : `Move to ${lab(stage)}`}>
                <span className="dp-dot">{state === 'done' || (isEnd && state === 'current') ? <Icon name="check" size={13} /> : i + 1}</span>
                <b>{lab(stage)}</b>
                <small>{time[stage] != null && (state !== 'todo' || lost) ? span(time[stage]) : state === 'current' ? 'now' : ''}</small>
              </button>
            </li>
          )
        })}
      </ol>
      {lost && (
        <p className="dp-lost">
          <i /> This {termsOf(line).item} was marked <b>{lab(lostId)}</b>
          {time[lostId] != null && ` ${span(time[lostId])} ago`}.{deal.closeReason && <> Reason: <b>{deal.closeReason}</b>{deal.closeNote ? ` (${deal.closeNote})` : ''}.</>}
        </p>
      )}
      <div className="dp-move">
        {prev && (
          <button type="button" className="btn light" onClick={() => go(prev)}>
            <span className="flip">
              <Icon name="arrow" size={15} />
            </span>
            {closed ? `Reopen at ${lab(prev)}` : `Back to ${lab(prev)}`}
          </button>
        )}
        <span className="grow" />
        {!closed &&
          line.losts.map((id) => (
            <button key={id} type="button" className="btn light danger" onClick={() => go(id)}>
              Mark {(stageOf(id)?.label ?? id).toLowerCase()}
            </button>
          ))}
        {next && (
          <button type="button" className="btn dark" onClick={() => go(next)}>
            {next === wonId ? `Mark ${lab(wonId).toLowerCase()}` : `Advance to ${lab(next)}`}
            <Icon name="arrow" size={15} />
          </button>
        )}
      </div>
    </section>
  )
}

function AttendeeLine({ deal }) {
  const s = attendeeStats(deal)
  return (
    <p className="dp-contact">
      <Icon name="contacts" size={15} /> {s.yes}
      {s.seats ? `/${s.seats}` : ''} confirmed · {s.pending} no reply · {fmtMetric(s.collected)} of {fmtMetric(s.expected)} collected
    </p>
  )
}

function Overview({ deal, owner, now, emails, ask, goTab }) {
  const company = companyOf(deal.company)
  const contact = deal.contact || company.contact
  return (
    <div className="dp-pane">
      <Progress deal={deal} now={now} owner={owner} ask={ask} />
      <div className="dp-facts">
        {(isMainDeal(deal) || termsOf(pipelineOfStage(deal.stage)).valueLabel) && (
          <div>
            <small>{isMainDeal(deal) ? metric().valueLabel : termsOf(pipelineOfStage(deal.stage)).valueLabel}</small>
            <b>{fmtMetric(deal.value)}</b>
          </div>
        )}
        <div>
          <small>Owner</small>
          <b>{owner?.name ?? '—'}</b>
        </div>
        <div>
          <small>Age</small>
          <b>{span(now - deal.createdAt)}</b>
        </div>
        <div>
          <small>{termsOf(pipelineOfStage(deal.stage)).closeLabel}</small>
          <b>{deal.expectedClose ? new Date(`${deal.expectedClose}T12:00`).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '—'}</b>
        </div>
      </div>
      {contact && termsOf(pipelineOfStage(deal.stage)).contact && (
        <p className="dp-contact">
          <Icon name="contacts" size={15} /> {contact}
          {(deal.email || emailOf(deal.company)) && <span> · {deal.email || emailOf(deal.company)}</span>}
          {(deal.phone || company.phone) && <span> · {deal.phone || company.phone}</span>}
        </p>
      )}
      {PACK.attendees && (deal.attendees ?? []).length > 0 && <AttendeeLine deal={deal} />}
      <JobTeam deal={deal} />
      {deal.note && (
        <blockquote className="dp-note">
          <small>Latest agent note</small>“{deal.note}”
        </blockquote>
      )}
      {deal.coachTip && isOpen(deal.stage) && (
        <blockquote className="dp-note dp-coach">
          <small>{PACK.coach.name}'s advice · {timeAgo(deal.coachTip.at, now)}</small>“{deal.coachTip.text}”
        </blockquote>
      )}
      <div className="dp-actions">
        {termsOf(pipelineOfStage(deal.stage)).email && (
          <>
        <button type="button" className="btn soft" onClick={() => openEmail(deal.id)}>
          <Icon name="mail" size={16} />
          {emails ? `Open the latest email (${emails} saved)` : 'Write email'}
        </button>
        {emails > 0 && (
          <button type="button" className="btn light" onClick={() => draftEmail(deal.id)}>
            Write another
          </button>
        )}
          </>
        )}
        {isOpen(deal.stage) && (
          <button type="button" className="btn soft" disabled={deal.headAdvice?.thinking} onClick={() => askHead(deal.id)}>
            <Icon name="sparkle" size={16} />
            {deal.headAdvice?.thinking ? `${PACK.head.name} is thinking…` : deal.headAdvice?.summary ? `Ask ${PACK.head.name} again` : `Ask ${PACK.head.name}`}
          </button>
        )}
      </div>
      {deal.headAdvice?.summary && <HeadGuidance deal={deal} goTab={goTab} />}
    </div>
  )
}

// The head agent's guidance on this card: what he sees, what to do next, and values he suggests for empty fields (applied only when you press Use).
function HeadGuidance({ deal, goTab }) {
  const h = deal.headAdvice
  const ownerName = useStore((s) => s.members.find((m) => m.id === deal.ownerId)?.name)
  const now = useNow(30000)
  const stale = h.stage && h.stage !== deal.stage
  // What the guidance says can be done from here in one click.
  const line = pipelineOfStage(deal.stage)
  const T = termsOf(line)
  const open = isOpen(deal.stage)
  const next = open ? (line.open[line.open.indexOf(deal.stage) + 1] ?? line.won) : null
  const openDetails = (focus) => {
    goTab('details')
    if (focus) setTimeout(() => document.getElementById(focus)?.focus(), 80)
  }
  const valueLabel = isMainDeal(deal) ? metric().valueLabel : T.valueLabel
  const actions = stale
    ? []
    : [
        ...(open && valueLabel && !(Number(deal.value) > 0) ? [{ label: `Set the ${valueLabel.toLowerCase()}`, run: () => openDetails('dp-value') }] : []),
        ...(h.you?.some((x) => /^fill in/i.test(x)) ? [{ label: 'Open Details', run: () => openDetails() }] : []),
        ...(next && h.tone !== 'wait' ? [{ label: next === line.won ? `Mark ${lab(next).toLowerCase()}` : `Advance to ${lab(next)}`, primary: true, run: () => requestMove(deal.id, next, { force: true }) }] : []),
      ]
  return (
    <section className={`dp-head${stale ? ' stale' : ''}`} aria-label={`${PACK.head.name}'s guidance`}>
      <small>
        {PACK.head.name}'s guidance · {timeAgo(h.at, now)}
        {h.builtIn ? ' · built-in (the AI was not available)' : ''}
        {stale ? ' · written at an earlier step, ask again' : ''}
      </small>
      {h.status ? (
        <>
          <p className={`dp-status ${h.tone ?? 'ok'}`}>{h.status}</p>
          <div className="dp-do">
            <b>You</b>
            {h.you?.length ? (
              <ul>
                {h.you.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            ) : (
              <span>Nothing needed from you.</span>
            )}
          </div>
          {h.rep && (
            <div className="dp-do">
              <b>{ownerName ?? 'Owner'}</b>
              <span>{h.rep}</span>
            </div>
          )}
          {actions.length > 0 && (
            <div className="dp-do-actions">
              {actions.map((a) => (
                <button key={a.label} type="button" className={`btn sm ${a.primary ? 'dark' : 'light'}`} onClick={a.run}>
                  {a.label}
                </button>
              ))}
            </div>
          )}
          {(h.detail || h.summary) && (
            <details className="dp-more">
              <summary>Details</summary>
              <p>{h.detail || h.summary}</p>
            </details>
          )}
        </>
      ) : (
        <>
          <p>{h.summary}</p>
          {h.next?.length > 0 && (
            <ol>
              {h.next.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ol>
          )}
        </>
      )}
      {h.suggest?.length > 0 && (
        <div className="dp-head-suggest">
          <b>Suggested values</b>
          <small>Starting points to check, not facts. Nothing is saved until you press Use.</small>
          <ul>
            {h.suggest.map((s) => (
              <li key={s.field}>
                <span>
                  <b>{s.label.replace(/ \(.*$/, '')}:</b> {s.value}
                  {s.why && <em> · {s.why}</em>}
                </span>
                <button type="button" className="btn light sm" onClick={() => applySuggestions(deal.id, [s])}>
                  Use
                </button>
              </li>
            ))}
          </ul>
          {h.suggest.length > 1 && (
            <button type="button" className="btn light sm" onClick={() => applySuggestions(deal.id, h.suggest)}>
              Use all
            </button>
          )}
        </div>
      )}
    </section>
  )
}

function Details({ deal, members, owner, ask }) {
  const company = companyOf(deal.company)
  const T = termsOf(pipelineOfStage(deal.stage))
  const initial = useMemo(
    () => ({ title: deal.title, courseId: deal.courseId ?? '', company: deal.company, value: String(deal.value), ownerId: deal.ownerId, contact: deal.contact ?? '', trainers: deal.trainers ?? [], milestones: deal.milestones ?? [], email: deal.email ?? '', phone: deal.phone ?? '', country: deal.country ?? '', pillar: deal.pillar ?? '', seatType: deal.seatType ?? '', expectedClose: deal.expectedClose ?? '', meddpicc: deal.meddpicc ?? {}, rates: deal.rates ?? {}, partner: deal.partner ?? '', commissionRate: deal.commissionRate ?? '' }),
    [deal],
  )
  const [form, setForm] = useState(initial)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const dirty = Object.keys(initial).some((k) => form[k] !== initial[k])
  const valid = form.title.trim() && (form.company.trim() || !termsOf(pipelineOfStage(deal.stage)).companyRequired) && Number(form.value || 0) >= 0 && form.ownerId
  const [confirm, setConfirm] = useState(false)
  const library = useStore((s) => s.settings.trainerLibrary) ?? []
  const commissions = useStore((s) => Boolean(s.settings.partnerCommissions))
  const allDeals = useStore((s) => s.deals)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const row = useMemo(() => (commissions ? liveCommissionRows(getState()).find((r) => r.deal.id === deal.id) : null), [commissions, allDeals, deal.id])

  return (
    <form
      className="dp-pane"
      onSubmit={(e) => {
        e.preventDefault()
        if (dirty && valid) updateDeal(deal.id, { ...form, title: form.title.trim(), company: form.company.trim(), value: Number(form.value) })
      }}
    >
      <div className="form-grid">
        {(isMainDeal(deal) || termsOf(pipelineOfStage(deal.stage)).course) && <CoursePicker value={form.courseId} onPick={(c) => setForm((f) => ({ ...f, courseId: c?.id ?? '', title: c ? c.title : f.title }))} />}
        <label className="span-2">
          <span>{isMainDeal(deal) ? `${cap(PACK.terms.item)} title` : termsOf(pipelineOfStage(deal.stage)).titleLabel}</span>
          <input value={form.title} onChange={set('title')} />
        </label>
        <label>
          <span>{isMainDeal(deal) ? 'Company' : termsOf(pipelineOfStage(deal.stage)).companyLabel}</span>
          <input value={form.company} onChange={set('company')} />
        </label>
        {(isMainDeal(deal) || termsOf(pipelineOfStage(deal.stage)).valueLabel) && (
          <label>
            <span>{isMainDeal(deal) ? metric().valueLabel : termsOf(pipelineOfStage(deal.stage)).valueLabel}</span>
            <input id="dp-value" type="number" min="0" step="any" value={form.value} onChange={set('value')} />
          </label>
        )}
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
        {termsOf(pipelineOfStage(deal.stage)).meddpicc && (
          <fieldset className="dp-meddpicc">
            <legend>
              MEDDPICC · {MEDDPICC.filter((f) => String(form.meddpicc?.[f.key] ?? '').trim()).length} of {MEDDPICC.length} answered
            </legend>
            {MEDDPICC.map((f) => (
              <label key={f.key}>
                <span>
                  <b>{f.letter}</b> {f.label}
                  {f.needed ? ' *' : ''}
                </span>
                <textarea rows={2} placeholder={f.hint} value={form.meddpicc?.[f.key] ?? ''} onChange={(e) => setForm((x) => ({ ...x, meddpicc: { ...(x.meddpicc ?? {}), [f.key]: e.target.value } }))} />
              </label>
            ))}
            <small className="muted">* needed before the card leaves the discovery step.</small>
          </fieldset>
        )}
        {termsOf(pipelineOfStage(deal.stage)).rates && (
          <fieldset className="dp-meddpicc">
            <legend>
              Rates · {RATES.filter((f) => String(form.rates?.[f.key] ?? '').trim()).length} of {RATES.length} entered
            </legend>
            {RATES.map((f) => (
              <label key={f.key}>
                <span>
                  {f.label}
                  {f.needed ? ' *' : ''}
                </span>
                <input placeholder={f.hint} value={form.rates?.[f.key] ?? ''} onChange={(e) => setForm((x) => ({ ...x, rates: { ...(x.rates ?? {}), [f.key]: e.target.value } }))} />
              </label>
            ))}
            <small className="muted">* needed before the card leaves the margin review.</small>
          </fieldset>
        )}
        {commissions && (
          <fieldset className="dp-meddpicc">
            <legend>Partner commission</legend>
            <label>
              <span>Partner who referred it</span>
              <input value={form.partner ?? ''} onChange={set('partner')} placeholder="Leave empty if there is none" />
            </label>
            <label>
              <span>Commission rate (%)</span>
              <input value={form.commissionRate ?? ''} onChange={set('commissionRate')} placeholder="e.g. 10" />
            </label>
            {row && (
              <small className="muted">
                {fmtMetricShort(row.amount)} ·{' '}
                {{ missing: 'rate needed', open: 'due once the sale is won and the client pays', hold: 'won, waiting for the client to pay', due: row.late ? 'client paid, commission overdue' : 'client paid, commission due', paid: 'paid' }[row.status]}
              </small>
            )}
            {row && (row.status === 'due' || row.status === 'hold') && (
              <button type="button" className="btn soft" onClick={() => markCommissionPaid(deal.id)}>
                Mark commission paid
              </button>
            )}
          </fieldset>
        )}
        {termsOf(pipelineOfStage(deal.stage)).seatType && (
          <label>
            <span>Seat type</span>
            <select value={form.seatType} onChange={set('seatType')}>
              <option value="">Individual seat</option>
              <option value="group">Group or company-sponsored</option>
            </select>
          </label>
        )}
        {PACK.pillars && (isMainDeal(deal) || termsOf(pipelineOfStage(deal.stage)).pillar) && (
          <label>
            <span>Service</span>
            <select value={form.pillar} onChange={set('pillar')}>
              <option value="">Not set</option>
              {Object.entries(PACK.pillars).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        )}
        {PACK.countries && termsOf(pipelineOfStage(deal.stage)).country && (
          <label>
            <span>Country</span>
            <select value={form.country} onChange={set('country')}>
              <option value="">Not set</option>
              {Object.keys(PACK.countries).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        )}
        <label>
          <span>{T.closeLabel}</span>
          <input type="date" value={form.expectedClose} onChange={set('expectedClose')} />
        </label>
        {T.contact && (
          <>
            <label>
              <span>{T.contactLabel}</span>
              <input value={form.contact} onChange={set('contact')} placeholder={company.contact || 'Name'} />
            </label>
            <label>
              <span>Email</span>
              <input type="email" value={form.email} onChange={set('email')} placeholder={emailOf(form.company) || 'name@company.com'} />
            </label>
            <label>
              <span>Phone</span>
              <input value={form.phone} onChange={set('phone')} placeholder={company.phone || '+1 555 0100'} />
            </label>
          </>
        )}
        {T.trainersTitle && (
        <ListEditor
          title={T.trainersTitle}
          fields={[{ key: 'name', label: 'Name' }, { key: 'role', label: 'Role' }, { key: 'credentials', label: 'Credentials', wide: true }, { key: 'responsibilities', label: 'Responsibilities', wide: true }, { key: 'context', label: 'Industry context', wide: true }]}
          value={form.trainers}
          onChange={(trainers) => setForm((f) => ({ ...f, trainers }))}
          addLabel="Add a trainer"
          max={9}
          extra={
            library.length > 0 ? (
              <select
                className="select"
                value=""
                onChange={(e) => {
                  const t = library.find((x) => x.id === e.target.value)
                  if (t) setForm((f) => ({ ...f, trainers: [...f.trainers, { libId: t.id, name: t.name, role: t.role, credentials: t.credentials, context: t.context, photo: t.photo, responsibilities: '' }] }))
                }}
                aria-label="Add from the trainer library"
              >
                <option value="">Add from the trainer library…</option>
                {library.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                    {t.role ? ` · ${t.role}` : ''}
                  </option>
                ))}
              </select>
            ) : (
              <small className="hint">
                No trainers in the library yet.{' '}
                <button type="button" className="df-link" onClick={() => { closeDeal(); setTab('team') }}>
                  Add them in the Team tab
                </button>
              </small>
            )
          }
        />
        )}
        {T.timelineTitle && (
        <ListEditor
          title={T.timelineTitle}
          fields={[{ key: 'label', label: 'Milestone, e.g. Discovery' }, { key: 'date', label: 'Date, e.g. May 20' }, { key: 'who', label: 'With, e.g. CMO + HR' }]}
          value={form.milestones}
          onChange={(milestones) => setForm((f) => ({ ...f, milestones }))}
          addLabel="Add a milestone"
          max={10}
        />
        )}
      </div>
      <div className="dp-foot">
        <button
          type="button"
          className={`btn light danger${confirm ? ' armed' : ''}`}
          onClick={() => {
            const kids = linkedCards(deal.id)
            if (isSalesWon(deal.stage) || kids.length) {
              const names = kids.map((k) => k.id).join(', ')
              ask({
                title: `Delete ${deal.company}?`,
                body: `${isSalesWon(deal.stage) ? `${creditNote(deal, owner, 'Deleting it')} ` : ''}${kids.length ? `The ${kids.length} card${kids.length === 1 ? '' : 's'} it opened (${names}) ${kids.length === 1 ? 'goes' : 'go'} with it. ` : ''}The ${T.item}, its emails and its notes are removed and this can't be undone.`,
                confirm: kids.length ? `Delete with ${kids.length} linked` : `Delete ${T.item}`,
                danger: true,
                run: () => deleteDeal(deal.id, 'You', { withLinked: true }),
              })
            } else if (confirm) deleteDeal(deal.id)
            else setConfirm(true)
          }}
          onBlur={() => setConfirm(false)}
        >
          {confirm && !isSalesWon(deal.stage) && !linkedCards(deal.id).length ? 'Click again to delete' : `Delete ${T.item}`}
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
      if (h.kind === 'stage') return { at: h.at, icon: 'arrow', tone: isWonStage(h.to) ? 'green' : isLostStage(h.to) ? 'red' : 'blue', title: `Moved to ${lab(h.to)}`, sub: `from ${lab(h.from)} · by ${h.by}${h.text ? ` · ${h.text}` : ''}` }
      if (h.kind === 'agent') return { at: h.at, icon: 'sparkle', tone: 'violet', title: h.title ?? 'Agent work', sub: `${h.by}: “${h.text}”` }
      if (h.kind === 'edit') return { at: h.at, icon: 'settings', tone: 'gray', title: h.text, sub: '' }
      return { at: h.at, icon: 'plus', tone: 'gray', title: `Added as ${h.to}`, sub: `by ${h.by}` }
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
        <p className="dp-empty">No emails drafted for this {termsOf(pipelineOfStage(deal.stage)).item} yet.</p>
      ) : (
        <ul className="dp-emails">
          {emails.map((e) => (
            <li key={e.id}>
              <button type="button" onClick={() => setState({ emailOpen: e.id })}>
                <Icon name="mail" size={16} />
                <span className="grow">
                  <b>{e.status === 'writing' ? 'Writing…' : e.subject || '(no subject)'}</b>
                  <small>
                    To {e.to || e.contact || e.company} · {e.stage}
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
        <p className="dp-empty">No notes yet. Notes stay with this {termsOf(pipelineOfStage(deal.stage)).item}.</p>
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
  const [confirm, setConfirm] = useState(null)
  // Wide window for cards with a lot on them; remembered for the next card.
  const [wide, setWide] = useState(() => {
    try {
      return localStorage.getItem('meridian.dealPanelWide') === '1'
    } catch {
      return false
    }
  })
  const toggleWide = () =>
    setWide((w) => {
      try {
        localStorage.setItem('meridian.dealPanelWide', w ? '0' : '1')
      } catch {
        /* not remembered */
      }
      return !w
    })
  const members = useStore((s) => s.members)
  const allEmails = useStore((s) => s.emails)
  const allDeals = useStore((s) => s.deals)
  const emailOpen = useStore((s) => s.emailOpen)
  const target = usePortalTarget()
  const now = useNow(10000)
  useEffect(() => {
    if (!id) return
    const onKey = (e) => {
      if (e.key !== 'Escape' || emailOpen) return
      if (confirm) setConfirm(null)
      else closeDeal()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [id, emailOpen, confirm])

  if (!id || !deal) return null
  const owner = members.find((m) => m.id === deal.ownerId)
  const countedOn = holdersOf(allDeals).parents.get(deal.id)
  const emails = allEmails.filter((e) => e.dealId === deal.id)
  const counts = { emails: emails.length, notes: (deal.notes ?? []).length, attendees: (deal.attendees ?? []).length, documents: (deal.files ?? []).length }

  return createPortal(
    <div className="modal-layer" onPointerDown={(e) => e.target === e.currentTarget && closeDeal()}>
      <div className={`modal deal-panel${wide ? ' wide' : ''}`} role="dialog" aria-label={`${deal.company} details`}>
        <header>
          <div className="dp-head dp-id">
            <CompanyLogo name={deal.company} size={42} />
            <span className="dp-job" title="Job number">
              {deal.id}
            </span>
            <div className="dp-name">
              <h3>{deal.company}</h3>
              <p>{deal.title}</p>
            </div>
          </div>
          <div className="dp-head-right">
            <StagePill stage={deal.stage} />
            {owner && <Avatar name={owner.name} color={owner.color} size={28} />}
            <button type="button" className="icon-btn ghost expand-arrow" onClick={toggleWide} aria-label={wide ? 'Collapse' : 'Expand'} title={wide ? 'Collapse' : 'Expand'} aria-pressed={wide}>
              <Icon name={wide ? 'arrow' : 'arrowLeft'} size={18} stroke={2.4} />
            </button>
            <button type="button" className="icon-btn ghost" onClick={closeDeal} aria-label="Close">
              <Icon name="x" size={18} />
            </button>
          </div>
        </header>

        {countedOn && (
          <p className="dp-note">
            <small>Same deal as {countedOn}</small>
            This card's amount is counted on {countedOn}, so it is not added to the totals or to anyone's sales again.
          </p>
        )}
        <div className="segmented small cfg-tabs" role="tablist">
          {(deal.project ? [tabsFor(deal)[0], ['project', 'Project'], ...tabsFor(deal).slice(1)] : tabsFor(deal)).map(([key, label]) => (
            <button key={key} role="tab" aria-selected={tab === key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>
              {label}
              {counts[key] > 0 && <span>{counts[key]}</span>}
            </button>
          ))}
        </div>

        {tab === 'project' && deal.project && <ProjectTab deal={deal} />}
        {tab === 'overview' && <Overview deal={deal} owner={owner} now={now} emails={counts.emails} ask={setConfirm} goTab={setTab} />}
        {tab === 'details' && <Details key={`${deal.id}:${deal.updatedAt}`} deal={deal} members={members} owner={owner} ask={setConfirm} />}
        {tab === 'activity' && <Activity deal={deal} emails={emails} now={now} />}
        {tab === 'emails' && <Emails deal={deal} emails={emails} now={now} />}
        {tab === 'attendees' && PACK.attendees && termsOf(pipelineOfStage(deal.stage)).attendees && <AttendeesTab deal={deal} />}
        {tab === 'documents' && <DocumentsTab deal={deal} />}
        {tab === 'calls' && <CallsTab deal={deal} now={now} />}
        {tab === 'notes' && <Notes deal={deal} now={now} />}

        {confirm && (
          <div className="dp-confirm-layer" onPointerDown={(e) => e.target === e.currentTarget && setConfirm(null)}>
            <div className="dp-confirm" role="alertdialog" aria-label={confirm.title}>
              <h4>{confirm.title}</h4>
              <p>{confirm.body}</p>
              <div className="dp-confirm-actions">
                <button type="button" className="btn light" autoFocus onClick={() => setConfirm(null)}>
                  Keep as is
                </button>
                <button
                  type="button"
                  className={`btn ${confirm.danger ? 'danger armed' : 'dark'}`}
                  onClick={() => {
                    const run = confirm.run
                    setConfirm(null)
                    run()
                  }}
                >
                  {confirm.confirm}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>,
    target,
  )
}

export default function DealPanel() {
  const id = useStore((s) => s.dealOpen)
  return id ? <Panel key={id} id={id} /> : null
}
