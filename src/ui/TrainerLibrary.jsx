import { useState } from 'react'
import { getState, setState, useStore } from '../store'
import { PACK } from '../pack'
import { trainersInOrder } from '../lib/trainerOrder'
import EditModal from './EditModal'
import Icon from './Icon'

// The company's trainers, shared by every rep (saved with the shared settings).
// A card's proposal copies a trainer from here into its Trainer Bios slide.
const trainersOf = (s) => s.settings.trainerLibrary ?? []
const remove = (t) =>
  setState((st) => ({ settings: { ...st.settings, trainerLibrary: (st.settings.trainerLibrary ?? []).filter((x) => x.id !== t.id), trainersRemoved: [...(st.settings.trainersRemoved ?? []), t.id] } }))
const save = (list) => setState((s) => ({ settings: { ...s.settings, trainerLibrary: list } }))

// A square, small JPEG of the picked photo so it stays light in the shared data.
function shrink(file, size = 240) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const side = Math.min(img.width, img.height)
      const c = document.createElement('canvas')
      c.width = c.height = size
      c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size)
      URL.revokeObjectURL(url)
      resolve(c.toDataURL('image/jpeg', 0.82))
    }
    img.onerror = () => reject(new Error('Could not read that picture'))
    img.src = url
  })
}

const EMPTY = { name: '', role: '', credentials: '', context: '', bio: '', expertise: [], photo: '', pinned: false }
const tagsOf = (v) => (Array.isArray(v) ? v : String(v ?? '').split(','))
const cleanTags = (v) => [...new Set(tagsOf(v).map((x) => x.trim()).filter(Boolean))]

function TrainerForm({ initial, onDone }) {
  const [f, setF] = useState({ ...EMPTY, ...initial })
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const pickPhoto = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const photo = await shrink(file).catch(() => '')
    setF((x) => ({ ...x, photo }))
  }
  const submit = (e) => {
    e.preventDefault()
    const list = trainersOf(getState())
    const t = { ...f, name: f.name.trim(), expertise: cleanTags(f.expertise), id: f.id ?? `T${Date.now().toString(36)}` }
    save(initial?.id ? list.map((x) => (x.id === t.id ? t : x)) : [...list, t])
    onDone()
  }
  return (
    <form className="add-course" onSubmit={submit}>
      <div className="form-grid">
        <label>
          <span>Name</span>
          <input autoFocus value={f.name} onChange={set('name')} />
        </label>
        <label>
          <span>Role</span>
          <input value={f.role} onChange={set('role')} placeholder="e.g. Customer Experience Specialist" />
        </label>
        <label className="span-2">
          <span>Credentials</span>
          <input value={f.credentials} onChange={set('credentials')} placeholder="e.g. MBA, Certified Business Trainer" />
        </label>
        <label className="span-2">
          <span>Industry context</span>
          <input value={f.context} onChange={set('context')} placeholder="e.g. 12+ years in GCC service operations" />
        </label>
        <label className="span-2">
          <span>Expertise (topics they can teach, separated by commas)</span>
          <input value={tagsOf(f.expertise).join(', ')} onChange={(e) => setF((x) => ({ ...x, expertise: e.target.value.split(',').map((w) => w.replace(/^\s+/, '')) }))} placeholder="e.g. supply chain, logistics, negotiation, leadership" />
        </label>
        <label className="span-2">
          <span>Short bio</span>
          <textarea rows={4} value={f.bio ?? ''} onChange={set('bio')} placeholder="Experience, sectors, certifications. The coach and the head agent use this to pick trainers for a topic." />
        </label>
        <label className="span-2 pe-gate">
          <input type="checkbox" checked={Boolean(f.pinned)} onChange={(e) => setF((x) => ({ ...x, pinned: e.target.checked }))} />
          Show first in the trainers list
        </label>
        <label className="span-2 trainer-photo">
          <span>Photo (optional)</span>
          <span className="tl-photo">
            {f.photo ? <img src={f.photo} alt="" /> : <span className="tl-initials">{f.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?'}</span>}
            <input type="file" accept="image/*" onChange={pickPhoto} />
            {f.photo && (
              <button type="button" className="btn light sm" onClick={() => setF((x) => ({ ...x, photo: '' }))}>
                Remove photo
              </button>
            )}
          </span>
        </label>
      </div>
      <div className="add-course-actions">
        <button type="button" className="btn light sm" onClick={onDone}>
          Cancel
        </button>
        <button type="submit" className="btn dark sm" disabled={!f.name.trim()}>
          {initial?.id ? 'Save trainer' : 'Add trainer'}
        </button>
      </div>
    </form>
  )
}

export default function TrainerLibrary() {
  const list = useStore((s) => s.settings.trainerLibrary) ?? []
  const [editing, setEditing] = useState(null) // null | {} (new) | trainer
  return (
    <div className="trainer-lib">
      <div className="tl-head">
        <div className="grow">
          <h3>Trainers</h3>
          <span className="hint">Shared with every rep · choose them on a proposal card, in its Details tab</span>
        </div>
        <button type="button" className="btn dark" onClick={() => setEditing({})}>
          Add a trainer
        </button>
      </div>
      {editing && (
        <EditModal title={editing.id ? `Edit ${editing.name}` : 'Add a trainer'} subtitle="Shared with every rep. Saved with the company settings." onClose={() => setEditing(null)} wide>
          <TrainerForm key={editing.id ?? 'new'} initial={editing.id ? editing : null} onDone={() => setEditing(null)} />
        </EditModal>
      )}
      <div className="tl-grid">
        {trainersInOrder(list, [PACK.head.name, ...(PACK.head.aka ?? [])]).map((t) => (
          <div key={t.id} className="tl-card">
            <span className="tl-avatar">{t.photo ? <img src={t.photo} alt="" /> : t.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}</span>
            <b>{t.name}</b>
            <small>{t.role || 'Trainer'}</small>
            {t.credentials && <em>{t.credentials}</em>}
            {cleanTags(t.expertise).length > 0 ? (
              <span className="tl-tags">
                {cleanTags(t.expertise).slice(0, 5).map((x) => (
                  <i key={x}>{x}</i>
                ))}
                {cleanTags(t.expertise).length > 5 && <i>+{cleanTags(t.expertise).length - 5}</i>}
              </span>
            ) : (
              <small className="tl-none">No expertise added yet</small>
            )}
            <div className="tl-actions">
              <button type="button" className="btn light" onClick={() => setEditing(t)}>
                Edit
              </button>
              <button type="button" className="icon-btn soft danger" title="Remove from the library" aria-label={`Remove ${t.name}`} onClick={() => window.confirm(`Remove ${t.name} from the library? Cards that already use them keep their copy.`) && remove(t)}>
                <Icon name="x" size={15} />
              </button>
            </div>
          </div>
        ))}
        {!list.length && <p className="hint">No trainers yet.</p>}
      </div>
    </div>
  )
}
