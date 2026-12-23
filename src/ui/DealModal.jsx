import { createPortal } from 'react-dom'
import { usePortalTarget } from '../lib/usePortalTarget'
import { useState } from 'react'
import { addDeal, countryOwner, leastBusy, teamOf } from '../crm'
import { findByCompany } from '../contacts'
import { COMPANIES, DEAL_TITLES, OPEN_STAGES, PIPELINES, pipelineOfStage, termsOf } from '../data/crm'
import { PACK, cap } from '../pack'
import { closeModal, getState, useStore } from '../store'
import Icon from './Icon'
import CoursePicker from './CoursePicker'
import { metric } from '../metrics'

function DealForm({ stage, onDone }) {
  const members = useStore((s) => s.members)
  const deals = useStore((s) => s.deals)
  const contacts = useStore((s) => s.settings.contacts)
  const companies = [...new Set([...(contacts ?? COMPANIES).map((c) => c.name), ...deals.map((d) => d.company)])]
  const startTeam = teamOf(pipelineOfStage(stage).id)
  const [form, setForm] = useState({ title: '', courseId: '', company: '', value: '', country: '', pillar: '', seatType: '', ownerId: (startTeam.length ? leastBusy(startTeam) : members[0])?.id ?? '', stage })
  const line = pipelineOfStage(form.stage)
  const terms = termsOf(line)
  const isMain = line.id === PIPELINES[0].id && !line.terms // a pack without words for the main pipeline keeps the classic form
  const valueLabel = isMain ? metric().valueLabel : terms.valueLabel
  const item = isMain ? PACK.terms.item : terms.item
  const pickPipeline = (e) => {
    const next = PIPELINES.find((p) => p.id === e.target.value) ?? PIPELINES[0]
    const team = teamOf(next.id)
    setForm((f) => ({ ...f, stage: next.open[0], ownerId: team.length ? leastBusy(team).id : f.ownerId }))
  }
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const valid = form.title.trim() && (form.company.trim() || !terms.companyRequired) && (!valueLabel || !terms.valueRequired || Number(form.value) > 0) && form.ownerId

  return (
    <form
      className="modal"
      onSubmit={(e) => {
        e.preventDefault()
        if (!valid) return
        // A company in the contact book brings its contact's details onto the card.
        const known = findByCompany(contacts, form.company)
        addDeal({ ...(known ? { contact: known.contact, email: known.email, phone: known.phone, contactId: known.id } : {}), ...form, value: valueLabel ? form.value : 0, country: form.country || known?.country || '', title: form.title.trim(), company: known?.name ?? (form.company.trim() || getState().settings.brand) })
        onDone()
      }}
    >
      <header>
        <div>
          <h3>{PIPELINES.length > 1 ? `New ${item}` : stage === OPEN_STAGES[0] ? `Add a ${item}` : `New ${item}`}</h3>
          <p>{PIPELINES.length > 1 ? `It appears in ${line.name} right away.` : 'It appears in the pipeline right away. Win it and the owner celebrates on the 3D floor.'}</p>
        </div>
        <button type="button" className="icon-btn ghost" onClick={onDone} aria-label="Close">
          <Icon name="x" size={18} />
        </button>
      </header>
      <div className="form-grid">
        {(isMain || terms.course) && <CoursePicker value={form.courseId} onPick={(c) => setForm((f) => ({ ...f, courseId: c?.id ?? '', title: c ? c.title : f.title }))} />}
        <label className="span-2">
          <span>{isMain ? `${cap(item)} title` : terms.titleLabel}</span>
          <input list="deal-titles" value={form.title} onChange={set('title')} placeholder={`e.g. ${DEAL_TITLES[0]}`} />
          <datalist id="deal-titles">
            {DEAL_TITLES.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </label>
        <label>
          <span>{isMain ? 'Company' : terms.companyLabel}</span>
          <input list="companies" value={form.company} onChange={set('company')} placeholder={terms.companyRequired ? 'Client company' : getState().settings.brand} />
          <datalist id="companies">
            {companies.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
        {valueLabel && (
          <label>
            <span>
              {valueLabel}
              {!isMain && !terms.valueRequired ? ' (optional)' : ''}
            </span>
            <input type="number" min="0" step={metric().valueStep >= 1 ? 1 : metric().valueStep} value={form.value} onChange={set('value')} placeholder={terms.valueRequired || isMain ? String(metric().defaultValue) : '0'} />
          </label>
        )}
        <label>
          <span>Owner</span>
          <select value={form.ownerId} onChange={set('ownerId')}>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        {terms.seatType && (
          <label>
            <span>Seat type</span>
            <select value={form.seatType} onChange={set('seatType')}>
              <option value="">Individual seat</option>
              <option value="group">Group or company-sponsored</option>
            </select>
          </label>
        )}
        {PACK.pillars && (isMain || terms.pillar) && (
          <label>
            <span>Service</span>
            <select value={form.pillar} onChange={set('pillar')}>
              <option value="">Not set</option>
              {Object.entries(PACK.pillars).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        )}
        {PACK.countries && (
          <label>
            <span>Country</span>
            <select
              value={form.country}
              onChange={(e) => {
                const country = e.target.value
                const rep = countryOwner(country)
                setForm((f) => ({ ...f, country, ownerId: rep && line.team?.includes(rep.name) ? rep.id : f.ownerId }))
              }}
            >
              <option value="">Not set</option>
              {Object.keys(PACK.countries).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        )}
        {PIPELINES.length > 1 && (
          <label>
            <span>Pipeline</span>
            <select value={line.id} onChange={pickPipeline}>
              {PIPELINES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          <span>Stage</span>
          <select value={form.stage} onChange={set('stage')}>
            {line.open.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      </div>
      <footer>
        <button type="button" className="btn light" onClick={onDone}>
          Cancel
        </button>
        <button type="submit" className="btn dark" disabled={!valid}>
          <Icon name="plus" size={16} />
          Create {item}
        </button>
      </footer>
    </form>
  )
}

export default function DealModal() {
  const modal = useStore((s) => s.modal)
  const target = usePortalTarget()
  if (!modal) return null
  return createPortal(
    <div className="modal-layer" onPointerDown={(e) => e.target === e.currentTarget && closeModal()}>
      <DealForm key={modal.stage} stage={modal.stage ?? OPEN_STAGES[0]} onDone={closeModal} />
    </div>,
    target,
  )
}
