import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { PACK } from '../pack'
import { fmtDate, timeAgo } from '../lib/stats'
import { openDeal, selectMember, setState, useStore } from '../store'
import { useNow } from '../lib/useNow'
import { Avatar } from './bits'

// Everything the coach has said, from every rep's log, newest first: when, to whom, about which card, what he said,
// and (opened with "Why") the facts it rested on and anything else he noticed.
export default function CoachRemarks() {
  const open = useStore((s) => s.coachRemarksOpen)
  const members = useStore((s) => s.members)
  const deals = useStore((s) => s.deals)
  const [newest, setNewest] = useState(true)
  const [q, setQ] = useState('')
  const now = useNow(30000)
  const close = () => setState({ coachRemarksOpen: false })

  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const rows = useMemo(() => {
    const out = []
    for (const m of members) {
      for (const e of m.coachLog ?? []) {
        if (e.kind !== 'tip') continue
        const pairing = (m.coachLog ?? []).find((x) => x.kind === 'pairing' && x.at === e.at)
        const deal = deals.find((d) => d.id === e.dealId)
        out.push({ ...e, rep: m, deal, company: deal?.company ?? e.company, pairing: pairing?.text })
      }
    }
    const query = q.trim().toLowerCase()
    return out
      .filter((r) => !query || [r.rep.name, r.dealId, r.company, r.text, r.why].some((v) => String(v ?? '').toLowerCase().includes(query)))
      .sort((a, b) => (newest ? b.at - a.at : a.at - b.at))
  }, [members, deals, newest, q])

  if (!open) return null
  return createPortal(
    <div className="modal-layer" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal tpl-modal coach-modal" role="dialog" aria-modal="true" aria-label={`${PACK.coach.name}'s remarks`}>
        <header>
          <div>
            <h3>{PACK.coach.name}'s remarks</h3>
            <p>Everything {PACK.coach.name} has told the team, with the card it was about and the reason.</p>
          </div>
          <div className="head-actions">
            <label className="search-field sm">
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" />
            </label>
            <button className="btn light" onClick={close}>
              Close
            </button>
          </div>
        </header>
        {rows.length === 0 ? (
          <p className="muted" style={{ padding: '18px 4px' }}>
            {PACK.coach.name} has not coached anyone yet. Right-click a {PACK.terms.worker} and choose “Coach with {PACK.coach.name}”.
          </p>
        ) : (
          <div className="coach-list">
            <table className="table">
              <thead>
                <tr>
                  <th>
                    <button type="button" className="th-sort" onClick={() => setNewest((v) => !v)}>
                      When <span className="th-arrow">{newest ? '▼' : '▲'}</span>
                    </button>
                  </th>
                  <th>{cap(PACK.terms.worker)}</th>
                  <th>{cap(PACK.terms.item)}</th>
                  <th>What {PACK.coach.name} said</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={`${r.rep.id}-${r.at}`}>
                    <td className="muted when">
                      {fmtDate(r.at)}
                      <small>{timeAgo(r.at, now)}</small>
                    </td>
                    <td>
                      <button type="button" className="owner-cell link-cell" onClick={() => (close(), selectMember(r.rep.id))}>
                        <Avatar name={r.rep.name} color={r.rep.color} size={24} />
                        {r.rep.name}
                      </button>
                    </td>
                    <td>
                      {r.dealId ? (
                        <button type="button" className="link-cell" onClick={() => (close(), openDeal(r.dealId))} title="Open this card">
                          <b className="job-no">{r.dealId}</b>
                          <small>{r.company ?? ''}</small>
                        </button>
                      ) : (
                        <span className="muted">General advice</span>
                      )}
                    </td>
                    <td className="said">
                      <q>{r.text}</q>
                      {(r.why || r.pairing || r.more?.length > 0) && (
                        <details>
                          <summary>Why {PACK.coach.name} said this</summary>
                          {r.why && (
                            <p>
                              <b>What {PACK.coach.name} saw:</b> {r.why}
                            </p>
                          )}
                          {r.more?.length > 0 && (
                            <div>
                              <b>Also on {r.rep.name}'s cards:</b>
                              <ul>
                                {r.more.map((t) => (
                                  <li key={t}>{t}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {r.pairing && (
                            <p>
                              <b>Skills pairing:</b> {r.pairing}
                            </p>
                          )}
                          <small>{r.auto ? `A round of ${PACK.coach.name}'s own` : `Asked for by hand`}</small>
                        </details>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}

const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1)
