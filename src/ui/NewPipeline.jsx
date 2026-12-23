import { useState } from 'react'
import { PIPELINES } from '../data/crm'
import { apiJson } from '../lib/http'
import { newPipelineId, pipelinesOf, startPipeline, validate } from '../pipelineEdits'
import { KINDS } from '../docs/content'
import { PACK } from '../pack'

// "+ New pipeline": a name, and either a blank pipeline or a copy of an existing one to change.
export default function NewPipeline() {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [from, setFrom] = useState('')
  const [busy, setBusy] = useState(false)
  const [problems, setProblems] = useState([])
  const head = PACK.roster.find((m) => m.name === PACK.head?.name)?.name ?? PACK.head?.name ?? PACK.roster[0]?.name ?? ''
  const create = async () => {
    const taken = PIPELINES.flatMap((p) => p.ids)
    const src = from ? pipelinesOf(PACK).find((p) => p.id === from)?.def : null
    const def = startPipeline(name, src, taken, head)
    if (src) def.lead = src.lead || head
    const id = newPipelineId(name, new Set(PIPELINES.map((p) => p.id)))
    const found = validate(def, { names: new Set(PACK.roster.map((m) => m.name)), otherIds: new Set(taken), kinds: KINDS, cards: {}, otherNames: PIPELINES.map((p) => p.name), before: [] })
    setProblems(found)
    if (found.length) return
    setBusy(true)
    try {
      await apiJson('PUT', '/api/pipelines', { id, def })
      sessionStorage.setItem('mhq.openPipeline', id)
      window.location.reload()
    } catch (err) {
      setBusy(false)
      setProblems([err.message])
    }
  }
  return (
    <>
      <button type="button" className="pipe-tab pipe-new" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        + New pipeline
      </button>
      {open && (
        <div className="pe-new" role="group" aria-label="New pipeline">
          <label>
            <span>Pipeline name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="For example Partnerships" autoFocus />
          </label>
          <label>
            <span>Start from</span>
            <select value={from} onChange={(e) => setFrom(e.target.value)}>
              <option value="">A blank pipeline (one step, done, closed)</option>
              {PIPELINES.map((p) => (
                <option key={p.id} value={p.id}>
                  A copy of {p.name}
                </option>
              ))}
            </select>
          </label>
          {problems.length > 0 && (
            <ul className="pe-problems">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
          <div className="pe-actions">
            <button type="button" className="btn dark" disabled={busy || !name.trim()} onClick={create}>
              {busy ? 'Creating…' : 'Create pipeline'}
            </button>
            <button type="button" className="btn ghost" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </>
  )
}
