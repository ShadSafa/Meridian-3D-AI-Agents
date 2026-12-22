import { useEffect, useRef, useState } from 'react'
import { apiFetch, apiJson } from '../lib/http'
import { toast } from '../store'
import { Card } from './bits'

const size = (n) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`)

// The server's templates folder: PowerPoint, Word, Excel and PDF templates the company keeps in one place.
export default function TemplatesCard() {
  const [list, setList] = useState(null)
  const [busy, setBusy] = useState(false)
  const input = useRef(null)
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
      if (!res.ok) toast({ tone: 'info', title: `Could not add ${f.name}`, body: (await res.json().catch(() => ({}))).error ?? 'Use .pptx, .docx, .xlsx or .pdf files.' })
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

  return (
    <Card>
      <div className="card-head">
        <div>
          <h3>Document templates</h3>
          <p>One folder on the server for every template: slide decks, Word documents, spreadsheets and PDFs. Upload the real proposal decks and forms here.</p>
        </div>
        <button type="button" className="btn" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? 'Uploading…' : 'Upload templates'}
        </button>
        <input ref={input} type="file" multiple hidden accept=".pptx,.docx,.xlsx,.pdf,.potx,.dotx" onChange={(e) => upload([...e.target.files])} />
      </div>
      {list && list.length === 0 && <p className="muted">No templates yet. They are kept in the server's data folder, under templates.</p>}
      <ul className="tpl-list">
        {(list ?? []).map((t) => (
          <li key={t.name}>
            <span className="tpl-type">{t.type.toUpperCase()}</span>
            <span className="tpl-name">{t.name}</span>
            <span className="muted">{size(t.size)}</span>
            <button type="button" className="btn ghost" onClick={() => download(t.name)}>
              Download
            </button>
            <button type="button" className="btn ghost" onClick={() => remove(t.name)}>
              Remove
            </button>
          </li>
        ))}
      </ul>
    </Card>
  )
}
