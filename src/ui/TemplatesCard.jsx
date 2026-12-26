import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { apiFetch, apiJson } from '../lib/http'
import { KINDS } from '../docs/content'
import { templateTokens, tokensIn } from '../docs/fromTemplate'
import { toast, updateSettings, useStore } from '../store'
import { Card } from './bits'

const size = (n) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`)

// The server's templates folder: PowerPoint, Word, Excel and PDF templates the company keeps in one place.
function TemplatesList({ onClose }) {
  const [list, setList] = useState(null)
  const [busy, setBusy] = useState(false)
  const input = useRef(null)
  const use = useStore((st) => st.settings.templateUse) ?? {}
  const [fields, setFields] = useState({})
  const load = () =>
    apiJson('GET', '/api/templates')
      .then((r) => setList(r.templates ?? []))
      .catch(() => setList([]))
  useEffect(() => {
    load()
  }, [])

  const upload = async (files) => {
    setBusy(true)
    for (const f of files) {
      const name = f.name.replace(/[^\w .()+&-]/g, '_')
      const res = await apiFetch(`/api/templates/${encodeURIComponent(name)}`, { method: 'PUT', body: f })
      if (!res.ok) toast({ tone: 'info', title: `Could not add ${f.name}`, body: (await res.json().catch(() => ({}))).error ?? 'Use .pptx, .docx, .xlsx, .md or .pdf files.' })
    }
    setBusy(false)
    if (input.current) input.current.value = ''
    load()
  }
  const download = async (name) => {
    const res = await apiFetch(`/api/templates/${encodeURIComponent(name)}`)
    if (!res.ok) return
    const url = URL.createObjectURL(await res.blob())
    const a = Object.assign(document.createElement('a'), { href: url, download: name })
    a.click()
    URL.revokeObjectURL(url)
  }
  const remove = async (name) => {
    if (!window.confirm(`Remove the template "${name}"?`)) return
    await apiFetch(`/api/templates/${encodeURIComponent(name)}`, { method: 'DELETE' })
    load()
  }

  const bind = (name, kind) => {
    const next = { ...use }
    // one template per kind and file type: binding replaces the older one
    if (kind) for (const k of Object.keys(next)) if (next[k] === kind && k.split('.').pop() === name.split('.').pop()) delete next[k]
    if (kind) next[name] = kind
    else delete next[name]
    updateSettings({ templateUse: next })
  }
  const check = async (name) => {
    const res = await apiFetch(`/api/templates/${encodeURIComponent(name)}`)
    if (!res.ok) return
    try {
      const found = name.toLowerCase().endsWith('.md') ? [...new Set(tokensIn(await res.text()))].sort() : await templateTokens(await res.arrayBuffer())
      setFields((f) => ({ ...f, [name]: found }))
    } catch {
      setFields((f) => ({ ...f, [name]: null }))
    }
  }
  const kindsFor = (type) => Object.entries(KINDS).filter(([, v]) => v.formats.includes(type))
  // A file named after a document type (training-agreement.docx) is a starter for that type: one click uses them all.
  const starters = (list ?? []).filter((t) => {
    const id = t.name.replace(/\.[^.]+$/, '')
    return KINDS[id]?.formats.includes(t.type) && use[t.name] !== id
  })
  const useStarters = () => {
    const next = { ...use }
    for (const t of starters) {
      const id = t.name.replace(/\.[^.]+$/, '')
      for (const k of Object.keys(next)) if (next[k] === id && k.split('.').pop() === t.type) delete next[k]
      next[t.name] = id
    }
    updateSettings({ templateUse: next })
    toast({ tone: 'info', title: 'Starter templates are in use', body: `${starters.length} document types now use your template files.` })
  }

  return (
    <div className="tpl-modal-body">
      <div className="card-head">
        <div>
          <h3>Document templates</h3>
          <p>{"One folder on the server for every template: slide decks, Word documents, spreadsheets and PDFs. Upload your proposal decks and forms here, then choose what each one is used for. The app fills it in and keeps its design. Put {{company}}, {{title}}, {{date}}, {{owner}}, {{section:objectives}} and similar fields in the file; a slide with {{section_title}} and {{section_text}} is repeated for every section. Word files can use {{sections}}. Excel and Markdown files use the same {{fields}} in their cells and text. Files named after a document type (for example training-agreement.docx) come with the app as starting points: edit them, then press the button below to use them. PDF documents are always made in the app's own layout."}</p>
        </div>
        <div className="tpl-actions">
          <button type="button" className="btn" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? 'Uploading…' : 'Upload templates'}
          </button>
          <button type="button" className="btn ghost" onClick={onClose}>
            Close
          </button>
        </div>
        <input ref={input} type="file" multiple hidden accept=".pptx,.docx,.xlsx,.md,.pdf,.potx,.dotx" onChange={(e) => upload([...e.target.files])} />
      </div>
      {starters.length > 0 && (
        <p>
          <button type="button" className="btn" onClick={useStarters}>
            Use {starters.length} starter template{starters.length === 1 ? '' : 's'} for their documents
          </button>
        </p>
      )}
      {list && list.length === 0 && <p className="muted">No templates yet. They are kept in the server's data folder, under templates.</p>}
      <ul className="tpl-list">
        {(list ?? []).map((t) => (
          <li key={t.name}>
            <span className="tpl-type">{t.type.toUpperCase()}</span>
            <span className="tpl-name">{t.name}</span>
            <span className="muted">{size(t.size)}</span>
            {t.name in fields && (
              <span className="tpl-fields">{fields[t.name] === null ? 'Could not read this file.' : fields[t.name].length ? `Fields found: ${fields[t.name].map((x) => `{{${x}}}`).join(' ')}` : 'No {{fields}} found. Add tokens such as {{company}} to the file.'}</span>
            )}
            {['pptx', 'docx', 'xlsx', 'md'].includes(t.type) && (
              <>
                <select className="select" aria-label={`Use ${t.name} for`} value={use[t.name] ?? ''} onChange={(e) => bind(t.name, e.target.value)}>
                  <option value="">Not used</option>
                  {kindsFor(t.type).map(([k, v]) => (
                    <option key={k} value={k}>
                      Use for: {v.label}
                    </option>
                  ))}
                </select>
                <button type="button" className="btn ghost" onClick={() => check(t.name)}>
                  Check fields
                </button>
              </>
            )}
            <button type="button" className="btn ghost" onClick={() => download(t.name)}>
              Download
            </button>
            <button type="button" className="btn ghost" onClick={() => remove(t.name)}>
              Remove
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

// In Settings: a short card with a button; the folder itself opens in a window of its own because the list is long.
export default function TemplatesCard() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])
  return (
    <Card>
      <div className="card-head">
        <div>
          <h3>Document templates</h3>
          <p>Slide decks, Word documents, spreadsheets and Markdown files the app fills in for every document type. Upload your own, edit the starting points that come with the app, and choose what each file is used for.</p>
        </div>
        <button type="button" className="btn" onClick={() => setOpen(true)}>
          Open templates
        </button>
      </div>
      {open &&
        createPortal(
          <div className="modal-layer" onPointerDown={(e) => e.target === e.currentTarget && setOpen(false)}>
            <div className="modal tpl-modal" role="dialog" aria-modal="true" aria-label="Document templates">
              <TemplatesList onClose={() => setOpen(false)} />
            </div>
          </div>,
          document.body,
        )}
    </Card>
  )
}
