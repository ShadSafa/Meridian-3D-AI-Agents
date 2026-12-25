import { useState } from 'react'
import { DOC_SKILLS, addRemark, approveFile, createDocument, downloadAs, downloadVersion, hasDocSkill, removeFile, removeRemark, sendBack, teachDocSkill } from '../docs/documents'
import DocPreview from './DocPreview'
import { FORMATS, KINDS, kindFits } from '../docs/content'
import { timeAgo } from '../lib/stats'
import { useNow } from '../lib/useNow'
import { openDeal, setState, setTab, useStore } from '../store'
import { PACK } from '../pack'
import Icon from './Icon'
import Attachments from './Attachments'

const STATUS = { ready: ['Ready for your review', 'amber'], changes: ['Sent back', 'violet'], revising: ['Rep is revising…', 'violet'], approved: ['Approved', 'green'] }
const size = (n) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`)

export function FormatBadge({ format }) {
  return <span className={`fmt fmt-${format}`}>{format.toUpperCase()}</span>
}

// One document: download, remarks for the rep, send back, approve.
export function FileRow({ deal, file, showCard }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const now = useNow(30000)
  const rep = useStore((s) => s.members.find((m) => m.id === file.byId))
  const [label, tone] = STATUS[file.status] ?? STATUS.ready
  const openRemarks = (file.remarks ?? []).filter((r) => r.state === 'open')
  const busy = file.status === 'revising'
  const aiOffline = useStore((s) => s.ai.status !== 'online')
  const add = () => {
    addRemark(deal.id, file.id, text)
    setText('')
  }
  return (
    <li className={`df ${open ? 'open' : ''}`}>
      <div className="df-main">
        <FormatBadge format={file.format} />
        <div className="df-title">
          <b>{file.title}</b>
          <small>
            {showCard ? `${deal.company} · ` : ''}
            {KINDS[file.kind]?.label} · v{file.version} · {size(file.size)} · {rep?.name ?? 'Rep'} · {timeAgo(file.updatedAt, now)}
          </small>
        </div>
        <span className={`pill tone-${tone}`}>{label}</span>
        <button type="button" className="btn light" onClick={() => downloadVersion(deal.id, file.id)} disabled={busy}>
          <Icon name="download" size={15} />
          Download
        </button>
        {file.format === 'md' && (
          <button type="button" className="btn light" onClick={() => downloadAs(deal.id, file.id, 'docx')} disabled={busy} title="Makes a Word file from the text now">
            As Word
          </button>
        )}
        <button type="button" className="btn soft" onClick={() => setOpen(!open)} aria-expanded={open}>
          Review{openRemarks.length ? ` (${openRemarks.length})` : ''}
        </button>
      </div>
      {open && (
        <div className="df-review">
          {file.coachReview && (
            <div className={`df-coach ${file.coachReview.ok ? 'ok' : 'warn'}`}>
              <b>{PACK.coach.name}'s check</b>
              {file.coachReview.ok ? (
                file.coachReview.mode === 'rules' ? ' matches the company rules.' : ' found no problems, but the AI was not available to check the company rules.'
              ) : (
                <ul>
                  {file.coachReview.issues.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <DocPreview file={file} />
          <p className="hint">Read it here or download it, then then write what needs fixing or adding. {rep?.name ?? 'The rep'} will make a new version.</p>
          {aiOffline && (
            <p className="hint ai-hint">
              The AI model is not connected, so {rep?.name ?? 'the rep'} can only add the course outline from the catalogue. For any other change,{' '}
              <button type="button" className="df-link" onClick={() => { setState({ libraryOpen: false, libraryFolder: null }); setTab('settings') }}>
                set up the AI
              </button>
              .
            </p>
          )}
          {(file.remarks ?? []).length > 0 && (
            <ul className="df-remarks">
              {file.remarks.map((r) => (
                <li key={r.id} className={r.state}>
                  <span>{r.text}</span>
                  <small>
                    {r.state === 'open' ? 'Not sent yet' : r.state === 'sent' ? 'With the rep' : `Done in v${r.doneInVersion}`}
                    {r.state === 'open' && (
                      <button type="button" onClick={() => removeRemark(deal.id, file.id, r.id)}>
                        Remove
                      </button>
                    )}
                  </small>
                </li>
              ))}
            </ul>
          )}
          <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Add a slide on pricing options, and use the logo on the cover…" onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === 'Enter' && add()} />
          <div className="dp-actions">
            <button type="button" className="btn light" disabled={!text.trim()} onClick={add}>
              <Icon name="plus" size={15} />
              Add remark
            </button>
            <button type="button" className="btn dark" disabled={!openRemarks.length || busy} onClick={() => sendBack(deal.id, file.id)}>
              <Icon name="send" size={15} />
              Send back to {rep?.name ?? 'rep'}
            </button>
            <span className="grow" />
            {file.versions.length > 1 && (
              <select className="select" value="" onChange={(e) => e.target.value && downloadVersion(deal.id, file.id, Number(e.target.value))} aria-label="Older versions">
                <option value="">Older versions</option>
                {file.versions.slice(0, -1).map((v) => (
                  <option key={v.v} value={v.v}>
                    Version {v.v}
                  </option>
                ))}
              </select>
            )}
            <button type="button" className="btn light" disabled={file.status === 'approved' || busy} onClick={() => approveFile(deal.id, file.id)}>
              <Icon name="check" size={15} />
              Approve
            </button>
            <button type="button" className="btn light danger" onClick={() => window.confirm('Remove this document and all its versions?') && removeFile(deal.id, file.id)}>
              Delete
            </button>
          </div>
          {showCard && (
            <button type="button" className="df-link" onClick={() => openDeal(deal.id)}>
              Open the card for {deal.company}
            </button>
          )}
        </div>
      )}
    </li>
  )
}

// Ask the card's owner to write a new document.
export function NewDocument({ deal }) {
  const owner = useStore((s) => s.members.find((m) => m.id === deal.ownerId))
  const firstKind = Object.keys(KINDS).find((k) => !KINDS[k].hidden && kindFits(k, deal)) ?? 'proposal'
  const [kind, setKind] = useState(firstKind)
  const [format, setFormat] = useState(KINDS[firstKind].formats[0])
  const [busy, setBusy] = useState(false)
  const formats = KINDS[kind].formats
  const learns = owner && !hasDocSkill(owner, format)
  const pick = (k) => {
    setKind(k)
    if (!KINDS[k].formats.includes(format)) setFormat(KINDS[k].formats[0])
  }
  const go = async () => {
    if (!owner) return
    setBusy(true)
    if (learns) teachDocSkill(owner.id, format)
    await createDocument(deal.id, { kind, format, by: owner.id })
    setBusy(false)
  }
  return (
    <div className="df-new">
      <select className="select" value={kind} onChange={(e) => pick(e.target.value)} aria-label="Document type">
        {Object.entries(KINDS).filter(([k, v]) => !v.hidden && kindFits(k, deal)).map(([k, v]) => (
          <option key={k} value={k}>
            {v.label}
          </option>
        ))}
      </select>
      <select className="select" value={format} onChange={(e) => setFormat(e.target.value)} aria-label="File format">
        {formats.map((f) => (
          <option key={f} value={f}>
            {FORMATS[f]} (.{f})
          </option>
        ))}
      </select>
      <button type="button" className="btn dark" disabled={busy || !owner || owner.working} onClick={go}>
        <Icon name="file" size={15} />
        {busy ? 'Writing…' : `Ask ${owner?.name ?? 'the rep'} to write it`}
      </button>
      {learns && <small className="hint">{owner.name} will learn the “{DOC_SKILLS[format]}” skill first.</small>}
    </div>
  )
}

const PART_LABEL = { todo: 'Waiting', working: 'Making it', done: 'Done', failed: 'Failed', blocked: 'Nobody can make it' }

// A multi-skill job: who has which document, and how far it is.
function JobStatus({ job }) {
  const members = useStore((s) => s.members)
  if (!job) return null
  const done = job.parts.filter((p) => p.status === 'done').length
  return (
    <div className="job-status">
      <b>
        {PACK.head.name}'s job: {done} of {job.parts.length} documents {job.status === 'running' ? 'made so far' : job.status === 'done' ? 'ready, waiting for your approval' : 'could not be made'}
      </b>
      <ul>
        {job.parts.map((p) => (
          <li key={p.id} className={p.status}>
            <span>
              {p.label} ({p.format.toUpperCase()})
            </span>
            <span>{members.find((m) => m.id === p.assigneeId)?.name ?? 'Nobody'}</span>
            <small>{p.note || PART_LABEL[p.status]}</small>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function DocumentsTab({ deal }) {
  const files = deal.files ?? []
  const now = useNow(30000)
  return (
    <div className="dp-pane">
      <JobStatus job={deal.job} />
      <NewDocument deal={deal} />
      <Attachments deal={deal} now={now} />
      {files.length === 0 ? (
        <p className="dp-empty">No documents for this {`card`} yet. They are filed in the cabinet in the office.</p>
      ) : (
        <ul className="df-list">
          {[...files].reverse().map((f) => (
            <FileRow key={f.id} deal={deal} file={f} />
          ))}
        </ul>
      )}
    </div>
  )
}
