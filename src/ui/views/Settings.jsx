import { useRef, useState } from 'react'
import { FLOOR_SEATS } from '../../config'
import { ACCESSORIES, HAIR_COLORS, HAIR_STYLES, OUTFITS, SHIRT_COLORS, SKIN_TONES, makeMember } from '../../data/looks'
import { fmtMoney } from '../../lib/stats'
import { PACK, cap } from '../../pack'
import { getState, setState, toast, updateSettings, useStore } from '../../store'
import { exportWorkspace, importDealsCsv, importWorkspace, resetDemo, startEmpty } from '../../workspace'
import { Avatar, Card } from '../bits'
import AiProviderForm from '../AiProviderForm'
import CharacterPreview from '../CharacterPreview'
import Icon from '../Icon'

const ACCENTS = ['#F26B3A', '#2F6FEB', '#1FA971', '#7B61FF', '#E5484D', '#0EA5E9', '#2A2A2E']
const CURRENCIES = [
  ['USD', 'en-US'],
  ['EUR', 'de-DE'],
  ['GBP', 'en-GB'],
  ['PKR', 'en-PK'],
  ['INR', 'en-IN'],
  ['AED', 'en-AE'],
  ['SAR', 'en-SA'],
]

function Swatches({ colors, value, onChange, label }) {
  return (
    <div className="swatches" role="radiogroup" aria-label={label}>
      {colors.map((c) => (
        <button key={c} type="button" role="radio" aria-checked={value === c} aria-label={c} className={value === c ? 'on' : ''} style={{ '--c': c }} onClick={() => onChange(c)} />
      ))}
    </div>
  )
}

function Choice({ options, value, onChange }) {
  return (
    <div className="segmented wrap">
      {options.map(([key, label]) => (
        <button key={key} type="button" className={(value ?? '') === key ? 'active' : ''} onClick={() => onChange(key)}>
          {label}
        </button>
      ))}
    </div>
  )
}

