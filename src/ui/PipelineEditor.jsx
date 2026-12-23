import { Fragment, useEffect, useMemo, useState } from 'react'
import { PIPELINES } from '../data/crm'
import { KINDS, kindFitsPipeline } from '../docs/content'
import { apiJson } from '../lib/http'
import { newStep, pipelinesOf, validate } from '../pipelineEdits'
import { PACK } from '../pack'
import { pipelineLog } from '../pipelineLoad'
import { toast, useStore } from '../store'
import PipelineWords from './PipelineWords'
import StepRules from './StepRules'

// Pipeline editor (phase 1): the steps of one pipeline, who can do each, its AI task, the documents it makes,
// the order, and adding or removing steps. Saved on the server and applied when the page reloads.
const kindsFor = (pid) => Object.entries(KINDS).filter(([k, v]) => !v.hidden && kindFitsPipeline(k, pid))
const clone = (x) => JSON.parse(JSON.stringify(x))

export default function PipelineEditor({ pipeline }) {
  const deals = useStore((s) => s.deals)
  const original = useMemo(() => pipelinesOf(PACK).find((p) => p.id === pipeline.id).def, [pipeline.id])
  const [def, setDef] = useState(() => clone(original))
  const [open, setOpen] = useState(null)
  const [busy, setBusy] = useState(false)
  const [problems, setProblems] = useState([])
  const [templates, setTemplates] = useState([])
  useEffect(() => {
    apiJson('GET', '/api/templates').then((r) => setTemplates(r.templates ?? [])).catch(() => {})
  }, [])
  const versions = pipelineLog.versions[pipeline.id] ?? []
  const dirty = JSON.stringify(def) !== JSON.stringify(original)
  const names = PACK.roster.map((m) => m.name)
  const roleOf = (n) => PACK.roster.find((m) => m.name === n)?.role ?? ''
  const cards = useMemo(() => {
    const c = {}
    for (const d of deals) c[d.stage] = (c[d.stage] ?? 0) + 1
    return c
  }, [deals])
  const otherIds = useMemo(() => new Set(PIPELINES.filter((p) => p.id !== pipeline.id).flatMap((p) => p.ids)), [pipeline.id])
  // Steps (here or in other pipelines) that hand cards to this step or wait on it.
  const refsTo = (id) => {
    const hits = (p, s) => [].concat(s.opens ?? []).some((o) => o.stage === id) || s.onParentWon === id || s.onParentLost === id
    const others = PIPELINES.filter((p) => p.id !== pipeline.id).flatMap((p) => p.stages.filter((s) => hits(p, s)).map((s) => `${p.name} → ${s.label}`))
    const own = def.stages.filter((s) => s.id !== id && hits(pipeline, s)).map((s) => `${def.name} → ${s.label}`)
    return [...others, ...own]
  }

  const patchStage = (id, patch) => setDef((d) => ({ ...d, stages: d.stages.map((s) => (s.id === id ? { ...s, ...patch } : s)) }))
  const patchJob = (id, patch) => setDef((d) => ({ ...d, stages: d.stages.map((s) => (s.id === id ? { ...s, job: { ...(s.job ?? {}), ...patch } } : s)) }))
  const setDocs = (id, list) => setDef((d) => ({ ...d, docs: { ...d.docs, [id]: list } }))
  const openSteps = def.stages.filter((s) => s.kind === 'open')
  const ends = def.stages.filter((s) => s.kind !== 'open')
  const setOpenSteps = (next) => setDef((d) => ({ ...d, stages: [...next, ...d.stages.filter((s) => s.kind !== 'open')] }))
  const move = (i, dir) => {
    const j = i + dir
    if (j < 0 || j >= openSteps.length) return
    const next = [...openSteps]
    ;[next[i], next[j]] = [next[j], next[i]]
    setOpenSteps(next)
  }
  const add = () => {
    const step = newStep('New step', new Set([...otherIds, ...def.stages.map((s) => s.id)]))
    setOpenSteps([...openSteps, step])
    setOpen(step.id)
  }
  const addClosed = () => {
    const taken = new Set([...otherIds, ...def.stages.map((x) => x.id)])
    const label = newStep('Closed', taken)
    setDef((d) => ({ ...d, stages: [...d.stages, { id: label.id, label: 'Closed (new reason)', tone: 'red', kind: 'lost', weight: 1 }] }))
    setOpen(label.id)
  }
  const remove = (s) => {
    const refs = refsTo(s.id)
    if (cards[s.id]) return toast({ tone: 'info', title: 'Cannot remove this step', body: `${cards[s.id]} card(s) are in "${s.label}". Move them first.` })
    if (refs.length) return toast({ tone: 'info', title: 'Cannot remove this step', body: `Another pipeline hands cards to it: ${refs.join(', ')}.` })
    if (s.kind === 'lost') setDef((d) => ({ ...d, stages: d.stages.filter((x) => x.id !== s.id) }))
    else setOpenSteps(openSteps.filter((x) => x.id !== s.id))
    setDef((d) => {
      const docs = { ...d.docs }
      delete docs[s.id]
      return { ...d, docs }
    })
  }
  const toggleWho = (s, n) => {
    const by = new Set(s.by ?? [])
    if (by.has(n)) by.delete(n)
    else by.add(n)
    patchStage(s.id, { by: [...by] })
  }

  const save = async () => {
    const found = validate(def, { names: new Set(names), otherIds, kinds: KINDS, cards, otherNames: PIPELINES.filter((p) => p.id !== pipeline.id).map((p) => p.name), before: original.stages.map((s) => s.id) })
    setProblems(found)
    if (found.length) return
    setBusy(true)
    try {
      await apiJson('PUT', '/api/pipelines', { id: pipeline.id, def })
      toast({ tone: 'info', title: 'Pipeline saved', body: 'Reloading so everyone works with the new steps.' })
      setTimeout(() => window.location.reload(), 900)
    } catch (err) {
      setBusy(false)
      setProblems([err.message])
    }
  }
  const reset = async () => {
    if (!window.confirm(`Put the original steps of "${pipeline.name}" back? Your edits to this pipeline are removed.`)) return
    setBusy(true)
    try {
      await apiJson('PUT', '/api/pipelines', { id: pipeline.id, def: null })
      window.location.reload()
    } catch (err) {
      setBusy(false)
      setProblems([err.message])
    }
  }
  const created = Boolean(pipeline.created)
  const handedTo = PIPELINES.filter((p) => p.id !== pipeline.id).flatMap((p) => p.stages.filter((s) => [].concat(s.opens ?? []).some((o) => pipeline.ids.includes(o.stage)) || pipeline.ids.includes(s.onParentWon) || pipeline.ids.includes(s.onParentLost)).map((s) => `${p.name} → ${s.label}`))
  const inUse = pipeline.ids.reduce((n, id) => n + (cards[id] ?? 0), 0)
  const remove_ = async () => {
    if (inUse) return toast({ tone: 'info', title: 'Cannot delete this pipeline', body: `${inUse} card(s) are still in it. Move or close them first.` })
    if (handedTo.length) return toast({ tone: 'info', title: 'Cannot delete this pipeline', body: `Other pipelines hand cards to it: ${handedTo.join(', ')}.` })
    if (!window.confirm(`Delete the pipeline "${pipeline.name}"? It has no cards. Its saved versions stay in the change log.`)) return
    setBusy(true)
    try {
      await apiJson('PUT', '/api/pipelines', { id: pipeline.id, def: null })
      window.location.reload()
    } catch (err) {
      setBusy(false)
      setProblems([err.message])
    }
  }
  const edited = pipelineLog.entries.some((e) => e.pipeline === pipeline.id && e.action === 'edit')
  const last = pipelineLog.entries.find((e) => e.pipeline === pipeline.id)

  // Called as a function (not used as a component) so typing in a step keeps its focus.
  const renderStep = ({ s, i }) => {
    const isOpen = open === s.id
    const fixed = s.kind !== 'open'
    const removable = !fixed || (s.kind === 'lost' && def.stages.filter((x) => x.kind === 'lost').length > 1)
    const docs = def.docs?.[s.id] ?? []
    return (
      <div className={`pe-step ${s.kind}${isOpen ? ' on' : ''}`}>
        <div className="pe-row">
          {!fixed && (
            <span className="pe-move">
              <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
                ↑
              </button>
              <button type="button" aria-label="Move down" disabled={i === openSteps.length - 1} onClick={() => move(i, 1)}>
                ↓
              </button>
            </span>
          )}
          <input className="pe-label" value={s.label} aria-label="Step name" onChange={(e) => patchStage(s.id, { label: e.target.value })} />
          <span className="pe-kind">{s.kind === 'won' ? 'Finished' : s.kind === 'lost' ? 'Closed' : `Step ${i + 1}`}</span>
          <span className="pe-sum">
            {(s.by?.length ? s.by : pipeline.team ?? []).join(', ') || 'anyone'} · {docs.length} document{docs.length === 1 ? '' : 's'}
            {cards[s.id] ? ` · ${cards[s.id]} card${cards[s.id] === 1 ? '' : 's'}` : ''}
          </span>
          <button type="button" className="btn ghost" onClick={() => setOpen(isOpen ? null : s.id)}>
            {isOpen ? 'Close' : 'Edit'}
          </button>
        </div>
        {isOpen && (
          <div className="pe-body">
            <h5>Who can do it</h5>
            <div className="pe-who">
              {names.map((n) => (
                <label key={n} className={`pe-chip${(s.by ?? []).includes(n) ? ' on' : ''}`} title={roleOf(n)}>
                  <input type="checkbox" checked={(s.by ?? []).includes(n)} onChange={() => toggleWho(s, n)} />
                  {n}
                </label>
              ))}
            </div>
            <small className="muted">Nobody ticked: anyone on the pipeline team. Several ticked: the least busy takes it.</small>
            {s.kind === 'open' && !s.waits && (
              <>
                <h5>AI task</h5>
                <label>
                  <span>Shown while it works</span>
                  <input value={s.job?.title ?? ''} onChange={(e) => patchJob(s.id, { title: e.target.value })} />
                </label>
                <label>
                  <span>Instruction to the AI (use {'{company}'}, {'{title}'}, {'{titleLower}'})</span>
                  <textarea rows={3} value={s.job?.prompt ?? ''} onChange={(e) => patchJob(s.id, { prompt: e.target.value })} />
                </label>
                <label>
                  <span>Sentence used when the AI is offline</span>
                  <input value={s.job?.fallback ?? ''} onChange={(e) => patchJob(s.id, { fallback: e.target.value })} />
                </label>
              </>
            )}
            <h5>Documents made at this step</h5>
            {docs.map((d, k) => (
              <div key={k} className="pe-doc">
                <select value={d.kind} onChange={(e) => setDocs(s.id, docs.map((x, n) => (n === k ? { ...x, kind: e.target.value, format: KINDS[e.target.value].formats[0] } : x)))}>
                  {kindsFor(pipeline.id).map(([key, v]) => (
                    <option key={key} value={key}>
                      {v.label}
                    </option>
                  ))}
                </select>
                <select value={d.format} onChange={(e) => setDocs(s.id, docs.map((x, n) => (n === k ? { ...x, format: e.target.value, template: undefined } : x)))}>
                  {(KINDS[d.kind]?.formats ?? []).map((f) => (
                    <option key={f} value={f}>
                      {f.toUpperCase()}
                    </option>
                  ))}
                </select>
                {['pptx', 'docx'].includes(d.format) && (
                  <select aria-label="Template" value={d.template ?? ''} onChange={(e) => setDocs(s.id, docs.map((x, n) => (n === k ? { ...x, template: e.target.value || undefined } : x)))}>
                    <option value="">Template: the one set for this document type, or the app layout</option>
                    {templates.filter((t) => t.type === d.format).map((t) => (
                      <option key={t.name} value={t.name}>
                        Template: {t.name}
                      </option>
                    ))}
                  </select>
                )}
                <label className="pe-gate">
                  <input type="checkbox" checked={d.gate !== false} onChange={(e) => setDocs(s.id, docs.map((x, n) => (n === k ? { ...x, gate: e.target.checked } : x)))} />
                  Wait for my approval
                </label>
                <button type="button" className="btn ghost" onClick={() => setDocs(s.id, docs.filter((_, n) => n !== k))}>
                  Remove
                </button>
              </div>
            ))}
            <button type="button" className="btn ghost" onClick={() => setDocs(s.id, [...docs, { kind: kindsFor(pipeline.id)[0][0], format: kindsFor(pipeline.id)[0][1].formats[0], gate: true }])}>
              Add a document
            </button>
            <StepRules step={s} ownPipelineId={pipeline.id} ownStages={def.stages} names={names} patch={(change) => patchStage(s.id, change)} />
            <h5>Timing</h5>
            <div className="pe-rule-row">
              <label>
                <span>Target time for this step (for example 2 to 4 business days)</span>
                <input value={s.sla ?? ''} onChange={(e) => patchStage(s.id, { sla: e.target.value || undefined })} />
              </label>
              <label>
                <span>Forecast weight (%)</span>
                <input type="number" min="0" max="100" value={s.forecast ?? ''} onChange={(e) => patchStage(s.id, { forecast: e.target.value === '' ? undefined : Number(e.target.value) })} />
              </label>
            </div>
            {removable && (
              <div className="pe-danger">
                <button type="button" className="btn ghost" onClick={() => remove(s)}>
                  Remove this step
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="pe">
      <p className="pmap-note">
        Edit the steps of <b>{pipeline.name}</b>. Changes are saved for everyone and the page reloads. Cards keep their place when you rename a step; a step with cards in it cannot be removed.
        {last ? ` Last change: ${last.action === 'reset' ? 'reset' : 'edit'} by ${last.by}, ${new Date(last.at).toLocaleString()}.` : ''}
      </p>
      <div className="form-grid">
        <label>
          <span>Pipeline name</span>
          <input value={def.name} onChange={(e) => setDef({ ...def, name: e.target.value })} />
        </label>
        <label>
          <span>Lead and approver</span>
          <select value={def.lead} onChange={(e) => setDef({ ...def, lead: e.target.value })}>
            {[...new Set([PACK.head.name, def.lead, ...names].filter(Boolean))].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label className="span-2">
          <span>Description</span>
          <textarea rows={3} value={def.about} onChange={(e) => setDef({ ...def, about: e.target.value })} />
        </label>
      </div>
      <label className="pe-gate">
        <input type="checkbox" checked={def.sales === true} onChange={(e) => setDef({ ...def, sales: e.target.checked || undefined })} />
        Counts toward the sales totals: finishing a card credits its owner and shows in the reports and on the wall
      </label>
      <PipelineWords terms={def.terms} onChange={(terms) => setDef({ ...def, terms })} />
      <h5 className="pe-h">Pipeline team</h5>
      <div className="pe-who">
        {names.map((n) => (
          <label key={n} className={`pe-chip${def.team.includes(n) ? ' on' : ''}`} title={roleOf(n)}>
            <input type="checkbox" checked={def.team.includes(n)} onChange={() => setDef({ ...def, team: def.team.includes(n) ? def.team.filter((x) => x !== n) : [...def.team, n] })} />
            {n}
          </label>
        ))}
      </div>
      <h5 className="pe-h">Steps</h5>
      {openSteps.map((s, i) => (
        <Fragment key={s.id}>{renderStep({ s, i })}</Fragment>
      ))}
      <button type="button" className="btn light" onClick={add}>
        + Add a step
      </button>
      {ends.map((s) => (
        <Fragment key={s.id}>{renderStep({ s, i: def.stages.indexOf(s) })}</Fragment>
      ))}
      <button type="button" className="btn light" onClick={addClosed}>
        + Add another way to close (declined, cancelled, on hold…)
      </button>
      {problems.length > 0 && (
        <ul className="pe-problems" role="alert">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {versions.length > 0 && (
        <label className="pe-versions">
          <span>Earlier saved versions (kept for the last {versions.length}). Pick one to load it, then save to use it.</span>
          <select
            value=""
            onChange={(e) => {
              const v = versions[Number(e.target.value)]
              if (v) setDef(clone(v.def))
            }}
          >
            <option value="">Load an earlier version…</option>
            {versions.map((v, i) => (
              <option key={v.at} value={i}>
                {new Date(v.at).toLocaleString()} · {v.by} · {v.def.stages.length} steps
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="pe-actions">
        <button type="button" className="btn dark" disabled={!dirty || busy} onClick={save}>
          {busy ? 'Saving…' : 'Save changes'}
        </button>
        <button type="button" className="btn ghost" disabled={!dirty || busy} onClick={() => setDef(clone(original))}>
          Discard changes
        </button>
        {created && (
          <button type="button" className="btn ghost" disabled={busy} onClick={remove_}>
            Delete this pipeline
          </button>
        )}
        {edited && !created && (
          <button type="button" className="btn ghost" disabled={busy} onClick={reset}>
            Reset to the original (as shipped)
          </button>
        )}
      </div>
    </div>
  )
}
