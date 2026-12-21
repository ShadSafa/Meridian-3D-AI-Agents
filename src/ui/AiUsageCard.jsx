import { useEffect, useState } from 'react'
import { apiJson } from '../lib/http'
import { PACK } from '../pack'
import { toast } from '../store'
import { Card } from './bits'
import { Choice } from './controls'

// Costs are estimates in US dollars from server/prices.json.
const usd = (n) => `$${n < 1 ? n.toFixed(n < 0.1 ? 4 : 3) : n.toFixed(2)}`
const tokens = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(n))
const AGENT = { rep: 'Reps', hady: PACK.head.name, coach: PACK.coach.name, other: 'Other' }
const JOB = { deal: 'Deal work', email: 'Emails', coach: 'Coaching', chat: 'Chat', document: 'Documents', other: 'Other' }

function Tile({ label, row }) {
  return (
    <div className="usage-tile">
      <small>{label}</small>
      <b>{usd(row.cost)}</b>
      <span>
        {row.calls.toLocaleString()} calls · {tokens(row.input + row.output)} tokens
      </span>
    </div>
  )
}

function Breakdown({ title, rows, label }) {
  const max = Math.max(...rows.map((r) => r.cost || r.calls), 0.0001)
  return (
    <div className="usage-break">
      <h4>{title}</h4>
      {rows.length === 0 && <p className="hint">Nothing yet this month.</p>}
      {rows.map((r) => (
        <div key={r.name} className="usage-row">
          <span className="usage-name">{label?.[r.name] ?? r.name}</span>
          <span className="meter">
            <i style={{ width: `${Math.max(3, ((r.cost || r.calls) / max) * 100)}%` }} />
          </span>
          <span className="usage-val">
            {usd(r.cost)} <small>{r.calls} calls</small>
          </span>
        </div>
      ))}
    </div>
  )
}