function RepEditor({ initial, onClose }) {
  const [draft, setDraft] = useState(initial)
  const [pose, setPose] = useState('wave')
  const set = (key) => (value) => setDraft((d) => ({ ...d, [key]: value }))
  const isNew = !getState().members.some((m) => m.id === initial.id)

  const save = () => {
    const rep = { ...draft, name: draft.name.trim() || `New ${PACK.terms.worker}`, target: Number(draft.target) || 0, accessory: draft.accessory || null }
    setState((s) => ({ members: isNew ? [...s.members, rep] : s.members.map((m) => (m.id === rep.id ? { ...m, ...rep } : m)) }))
    toast({ tone: 'info', title: isNew ? `${rep.name} joined the team` : `${rep.name} updated` })
    onClose()
  }

  return (
    <div className="modal-layer" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal studio">
        <header>
          <div>
            <h3>{isNew ? `Add a ${PACK.terms.worker}` : `Edit ${initial.name}`}</h3>
            <p>Design the 3D character that works on your sales floor.</p>
          </div>
          <button type="button" className="icon-btn ghost" onClick={onClose} aria-label="Close">
            <Icon name="x" size={18} />
          </button>
        </header>
        <div className="studio-body">
          <div className="studio-preview">
            <CharacterPreview member={draft} pose={pose} />
            <div className="segmented small">
              {[
                ['wave', 'Wave'],
                ['talk', 'On call'],
                ['champion', 'Cheer'],
                ['walk', 'Walk'],
              ].map(([k, l]) => (
                <button key={k} className={pose === k ? 'active' : ''} onClick={() => setPose(k)}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          <div className="studio-form">
            <div className="form-grid">
              <label>
                <span>Name</span>
                <input value={draft.name} onChange={(e) => set('name')(e.target.value)} />
              </label>
              <label>
                <span>Role</span>
                <input value={draft.role} onChange={(e) => set('role')(e.target.value)} />
              </label>
              <label>
                <span>Monthly target</span>
                <input type="number" min="0" step="1000" value={draft.target} onChange={(e) => set('target')(e.target.value)} />
              </label>
              <label>
                <span>Sales this month</span>
                <input type="number" min="0" step="100" value={draft.sales} onChange={(e) => set('sales')(Number(e.target.value) || 0)} />
              </label>
            </div>
            <div className="field">
              <span>Team colour</span>
              <Swatches label="Team colour" colors={SHIRT_COLORS} value={draft.color} onChange={set('color')} />
            </div>
            <div className="field">
              <span>Skin tone</span>
              <Swatches label="Skin tone" colors={SKIN_TONES} value={draft.skin} onChange={set('skin')} />
            </div>
            <div className="field">
              <span>Hair</span>
              <Choice options={HAIR_STYLES} value={draft.hair} onChange={set('hair')} />
            </div>
            <div className="field">
              <span>{draft.hair === 'hijab' ? 'Hijab colour' : 'Hair colour'}</span>
              <Swatches label="Hair colour" colors={HAIR_COLORS} value={draft.hairColor} onChange={set('hairColor')} />
            </div>
            <div className="field">
              <span>Outfit</span>
              <Choice options={OUTFITS} value={draft.outfit} onChange={set('outfit')} />
            </div>
            <div className="field">
              <span>Accessory</span>
              <Choice options={ACCESSORIES} value={draft.accessory} onChange={set('accessory')} />
            </div>
          </div>
        </div>
        <footer>
          <button type="button" className="btn light" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn dark" onClick={save}>
            <Icon name="check" size={16} />
            {isNew ? 'Add to team' : 'Save changes'}
          </button>
        </footer>
      </div>
    </div>
  )
}

function removeRep(id) {
  const { members, deals } = getState()
  if (members.length <= 1) return
  const rest = members.filter((m) => m.id !== id)
  setState({ members: rest, deals: deals.map((d) => (d.ownerId === id ? { ...d, ownerId: rest[0].id } : d)), selectedId: null })
}

export default function Settings() {
  const settings = useStore((s) => s.settings)
  const members = useStore((s) => s.members)
  const deals = useStore((s) => s.deals)
  const ai = useStore((s) => s.ai)
  const autoCoach = useStore((s) => s.autoCoach)
  const [editing, setEditing] = useState(null)
  const jsonInput = useRef()
  const csvInput = useRef()

  const readFile = (file, handler) => {
    if (!file) return
    file
      .text()
      .then(handler)
      .catch((err) => toast({ tone: 'error', title: 'Import failed', body: err.message }))
  }

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h1>Settings</h1>
          <p>Make {settings.brand} yours: brand, team, characters and data. Changes save automatically in this browser.</p>
        </div>
      </div>

      <div className="settings-grid">
        <Card>
          <div className="card-head">
            <div>
              <h3>Workspace</h3>
              <p>Your company name and look</p>
            </div>
          </div>
          <div className="form-grid">
            <label>
              <span>Dashboard name</span>
              <input value={settings.brand} onChange={(e) => updateSettings({ brand: e.target.value })} />
            </label>
            <label>
              <span>Wall logo text</span>
              <input value={settings.wordmark} maxLength={14} onChange={(e) => updateSettings({ wordmark: e.target.value })} />
            </label>
            <label>
              <span>Your name</span>
              <input value={settings.adminName} onChange={(e) => updateSettings({ adminName: e.target.value })} />
            </label>
            <label>
              <span>Your role</span>
              <input value={settings.adminRole} onChange={(e) => updateSettings({ adminRole: e.target.value })} />
            </label>
            <label>
              <span>Currency</span>
              <select
                value={settings.currency}
                onChange={(e) => {
                  const [currency, locale] = CURRENCIES.find(([c]) => c === e.target.value)
                  updateSettings({ currency, locale })
                }}
              >
                {CURRENCIES.map(([c]) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <div className="field">
              <span>Accent colour</span>
              <Swatches label="Accent colour" colors={ACCENTS} value={settings.accent} onChange={(accent) => updateSettings({ accent })} />
            </div>
          </div>
        </Card>

        <Card>
          <div className="card-head">
            <div>
              <h3>AI assistant</h3>
              <p>{PACK.head.name} and the team run on {ai.provider ?? 'a built-in assistant'}. The API key stays on the server.</p>
            </div>
          </div>
          <div className="ai-status">
            <span className={`pulse ${ai.status}`} />
            <div className="grow">
              <b>{ai.status === 'online' ? `Connected to ${ai.provider}` : ai.status === 'checking' ? 'Checking the AI service…' : 'No AI provider configured'}</b>
              <small>{ai.model ? `Model: ${ai.model}` : `Set an API key on the server (see docs/LLM-PROVIDERS.md). ${PACK.coach.name} uses a built-in assistant until then.`}</small>
            </div>
          </div>
          <AiProviderForm adminEnabled />
          <label className="toggle-row">
            <span>
              <b>Auto-coach</b>
              <small>{PACK.coach.name} flies to the {PACK.terms.workers} furthest from target and coaches them.</small>
            </span>
            <span className="switch">
              <input type="checkbox" checked={autoCoach} onChange={(e) => setState({ autoCoach: e.target.checked })} />
              <span />
            </span>
          </label>
          <div className="toggle-row">
            <span>
              <b>AI {PACK.terms.worker} agents</b>
              <small>{cap(PACK.terms.workers)} work their {PACK.terms.items}, write drafts and follow-ups with the AI model. Approve mode asks before any {PACK.terms.item} changes stage.</small>
            </span>
            <Choice
              options={[
                ['auto', 'Auto'],
                ['approve', 'Approve'],
                ['off', 'Off'],
              ]}
              value={settings.agentMode}
              onChange={(agentMode) => updateSettings({ agentMode })}
            />
          </div>
          <label className="toggle-row">
            <span>
              <b>Demo activity</b>
              <small>Simulated {PACK.terms.items} keep the floor busy. Turn off when using real data.</small>
            </span>
            <span className="switch">
              <input type="checkbox" checked={settings.demo} onChange={(e) => updateSettings({ demo: e.target.checked })} />
              <span />
            </span>
          </label>
        </Card>

        <Card className="span-2">
          <div className="card-head">
            <div>
              <h3>Team & characters</h3>
              <p>
                {members.length} {PACK.terms.workers} · the first {FLOOR_SEATS} sit on the 3D floor. Click Edit to open the Character Studio.
              </p>
            </div>
            <button className="btn dark" onClick={() => setEditing(makeMember({ name: '' }))}>
              <Icon name="plus" size={16} />
              Add {PACK.terms.worker}
            </button>
          </div>
          <div className="rep-list">
            {members.map((m, i) => (
              <div key={m.id} className="rep-row">
                <Avatar name={m.name} color={m.color} size={36} />
                <div className="grow">
                  <b>{m.name}</b>
                  <small>
                    {m.role} · target {fmtMoney(m.target)}
                  </small>
                </div>
                <span className={`pill ${i < FLOOR_SEATS ? 'tone-green' : 'tone-gray'}`}>{i < FLOOR_SEATS ? 'On the floor' : 'Off the floor'}</span>
                <button className="btn light sm" onClick={() => setEditing(m)}>
                  Edit
                </button>
                <button className="icon-btn ghost" disabled={members.length <= 1} onClick={() => removeRep(m.id)} aria-label={`Remove ${m.name}`} title={`Remove ${PACK.terms.worker}`}>
                  <Icon name="x" size={16} />
                </button>
              </div>
            ))}
          </div>
        </Card>

        <Card className="span-2">
          <div className="card-head">
            <div>
              <h3>Data</h3>
              <p>
                {deals.length} {PACK.terms.items} stored in this browser. Import your own CRM export, or connect your backend with the JavaScript API.
              </p>
            </div>
          </div>
          <div className="data-actions">
            <button className="data-tile" onClick={() => csvInput.current.click()}>
              <Icon name="download" size={20} />
              <b>Import {PACK.terms.items} (CSV)</b>
              <small>Columns: title, company, value, stage, owner, created</small>
            </button>
            <button className="data-tile" onClick={() => jsonInput.current.click()}>
              <Icon name="layers" size={20} />
              <b>Import workspace (JSON)</b>
              <small>A file exported from {settings.brand}</small>
            </button>
            <button className="data-tile" onClick={exportWorkspace}>
              <Icon name="download" size={20} />
              <b>Export workspace</b>
              <small>Back up team, {PACK.terms.items} and settings</small>
            </button>
            <button className="data-tile" onClick={startEmpty}>
              <Icon name="plus" size={20} />
              <b>Start empty</b>
              <small>Clear demo data and add your own team</small>
            </button>
            <button className="data-tile" onClick={resetDemo}>
              <Icon name="reset" size={20} />
              <b>Restore demo</b>
              <small>Bring back the sample team and {PACK.terms.items}</small>
            </button>
          </div>
          <input ref={csvInput} type="file" accept=".csv,text/csv" hidden onChange={(e) => (readFile(e.target.files[0], importDealsCsv), (e.target.value = ''))} />
          <input ref={jsonInput} type="file" accept=".json,application/json" hidden onChange={(e) => (readFile(e.target.files[0], importWorkspace), (e.target.value = ''))} />
          <pre className="code">{`// Push live events from your backend (WebSocket, polling, webhooks…)
MeridianHQ.addDeal({ title: 'CRM Migration', company: 'Acme', value: 4200, owner: 'Emma' })
MeridianHQ.moveDeal('DL-1042', 'Won')        // the owner celebrates on the 3D floor
MeridianHQ.setRepTask('emma', 'calling')   // 'calling' | 'typing'
MeridianHQ.command('Emma, follow up Nimbus Labs')   // natural-language order to the head agent
MeridianHQ.work('sophie')                      // Sophie's AI agent works the next deal
MeridianHQ.importWorkspace({ members, deals })`}</pre>
        </Card>
      </div>

      {editing && <RepEditor key={editing.id} initial={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
