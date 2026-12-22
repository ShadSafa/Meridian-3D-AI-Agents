import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { STAGE_TONE } from '../data/crm'
import { needsReview } from '../docs/documents'
import { usePortalTarget } from '../lib/usePortalTarget'
import { PACK } from '../pack'
import { setState, useStore } from '../store'
import { FileRow, FormatBadge, NewDocument } from './DocFiles'
import EditModal from './EditModal'
import Icon from './Icon'
import { libraryFiles, loadCourses } from '../library'

const PER_SHELF = 4
const close = () => setState({ libraryOpen: false, libraryFolder: null })

function Folder({ deal, onOpen }) {
  const files = deal.files
  const waiting = files.filter(needsReview).length
  const approved = files.filter((f) => f.status === 'approved').length
  const formats = [...new Set(files.map((f) => f.format))]
  return (
    <button type="button" className={`folder tone-${STAGE_TONE[deal.stage] ?? 'gray'}`} onClick={onOpen} aria-label={`${deal.company}, ${files.length} documents`}>
      <span className="folder-tab">{deal.id}</span>
      <span className="folder-body">
        <b>{deal.company}</b>
        <small>{deal.title}</small>
        <span className="folder-foot">
          {formats.map((f) => (
            <FormatBadge key={f} format={f} />
          ))}
          <em>{files.length}</em>
        </span>
      </span>
      {approved > 0 && (
        <span className={`folder-tick${approved === files.length ? '' : ' part'}`} title={approved === files.length ? 'All documents approved' : `${approved} of ${files.length} documents approved`}>
          <Icon name="check" size={12} stroke={3} />
        </span>
      )}
      {waiting > 0 && <i className="folder-flag" title={`${waiting} waiting for your review`} />}
    </button>
  )
}

// Reference material shared by the whole company (client.config.json: library.files),
// such as the training catalogue the reps take course outlines from.
const lines = (t) => String(t).split('\n').map((l) => l.replace(/^[\s•\-–*\d.]+/, '').trim()).filter(Boolean)

// Adds a course to the company's list, next to the catalogue ones (saved with the shared settings).
function AddCourse({ onDone }) {
  const [f, setF] = useState({ title: '', category: '', days: '', hours: '', introduction: '', objectives: '', outlines: '' })
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const submit = (e) => {
    e.preventDefault()
    const course = { id: `X${Date.now().toString(36)}`, title: f.title.trim(), category: f.category.trim(), days: Number(f.days) || undefined, hours: Number(f.hours) || undefined, introduction: f.introduction.trim(), objectives: lines(f.objectives), outlines: lines(f.outlines) }
    setState((s) => ({ settings: { ...s.settings, customCourses: [...(s.settings.customCourses ?? []), course] } }))
    onDone()
  }
  return (
    <form className="add-course" onSubmit={submit}>
      <div className="form-grid">
        <label className="span-2">
          <span>Course title</span>
          <input autoFocus value={f.title} onChange={set('title')} />
        </label>
        <label>
          <span>Category</span>
          <input value={f.category} onChange={set('category')} placeholder="e.g. Soft Skills" />
        </label>
        <label>
          <span>Days · hours</span>
          <span className="pair">
            <input type="number" min="0" step="0.5" value={f.days} onChange={set('days')} placeholder="days" />
            <input type="number" min="0" value={f.hours} onChange={set('hours')} placeholder="hours" />
          </span>
        </label>
        <label className="span-2">
          <span>Introduction</span>
          <textarea rows={3} value={f.introduction} onChange={set('introduction')} />
        </label>
        <label>
          <span>Objectives (one per line)</span>
          <textarea rows={5} value={f.objectives} onChange={set('objectives')} />
        </label>
        <label>
          <span>Outline (one topic per line)</span>
          <textarea rows={5} value={f.outlines} onChange={set('outlines')} />
        </label>
      </div>
      <div className="add-course-actions">
        <button type="button" className="btn light sm" onClick={onDone}>
          Cancel
        </button>
        <button type="submit" className="btn dark sm" disabled={!f.title.trim()}>
          Add course
        </button>
      </div>
    </form>
  )
}

