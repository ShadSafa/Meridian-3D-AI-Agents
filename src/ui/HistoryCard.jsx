import { useCallback, useEffect, useState } from 'react'
import { apiJson } from '../lib/http'
import { timeAgo } from '../lib/stats'
import { useNow } from '../lib/useNow'
import { toast } from '../store'
import { Card } from './bits'

const kb = (n) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

// Every saved version of the shared data, so a bad change can be rolled back. Admins only.
export default function HistoryCard() {
  const [info, setInfo] = useState(null)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const now = useNow(30000)
  const load = useCallback(
    () =>
      apiJson('GET', '/api/workspace/revisions')
        .then((d) => (setInfo(d), setError('')))
        .catch((e) => setError(e.message)),
    [],
  )
  useEffect(() => {
    load()
    const t = setInterval(load, 20000)
    return () => clearInterval(t)
  }, [load])

  const act = async (fn, done) => {
    setBusy(true)
    try {
      await fn()
      toast({ tone: 'info', title: 'History', body: done })
      await load()
    } catch (e) {
      toast({ tone: 'error', title: 'History', body: e.message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <div className="card-head">
        <div>
          <h3>Data history</h3>
          <p>Every saved version of the team, cards and settings is kept, so you can go back. Recent versions are all kept, older ones are thinned out to one per hour, then one per day for 90 days. Named restore points are kept for ever.</p>
        </div>
      </div>
      {error && <p className="hint">{error}</p>}
      {info && info.storage !== 'sqlite' && <p className="hint">History needs the server's built-in database, which this server does not have. Data is stored in a single file without history.</p>}
      {info?.storage === 'sqlite' && (
        <>
          <form
            className="history-save"
            onSubmit={(e) => {
              e.preventDefault()
              act(() => apiJson('POST', '/api/workspace/snapshot', { note }).then(() => setNote('')), 'Restore point saved.')
            }}
          >
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Name this moment, e.g. Before importing clients" maxLength={80} />
            <button className="btn dark sm" disabled={busy}>
              Save a restore point
            </button>
          </form>
          <ul className="history-list">
            {info.revisions.slice(0, 40).map((r) => (
              <li key={r.rev} className={r.rev === info.current ? 'current' : ''}>
                <span className="grow">
                  <b>{r.note || `Saved by ${r.by || 'someone'}`}</b>
                  <small>
                    {new Date(r.at).toLocaleString()} · {timeAgo(r.at, now)} · {r.deals} cards, {r.members} reps · {kb(r.bytes)}
                    {r.note ? ` · by ${r.by || 'someone'}` : ''}
                  </small>
                </span>
                {r.rev === info.current ? (
                  <span className="pill">Current</span>
                ) : (
                  <button
                    className="btn light sm"
                    disabled={busy}
                    onClick={() => window.confirm(`Go back to the version saved ${new Date(r.at).toLocaleString()}? Everything saved since then is replaced for everyone. The version you leave stays in the list, so you can come back.`) && act(() => apiJson('POST', '/api/workspace/restore', { rev: r.rev }), 'Restored. Everyone now sees that version.')}
                  >
                    Restore
                  </button>
                )}
                <a className="btn light sm" href={`/api/workspace/revisions/${r.rev}`}>
                  Download
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  )
}
