import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { getBlob, putBlob } from '../docs/blobs'
import { DOC_FORMATS, DOC_SKILLS, MAX_BYTES, SOURCES, builtinSkill, byteLength, makeSkill, parseSkill, serializeSkill, skillText } from '../skills'
import { availableStarters } from '../starters'
import { usePortalTarget } from '../lib/usePortalTarget'
import { toast } from '../store'
import Icon from './Icon'
import Markdown from './Markdown'

const size = (n) => (n >= 1024 ? `${(n / 1024).toFixed(1)} KB` : `${n} B`)
const blank = { id: null, name: '', description: '', tags: '', apply: 'always', body: '' }

// The list of SKILL.md skills for one agent (or for the company): upload, write
// or paste, preview, rename, download and remove. `kind` is member, head, coach
// or company. Long files are kept on the server; the list keeps a summary.
export default function SkillManager({ skills = [], onChange, kind }) {
  const company = kind === 'company'
  const scope = company ? 'company' : 'role'
  const [edit, setEdit] = useState(null)
  const [view, setView] = useState('write')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const input = useRef()
  const portal = usePortalTarget()
  // Escape closes only this dialog, not the Config popup behind it.
  useEffect(() => {
    if (!edit) return
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      setEdit(null)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [edit])
  const files = skills.filter((s) => !s.builtin)
  const starters = availableStarters(kind, skills)

  // Builds the stored skill, sending long text to the server file store.
  async function build(parsed, existing) {
    const bytes = byteLength(parsed.body)
    if (bytes > MAX_BYTES) throw new Error(`“${parsed.name}” is ${size(bytes)}. The limit is ${size(MAX_BYTES)}.`)
    const skill = makeSkill(parsed, { source: 'custom', scope, id: existing?.id, starterId: existing?.starterId, fileId: existing?.fileId, bytes })
    if (skill.fileId) await putBlob(skill.fileId, new Blob([parsed.body], { type: 'text/markdown' }))
    return skill
  }

  async function upload(list) {
    setBusy(true)
    let next = [...skills]
    const added = []
    const problems = []
    for (const file of list) {
      try {
        if (!/\.(md|markdown|txt)$/i.test(file.name)) throw new Error(`${file.name}: use a .md or .txt file`)
        if (file.size > MAX_BYTES) throw new Error(`${file.name}: over ${size(MAX_BYTES)}`)
        const parsed = parseSkill(await file.text(), file.name)
        const same = next.find((s) => !s.builtin && s.name.toLowerCase() === parsed.name.toLowerCase())
        const skill = await build(parsed, same)
        next = same ? next.map((s) => (s === same ? skill : s)) : [...next, skill]
        added.push(skill.name)
      } catch (err) {
        problems.push(err.message)
      }
    }
    setBusy(false)
    if (added.length) {
      onChange(next)
      toast({ tone: 'info', title: `${added.length} skill${added.length === 1 ? '' : 's'} added`, body: added.join(', ') })
    }
    if (problems.length) toast({ tone: 'info', title: 'Some files were not added', body: problems.join(' · ') })
  }

  async function open(s) {
    setError('')
    setView('write')
    let body = skillText(s)
    if (s.fileId) {
      const blob = await getBlob(s.fileId, s.name)
      if (blob) body = await blob.text()
    }
    setEdit({ id: s.id, name: s.name, description: s.description, tags: (s.tags ?? []).join(', '), apply: s.apply, body })
  }

  async function saveEdit() {
    setError('')
    try {
      let { name, description, tags, apply, body } = edit
      // A whole SKILL.md pasted into the box: use its header for whatever is still empty.
      if (/^\s*---/.test(body)) {
        const p = parseSkill(body, name)
        name = name.trim() || p.name
        description = description.trim() || p.description
        tags = tags.trim() || p.tags.join(', ')
        body = p.body
      }
      name = name.trim()
      if (!name) throw new Error('Give the skill a name.')
      if (!body.trim()) throw new Error('Add the text of the skill.')
      if (skills.some((s) => s.id !== edit.id && s.name.toLowerCase() === name.toLowerCase())) throw new Error(`There is already a skill called “${name}”.`)
      setBusy(true)
      const existing = skills.find((s) => s.id === edit.id)
      const skill = await build({ name, description: description.trim(), tags: tags.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean), apply, body: body.trim() }, existing)
      onChange(existing ? skills.map((s) => (s.id === existing.id ? skill : s)) : [...skills, skill])
      setEdit(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function download(s) {
    let body = skillText(s)
    if (s.fileId) {
      const blob = await getBlob(s.fileId, s.name)
      if (blob) body = await blob.text()
    }
    const url = URL.createObjectURL(new Blob([serializeSkill({ ...s, body })], { type: 'text/markdown' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${s.name.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'skill'}.md`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }

  const remove = (s) => {
    if (company && !window.confirm(`Remove “${s.name}” for the whole company?`)) return
    onChange(skills.filter((x) => x.id !== s.id))
  }
  const setApply = (s, apply) => onChange(skills.map((x) => (x.id === s.id ? { ...x, apply } : x)))
  const toggleDoc = (format, on) => onChange(on ? [...skills, builtinSkill(format)] : skills.filter((s) => s.builtin !== format))
  const set = (k) => (e) => setEdit((d) => ({ ...d, [k]: e.target.value }))

  return (
    <div className="skill-mgr">
      {kind === 'member' && (
        <div className="cfg-section">
          <h4>Document abilities</h4>
          <p className="hint">Only agents with an ability can file that kind of document in the cabinet.</p>
          <div className="doc-abilities">
            {DOC_FORMATS.map((f) => (
              <label key={f} className="doc-ability">
                <span>{DOC_SKILLS[f]}</span>
                <span className="switch">
                  <input type="checkbox" checked={skills.some((s) => s.builtin === f)} onChange={(e) => toggleDoc(f, e.target.checked)} />
                  <span />
                </span>
              </label>
            ))}
          </div>
        </div>
      )}

      <div className="cfg-section">
        <div className="sk-head">
          <h4>{company ? 'Skill files' : 'Skills'}</h4>
          <div className="sk-actions-top">
            <button type="button" className="btn light sm" disabled={busy} onClick={() => input.current.click()}>
              <Icon name="plus" size={14} /> Upload .md
            </button>
            <button
              type="button"
              className="btn light sm"
              onClick={() => {
                setError('')
                setView('write')
                setEdit({ ...blank })
              }}
            >
              <Icon name="file" size={14} /> New
            </button>
            {starters.length > 0 && (
              <select
                className="text-input sk-starter"
                value=""
                aria-label="Add a starter skill"
                onChange={(e) => {
                  const s = starters.find((x) => x.starterId === e.target.value)
                  if (s) onChange([...skills, s])
                }}
              >
                <option value="">Add a starter…</option>
                {starters.map((s) => (
                  <option key={s.starterId} value={s.starterId}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
            <input
              ref={input}
              type="file"
              accept=".md,.markdown,.txt,text/markdown,text/plain"
              multiple
              hidden
              onChange={(e) => {
                upload([...e.target.files])
                e.target.value = ''
              }}
            />
          </div>
        </div>
        <p className="hint">
          {company
            ? 'Rules and know-how for the whole company. “Always apply” skills go into every agent’s prompt and win over a personal skill. “When relevant” skills are used only when the job matches their tags.'
            : 'A SKILL.md tells this agent how to do its job. Upload a .md or .txt file (up to 100 KB), write one here, or start from a starter.'}
        </p>

        {files.length === 0 && !edit && <p className="sk-empty">No skills yet. Upload a SKILL.md, write one, or add a starter.</p>}
        <ul className="sk-list">
          {files.map((s) => (
            <li key={s.id} className="sk-item">
              <div className="sk-main">
                <div className="sk-title">
                  <b>{s.name}</b>
                  <span className={`sk-badge ${s.source}`}>{SOURCES[s.source] ?? 'Mine'}</span>
                </div>
                {s.description && <p>{s.description}</p>}
                <div className="sk-meta">
                  {(s.tags ?? []).slice(0, 6).map((t) => (
                    <span key={t} className="sk-tag">
                      {t}
                    </span>
                  ))}
                  <small>{size(s.bytes ?? 0)}</small>
                  {s.fileId && <small>stored on the server</small>}
                </div>
              </div>
              {company && (
                <div className="segmented small" role="group" aria-label={`${s.name}: when it applies`}>
                  <button type="button" className={s.apply !== 'relevant' ? 'active' : ''} onClick={() => setApply(s, 'always')}>
                    Always
                  </button>
                  <button type="button" className={s.apply === 'relevant' ? 'active' : ''} onClick={() => setApply(s, 'relevant')}>
                    When relevant
                  </button>
                </div>
              )}
              <div className="sk-actions">
                <button type="button" className="icon-btn soft" title="Edit or rename" onClick={() => open(s)}>
                  <Icon name="settings" />
                </button>
                <button type="button" className="icon-btn soft" title="Download the SKILL.md" onClick={() => download(s)}>
                  <Icon name="download" />
                </button>
                <button type="button" className="icon-btn soft danger" title="Remove" onClick={() => remove(s)}>
                  <Icon name="x" />
                </button>
              </div>
            </li>
          ))}
        </ul>

        {edit &&
          createPortal(
            <div className="modal-layer sk-layer" onPointerDown={(e) => e.target === e.currentTarget && setEdit(null)}>
              <div className="modal sk-modal" role="dialog" aria-label={edit.id ? 'Edit skill' : 'New skill'}>
                <header>
                  <div>
                    <h3>{edit.id ? 'Edit skill' : 'New skill'}</h3>
                    <p>{company ? 'Company skill' : 'Skill for this agent'}. Text you paste here, or a whole SKILL.md with its --- header, is saved as the skill.</p>
                  </div>
                  <button type="button" className="icon-btn ghost" onClick={() => setEdit(null)} aria-label="Close">
                    <Icon name="x" size={18} />
                  </button>
                </header>
                <div className="sk-editor">
            <div className="form-grid">
                    <label>
                      <span>Name</span>
                      <input value={edit.name} onChange={set('name')} placeholder="e.g. Proposals and pricing" />
                    </label>
                    <label>
                      <span>Tags (comma separated)</span>
                      <input value={edit.tags} onChange={set('tags')} placeholder="proposal, pricing, pptx" />
                    </label>
                    <label className="span-all">
                      <span>Short description</span>
                      <input value={edit.description} onChange={set('description')} placeholder="One line about what this skill is for" />
                    </label>
                    {company && (
                      <div className="field span-all">
                        <span>When it applies</span>
                        <div className="segmented small">
                          <button type="button" className={edit.apply !== 'relevant' ? 'active' : ''} onClick={() => setEdit((d) => ({ ...d, apply: 'always' }))}>
                            Always apply
                          </button>
                          <button type="button" className={edit.apply === 'relevant' ? 'active' : ''} onClick={() => setEdit((d) => ({ ...d, apply: 'relevant' }))}>
                            Apply when relevant
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="sk-tabs">
                    <div className="segmented small">
                      <button type="button" className={view === 'write' ? 'active' : ''} onClick={() => setView('write')}>
                        Write
                      </button>
                      <button type="button" className={view === 'preview' ? 'active' : ''} onClick={() => setView('preview')}>
                        Preview
                      </button>
                    </div>
                    <small>{size(byteLength(edit.body))} of {size(MAX_BYTES)}</small>
                  </div>
                  {view === 'write' ? (
                    <textarea className="sk-text" rows={12} value={edit.body} onChange={set('body')} placeholder={'# What you do\n- Step one\n- Step two\n\nYou can also paste a whole SKILL.md, including its --- header.'} spellCheck="true" />
                  ) : (
                    <div className="sk-preview">{edit.body.trim() ? <Markdown text={/^\s*---/.test(edit.body) ? safeBody(edit.body) : edit.body} /> : <p className="hint">Nothing to preview yet.</p>}</div>
                  )}
      {error && <p className="sk-error">{error}</p>}
                </div>
                <footer>
                  <button type="button" className="btn light" onClick={() => setEdit(null)}>
                    Cancel
                  </button>
                  <button type="button" className="btn dark" disabled={busy} onClick={saveEdit}>
                    <Icon name="check" size={16} /> {edit.id ? 'Save skill' : 'Add skill'}
                  </button>
                </footer>
              </div>
            </div>,
            portal,
          )}
      </div>
    </div>
  )
}

// The text under a pasted header, for the preview.
function safeBody(text) {
  try {
    return parseSkill(text).body
  } catch {
    return text
  }
}
