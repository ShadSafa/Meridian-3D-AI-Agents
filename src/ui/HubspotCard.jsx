import { useEffect, useState } from 'react'
import { addDeal } from '../crm'
import { defaultStageMap, planImport } from '../hubspot'
import { apiJson } from '../lib/http'
import { PACK } from '../pack'
import { toast, updateSettings, useStore } from '../store'
import { Card } from './bits'

const stamp = () => Date.now()

// Reads open deals from HubSpot and adds them to the pipeline after you have looked at them.
// Read only: nothing is changed in HubSpot, and nothing is imported twice.
export default function HubspotCard() {
  const members = useStore((s) => s.members)
  const deals = useStore((s) => s.deals)
  const saved = useStore((s) => s.settings.hubspot) ?? {}
  const [status, setStatus] = useState(null) // null = checking
  const [read, setRead] = useState(null) // { deals, stages, truncated, ownersNote }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    apiJson('GET', '/api/hubspot/status')
      .then((s) => live && setStatus(s))
      .catch(() => live && setStatus({ configured: false, offline: true }))
    return () => {
      live = false
    }
  }, [])

  const ownerId = saved.ownerId && members.some((m) => m.id === saved.ownerId) ? saved.ownerId : (members.find((m) => /partner|account|sales|client/i.test(m.role))?.id ?? members[0]?.id)
  const stageMap = read ? { ...defaultStageMap(read.stages, PACK.stages), ...(saved.stageMap ?? {}) } : {}
  const plan = read ? planImport({ deals: read.deals, existing: deals, stageMap, ownerId }) : null
  const openStages = read?.stages.filter((s) => s.kind === 'open') ?? []

  const load = async () => {
    setBusy(true)
    setError('')
    try {
      setRead(await apiJson('GET', '/api/hubspot/deals'))
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const run = () => {
    for (const d of plan.add) addDeal(d, 'import')
    updateSettings({ hubspot: { ...saved, ownerId, stageMap, lastImport: { at: stamp(), count: plan.add.length } } })
    toast({ tone: 'info', title: `Imported ${plan.add.length} from HubSpot`, body: 'They are in the first stages of your pipeline. Nothing was changed in HubSpot.' })
    setRead(null)
  }

  return (
    <Card>
      <div className="card-head">
        <div>
          <h3>HubSpot</h3>
          <p>Bring your open HubSpot deals into the pipeline. Read only: nothing is changed in HubSpot.</p>
        </div>
      </div>
      {status === null && <p className="hint">Checking…</p>}
      {status && !status.configured && (
        <p className="hint">
          {status.offline ? 'This server could not be reached.' : 'Not connected yet. On the server, add HUBSPOT_TOKEN to .env (a HubSpot private app token with read access to deals, contacts, companies and owners), then restart. Steps are in docs/HUBSPOT.md.'}
        </p>
      )}
      {status?.configured && status.ok === false && <p className="hint hs-error">{status.error}</p>}
      {status?.configured && status.ok && (
        <>
          <dl className="kv">
            <dt>Status</dt>
            <dd>Connected{saved.lastImport ? ` · last import ${new Date(saved.lastImport.at).toLocaleString()} (${saved.lastImport.count} deals)` : ''}</dd>
          </dl>
          {!read && (
            <button type="button" className="btn dark" disabled={busy} onClick={load}>
              {busy ? 'Reading…' : 'Read my HubSpot deals'}
            </button>
          )}
          {error && <p className="hint hs-error">{error}</p>}
          {read && plan && (
            <div className="hs-plan">
              <p>
                <b>{read.deals.length}</b> deals in HubSpot: <b>{plan.add.length}</b> would be added, {plan.already} already imported, {plan.closed} closed (not imported), {plan.unmapped} without a stage match.
                {read.truncated && ' Only the first 500 were read.'}
              </p>
              {read.ownersNote && <p className="hint">Owners could not be read ({read.ownersNote}). That is fine: deals go to the {PACK.terms.worker} below.</p>}
              <div className="hs-map">
                {openStages.map((s) => (
                  <label key={s.id}>
                    <span>{s.label}</span>
                    <select value={stageMap[s.id] ?? ''} onChange={(e) => updateSettings({ hubspot: { ...saved, stageMap: { ...stageMap, [s.id]: e.target.value } } })}>
                      {PACK.stages.filter((p) => p.kind === 'open').map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
                <label>
                  <span>Give them to</span>
                  <select value={ownerId} onChange={(e) => updateSettings({ hubspot: { ...saved, stageMap, ownerId: e.target.value } })}>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.role})
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {plan.add.length > 0 && (
                <ul className="hs-list">
                  {plan.add.slice(0, 8).map((d) => (
                    <li key={d.hubspotId}>
                      <b>{d.company}</b> · {d.title} · {d.value ? d.value.toLocaleString() : 'no amount'}
                    </li>
                  ))}
                  {plan.add.length > 8 && <li>… and {plan.add.length - 8} more</li>}
                </ul>
              )}
              <div className="add-course-actions">
                <button type="button" className="btn light sm" onClick={() => setRead(null)}>
                  Cancel
                </button>
                <button type="button" className="btn dark sm" disabled={!plan.add.length} onClick={run}>
                  Import {plan.add.length} deal{plan.add.length === 1 ? '' : 's'}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </Card>
  )
}