const when = (t) => {
  const d = new Date(t)
  const day = d.toDateString() === new Date().toDateString() ? 'Today' : d.toLocaleDateString([], { day: 'numeric', month: 'short' })
  return (
    <>
      {day}
      <br />
      {d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
    </>
  )
}
const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`

// Every AI call the server made, newest first: when, who, which task, what activity and the estimated cost.
function CallLog({ onClose }) {
  const [calls, setCalls] = useState(null)
  const [error, setError] = useState('')
  const [limit, setLimit] = useState(200)
  useEffect(() => {
    let live = true
    const tick = () =>
      apiJson('GET', `/api/usage/log?limit=${limit}`)
        .then((d) => live && (setCalls(d.calls), setError('')))
        .catch((err) => live && setError(err.message))
    tick()
    const id = setInterval(tick, 10000)
    return () => {
      live = false
      clearInterval(id)
    }
  }, [limit])

  const download = () => {
    const rows = [['When', 'Who', 'Task', 'Activity', 'Model', 'Input tokens', 'Output tokens', 'Cost (USD)', 'Result'], ...calls.map((c) => [new Date(c.at).toISOString(), c.who || c.agent, c.task, c.activity, c.model, c.input, c.output, c.cost == null ? '' : c.cost.toFixed(6), c.failed ? `Failed: ${c.error}` : 'OK'])]
    const url = URL.createObjectURL(new Blob([rows.map((r) => r.map(csvCell).join(',')).join('\n')], { type: 'text/csv' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: 'ai-call-log.csv' })
    a.click()
    URL.revokeObjectURL(url)
  }
  const total = (calls ?? []).reduce((t, c) => t + (c.cost ?? 0), 0)

  return (
    <div className="call-log">
      <div className="call-log-head">
        <div>
          <h4>AI call log</h4>
          <p className="hint">{calls ? `${calls.length} latest calls, ${usd(total)} in total (estimates). Updates every 10 seconds.` : error ? `Could not load the log: ${error}` : 'Loading…'}</p>
        </div>
        <div className="call-log-actions">
          {calls && calls.length >= limit && (
            <button className="btn soft" onClick={() => setLimit((n) => Math.min(3000, n * 3))}>
              Show more
            </button>
          )}
          <button className="btn soft" disabled={!calls?.length} onClick={download}>
            Download CSV
          </button>
          <button className="btn soft" onClick={onClose}>
            Hide
          </button>
        </div>
      </div>
      {calls?.length === 0 && <p className="hint">No AI calls recorded yet. New calls appear here as they happen.</p>}
      {calls?.length > 0 && (
        <div className="call-log-scroll">
          <table className="table call-log-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Who</th>
                <th>Task</th>
                <th>Activity</th>
                <th className="num">Cost</th>
              </tr>
            </thead>
            <tbody>
              {calls.map((c, i) => (
                <tr key={`${c.at}-${i}`} className={c.failed ? 'failed' : ''} title={`${c.model} · ${c.input} in / ${c.output} out tokens${c.searches ? ` · ${c.searches} web searches` : ''}${c.failed ? ` · Failed: ${c.error}` : ''}`}>
                  <td className="nowrap">{when(c.at)}</td>
                  <td>{c.who || AGENT[c.agent] || c.agent}</td>
                  <td>{c.task || <span className="hint">Not tied to a card</span>}</td>
                  <td>
                    {c.failed ? `${c.activity || JOB[c.job] || c.job} (failed)` : c.activity || JOB[c.job] || c.job}
                    <small className="cl-sub">
                      {JOB[c.job] ?? c.job} · {c.model}
                      {c.failed && c.error ? ` · ${c.error}` : ''}
                    </small>
                  </td>
                  <td className="num nowrap">
                    {c.cost == null ? (c.failed ? '$0' : 'no price') : usd(c.cost)}
                    <small className="cl-sub">
                      {tokens(c.input)} in · {tokens(c.output)} out{c.searches ? ` · ${c.searches} web` : ''}
                    </small>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export default function AiUsageCard() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [monthly, setMonthly] = useState('')
  const [atLimit, setAtLimit] = useState('warn')
  const [busy, setBusy] = useState(false)
  const [showLog, setShowLog] = useState(false)

  const apply = (d) => {
    setData(d)
    setMonthly(d.budget.monthly ? String(d.budget.monthly) : '')
    setAtLimit(d.budget.atLimit)
  }
  // Refresh while the card is open (the budget fields only follow the first load).
  useEffect(() => {
    let live = true
    let first = true
    const tick = () =>
      apiJson('GET', '/api/usage')
        .then((d) => {
          if (!live) return
          if (first) apply(d)
          else setData(d)
          first = false
          setError('')
        })
        .catch((err) => live && setError(err.message))
    tick()
    const id = setInterval(tick, 20000)
    return () => {
      live = false
      clearInterval(id)
    }
  }, [])

  const saveBudget = async () => {
    setBusy(true)
    try {
      apply(await apiJson('PUT', '/api/usage/budget', { monthly: monthly === '' ? 0 : Number(monthly), atLimit }))
      toast({ tone: 'info', title: 'AI budget saved', body: Number(monthly) > 0 ? `${usd(Number(monthly))} a month.` : 'No monthly budget.' })
    } catch (err) {
      toast({ tone: 'info', title: 'AI budget', body: err.message })
    } finally {
      setBusy(false)
    }
  }

  if (!data)
    return (
      <Card>
        <div className="card-head">
          <div>
            <h3>AI usage and budget</h3>
            <p>{error ? `Could not load the usage: ${error}` : 'Loading…'}</p>
          </div>
        </div>
      </Card>
    )

  const b = data.budget
  const pct = Math.round(b.pct * 100)
  const dayMax = Math.max(...data.days.map((d) => d.cost), 0.0001)
  const dirty = Number(monthly || 0) !== b.monthly || atLimit !== b.atLimit
  const note =
    b.state === 'stopped'
      ? 'The budget is used up. AI calls are paused and the built-in assistant answers.'
      : b.state === 'over'
        ? 'The budget is used up. AI calls continue, as you chose.'
        : b.state === 'warn'
          ? 'At 80% of this month’s budget or more.'
          : ''

  return (
    <Card className="usage-card">
      <div className="card-head">
        <div>
          <h3>AI usage and budget</h3>
          <p>What the AI has cost since this server started counting. All amounts are estimates in US dollars.</p>
        </div>
      </div>

      <div className="usage-tiles">
        <Tile label="Today" row={data.today} />
        <Tile label="This month" row={data.month} />
        <Tile label="All time" row={data.all} />
      </div>

      <div className={`usage-budget ${b.state}`}>
        <div className="usage-budget-top">
          <b>Monthly budget</b>
          {b.monthly > 0 ? (
            <span>
              {usd(b.spent)} of {usd(b.monthly)} used ({pct}%)
            </span>
          ) : (
            <span>No budget set. {usd(b.spent)} spent this month.</span>
          )}
        </div>
        {b.monthly > 0 && (
          <span className="meter big">
            <i style={{ width: `${Math.min(100, pct)}%` }} />
          </span>
        )}
        {note && <p className="usage-alert">{note}</p>}
        {b.projected > 0 && (
          <p className="hint">
            At this pace the month ends near {usd(b.projected)}
            {b.monthly > 0 && b.projected > b.monthly ? `, which is over the budget` : ''} (estimate).
          </p>
        )}
        <div className="usage-form">
          <label className="field">
            <span>Budget per month (USD, empty for none)</span>
            <input type="number" min="0" step="1" value={monthly} onChange={(e) => setMonthly(e.target.value)} placeholder="e.g. 50" disabled={!data.canEdit} />
          </label>
          <div className="field">
            <span>At 100%</span>
            <Choice
              options={[
                ['warn', 'Keep going and warn'],
                ['stop', 'Stop AI calls'],
              ]}
              value={atLimit}
              onChange={(v) => data.canEdit && setAtLimit(v)}
            />
          </div>
          <button className="btn dark" disabled={busy || !dirty || !data.canEdit} onClick={saveBudget}>
            Save budget
          </button>
        </div>
        <p className="hint">
          You are warned at 80%. “Stop AI calls” makes {PACK.head.name}, the team and {PACK.coach.name} use their built-in text until the budget is raised or the month ends.
          {!data.canEdit && ' Only an admin can change the budget.'}
        </p>
      </div>

      <div className="usage-days" aria-label="Spend over the last 14 days">
        {data.days.map((d) => (
          <span key={d.day} className="usage-day" title={`${d.day}: ${usd(d.cost)}, ${d.calls} calls`}>
            <i style={{ height: `${Math.max(d.cost ? 6 : 2, (d.cost / dayMax) * 100)}%` }} />
            <small>{d.day.slice(8)}</small>
          </span>
        ))}
      </div>

      <div className="usage-log-bar">
        <button className="btn dark" onClick={() => setShowLog((v) => !v)}>
          {showLog ? 'Hide the AI call log' : 'Show the AI call log'}
        </button>
        <span className="hint">When, who, which task, what activity and what each call cost.</span>
      </div>
      {showLog && <CallLog onClose={() => setShowLog(false)} />}

      <div className="usage-breaks">
        <Breakdown title="By agent, this month" rows={data.byAgent} label={AGENT} />
        <Breakdown title="By job, this month" rows={data.byJob} label={JOB} />
        <Breakdown title="Busiest agents, this month" rows={data.byWho} />
      </div>

      <p className="hint usage-foot">
        {data.failed.count > 0 ? (
          <>
            {data.failed.count} failed call{data.failed.count === 1 ? '' : 's'}
            {data.failed.last ? `. Latest: ${data.failed.last.message} (${new Date(data.failed.last.at).toLocaleString()})` : ''}.{' '}
          </>
        ) : (
          'No failed calls. '
        )}
        {data.blocked > 0 && `${data.blocked} call${data.blocked === 1 ? ' was' : 's were'} skipped because of the budget. `}
        {data.month.unpriced > 0 && `${data.month.unpriced} call${data.month.unpriced === 1 ? ' has' : 's have'} no price in server/prices.json, so their cost is not counted. `}
        This app counts only its own calls, so also set a hard monthly spend limit in the Anthropic Console.
      </p>
    </Card>
  )
}