function CompanyLibrary() {
  const files = libraryFiles()
  const custom = useStore((s) => s.settings.customCourses)
  const [courses, setCourses] = useState(null)
  const [adding, setAdding] = useState(false)
  useEffect(() => {
    loadCourses().then(setCourses)
  }, [])
  const total = (courses?.length ?? 0) + (custom?.length ?? 0)
  return (
    <div className="company-lib">
      <b>Company library</b>
      <span className="hint">Shared with every rep{total ? ` · ${total} courses with objectives and outlines to choose from when creating a card` : ''}</span>
      {total > 0 && (
        <button type="button" className="btn light sm add-course-btn" onClick={() => setAdding(true)}>
          Add a course
        </button>
      )}
      {adding && (
        <EditModal title="Add a course" subtitle="Added to the company library, next to the catalogue courses. Shared with every rep." onClose={() => setAdding(false)} wide>
          <AddCourse onDone={() => setAdding(false)} />
        </EditModal>
      )}
      <ul>
        {files.map((f) => (
          <li key={f.url}>
            <Icon name="file" size={16} />
            <span className="grow">
              {f.title}
              {f.note && <small>{f.note}</small>}
            </span>
            <a className="btn light sm" href={f.url} download target="_blank" rel="noreferrer">
              Download
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}

// The filing cabinet screen: shelves of folders, one per card; open a folder to
// read, download, comment on and approve its documents.
function Screen() {
  const deals = useStore((s) => s.deals)
  const folderId = useStore((s) => s.libraryFolder)
  const [query, setQuery] = useState('')
  const [only, setOnly] = useState('all')
  const target = usePortalTarget()
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && (folderId ? setState({ libraryFolder: null }) : close())
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [folderId])

  const folders = useMemo(() => {
    const q = query.trim().toLowerCase()
    return deals
      .filter((d) => (d.files ?? []).length)
      .map((d) => ({ ...d, files: d.files.filter((f) => only === 'all' || (only === 'review' ? needsReview(f) : f.format === only)) }))
      .filter((d) => d.files.length && (!q || [d.company, d.title, d.id, ...d.files.map((f) => f.title)].some((v) => v.toLowerCase().includes(q))))
      .sort((a, b) => Math.max(...b.files.map((f) => f.updatedAt)) - Math.max(...a.files.map((f) => f.updatedAt)))
  }, [deals, query, only])

  const total = deals.reduce((n, d) => n + (d.files ?? []).length, 0)
  const waiting = deals.reduce((n, d) => n + (d.files ?? []).filter(needsReview).length, 0)
  const open = folderId ? deals.find((d) => d.id === folderId) : null
  const shelves = Array.from({ length: Math.max(3, Math.ceil(folders.length / PER_SHELF)) }, (_, i) => folders.slice(i * PER_SHELF, (i + 1) * PER_SHELF))

  return createPortal(
    <div className="modal-layer" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal library" role="dialog" aria-label="Filing cabinet">
        <header className="lib-head">
          <div>
            <h3>
              <Icon name="folder" size={20} /> Filing cabinet
            </h3>
            <p>
              {total} document{total === 1 ? '' : 's'} · {waiting} waiting for your review
            </p>
          </div>
          <button type="button" className="icon-btn ghost" onClick={close} aria-label="Close">
            <Icon name="x" size={18} />
          </button>
        </header>

        {!open && (
          <>
            <div className="lib-tools">
              <label className="search-field">
                <Icon name="search" size={16} />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search folders and documents" />
              </label>
              <div className="segmented small">
                {[['all', 'All'], ['review', 'To review'], ['pdf', 'PDF'], ['pptx', 'PPTX'], ['xlsx', 'XLSX'], ['docx', 'DOCX']].map(([k, label]) => (
                  <button key={k} className={only === k ? 'active' : ''} onClick={() => setOnly(k)}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <CompanyLibrary />
            <div className="shelves">
              {shelves.map((row, i) => (
                <div className="shelf" key={i}>
                  <div className="shelf-row">
                    {row.map((d) => (
                      <Folder key={d.id} deal={d} onOpen={() => setState({ libraryFolder: d.id })} />
                    ))}
                  </div>
                  <div className="shelf-board" />
                </div>
              ))}
              {total === 0 && <p className="lib-empty">Nothing filed yet. Your reps file proposals, invitations, attendee lists and statements here as they work, or ask one from a card’s Documents tab.</p>}
            </div>
          </>
        )}

        {open && (
          <div className="lib-folder">
            <button type="button" className="df-link" onClick={() => setState({ libraryFolder: null })}>
              ← Back to the shelves
            </button>
            <h4>
              {open.company} <span className="mono">{open.id}</span>
            </h4>
            <p className="hint">
              {open.title} · attached to this {PACK.terms.item}
            </p>
            <NewDocument deal={open} />
            <ul className="df-list">
              {[...(open.files ?? [])].reverse().map((f) => (
                <FileRow key={f.id} deal={open} file={f} />
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>,
    target,
  )
}

export default function Library() {
  const open = useStore((s) => s.libraryOpen)
  return open ? <Screen /> : null
}
