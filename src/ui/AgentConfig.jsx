import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { TONES } from '../agentCfg'
import { ACCESSORIES, HAIR_COLORS, HAIR_STYLES, OUTFITS, SHIRT_COLORS, SKIN_TONES } from '../data/looks'
import { PACK } from '../pack'
import { closeConfig, findMember, getState, saveAgentOverride, setState, toast, useStore } from '../store'
import { fmtMoney } from '../lib/stats'
import { usePortalTarget } from '../lib/usePortalTarget'
import CharacterPreview from './CharacterPreview'
import { Choice, Swatches } from './controls'
import Icon from './Icon'

const TABS = {
  member: [['profile', 'Profile'], ['look', 'Look'], ['behaviour', 'Behaviour'], ['model', 'AI model']],
  head: [['profile', 'Profile'], ['look', 'Look'], ['behaviour', 'Behaviour'], ['model', 'AI model']],
  coach: [['profile', 'Profile'], ['behaviour', 'Behaviour'], ['model', 'AI model']],
}
const POSES = [['wave', 'Wave'], ['talk', 'On call'], ['champion', 'Cheer'], ['walk', 'Walk']]

// What each kind of agent starts from when the popup opens.
function initialDraft(config) {
  if (config.kind === 'member') return config.draft ?? { ...findMember(config.id) }
  const { agents } = getState().settings
  if (config.kind === 'head')
    return { name: PACK.head.name, role: PACK.head.role, look: { ...PACK.head.look }, tone: '', instructions: '', model: '', temperature: 0.5, ...agents?.head }
  return { name: PACK.coach.name, tone: '', instructions: '', model: '', temperature: 0.9, ...agents?.coach }
}

function Range({ label, hint, value, min, max, step, onChange, format = (v) => v }) {
  return (
    <label className="range">
      <span>
        {label} <b>{format(value)}</b>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      {hint && <small>{hint}</small>}
    </label>
  )
}

function Toggle({ label, hint, checked, onChange }) {
  return (
    <label className="toggle-row">
      <span>
        <b>{label}</b>
        {hint && <small>{hint}</small>}
      </span>
      <span className="switch">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span />
      </span>
    </label>
  )
}

function AgentConfigForm({ config }) {
  const { kind } = config
  const isMember = kind === 'member'
  const [draft, setDraft] = useState(() => initialDraft(config))
  const [tab, setTab] = useState('profile')
  const [pose, setPose] = useState('wave')
  const models = useStore((s) => s.ai.models)
  const defaultModel = useStore((s) => s.ai.model)
  const set = (key) => (value) => setDraft((d) => ({ ...d, [key]: value }))
  const setLook = (key) => (value) => setDraft((d) => ({ ...d, look: { ...d.look, [key]: value } }))
  const isNew = isMember && !getState().members.some((m) => m.id === draft.id)
  const look = isMember ? draft : draft.look ?? {}
  const setLookKey = isMember ? set : setLook

  const title = isNew ? `Add a ${PACK.terms.worker}` : `Configure ${draft.name || 'agent'}`
  const subtitle = isMember ? draft.role : kind === 'head' ? 'Head agent' : 'Coach'

  const save = () => {
    if (isMember) {
      const rep = { ...draft, name: draft.name.trim() || `New ${PACK.terms.worker}`, target: Number(draft.target) || 0, accessory: draft.accessory || null }
      setState((s) => ({ members: isNew ? [...s.members, rep] : s.members.map((m) => (m.id === rep.id ? { ...m, ...rep } : m)) }))
      toast({ tone: 'info', title: isNew ? `${rep.name} joined the team` : `${rep.name} updated` })
    } else {
      saveAgentOverride(kind, draft)
      toast({ tone: 'info', title: `${draft.name || (kind === 'head' ? PACK.head.name : PACK.coach.name)} updated` })
    }
    closeConfig()
  }

  const resetHeadOrCoach = () => {
    saveAgentOverride(kind, null)
    closeConfig()
    toast({ tone: 'info', title: 'Back to the pack defaults' })
  }

  const showPreview = tab === 'look' && kind !== 'coach'

  return (
    <div className="modal studio agent-config" role="dialog" aria-label={title}>
      <header>
        <div>
          <h3>{title}</h3>
          <p>{subtitle}</p>
        </div>
        <button type="button" className="icon-btn ghost" onClick={closeConfig} aria-label="Close">
          <Icon name="x" size={18} />
        </button>
      </header>

      <div className="segmented small cfg-tabs" role="tablist">
        {TABS[kind].map(([key, label]) => (
          <button key={key} role="tab" aria-selected={tab === key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>
            {label}
          </button>
        ))}
      </div>

      <div className={showPreview ? 'studio-body' : 'cfg-body'}>
        {showPreview && (
          <div className="studio-preview">
            <CharacterPreview member={look} pose={pose} />
            <div className="segmented small">
              {POSES.map(([k, l]) => (
                <button key={k} className={pose === k ? 'active' : ''} onClick={() => setPose(k)}>
                  {l}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="studio-form">
          {tab === 'profile' && (
            <div className="form-grid">
              <label>
                <span>Name</span>
                <input value={draft.name ?? ''} onChange={(e) => set('name')(e.target.value)} />
              </label>
              {kind !== 'coach' && (
                <label>
                  <span>Role</span>
                  <input value={draft.role ?? ''} onChange={(e) => set('role')(e.target.value)} />
                </label>
              )}
              {isMember && (
                <>
                  <label>
                    <span>Monthly target</span>
                    <input type="number" min="0" step="1000" value={draft.target} onChange={(e) => set('target')(e.target.value)} />
                  </label>
                  <label>
                    <span>Sales this month ({fmtMoney(draft.sales)})</span>
                    <input type="number" min="0" step="100" value={draft.sales} onChange={(e) => set('sales')(Number(e.target.value) || 0)} />
                  </label>
                  <label>
                    <span>Won this month</span>
                    <input type="number" min="0" value={draft.deals} onChange={(e) => set('deals')(Number(e.target.value) || 0)} />
                  </label>
                  <label>
                    <span>Calls made</span>
                    <input type="number" min="0" value={draft.calls} onChange={(e) => set('calls')(Number(e.target.value) || 0)} />
                  </label>
                </>
              )}
              {isMember && (
                <div className="field span-all">
                  <span>Desk activity</span>
                  <Choice
                    options={[
                      ['typing', 'Working at the desk'],
                      ['calling', 'On the phone'],
                    ]}
                    value={draft.task}
                    onChange={set('task')}
                  />
                </div>
              )}
            </div>
          )}

          {tab === 'look' && (
            <>
              {isMember && (
                <div className="field">
                  <span>Team colour</span>
                  <Swatches label="Team colour" colors={SHIRT_COLORS} value={look.color} onChange={setLookKey('color')} />
                </div>
              )}
              {!isMember && (
                <div className="field">
                  <span>Outfit colour</span>
                  <Swatches label="Outfit colour" colors={SHIRT_COLORS} value={look.color} onChange={setLookKey('color')} />
                </div>
              )}
              <div className="field">
                <span>Skin tone</span>
                <Swatches label="Skin tone" colors={SKIN_TONES} value={look.skin} onChange={setLookKey('skin')} />
              </div>
              <div className="field">
                <span>Hair</span>
                <Choice options={HAIR_STYLES} value={look.hair} onChange={setLookKey('hair')} />
              </div>
              <div className="field">
                <span>{look.hair === 'hijab' ? 'Hijab colour' : 'Hair colour'}</span>
                <Swatches label="Hair colour" colors={HAIR_COLORS} value={look.hairColor} onChange={setLookKey('hairColor')} />
              </div>
              <div className="field">
                <span>Outfit</span>
                <Choice options={OUTFITS} value={look.outfit} onChange={setLookKey('outfit')} />
              </div>
              <div className="field">
                <span>Accessory</span>
                <Choice options={ACCESSORIES} value={look.accessory} onChange={(v) => setLookKey('accessory')(v || null)} />
              </div>
            </>
          )}

          {tab === 'behaviour' && (
            <>
              {isMember && (
                <>
                  <Toggle label="Active" hint={`Paused agents sit at their desk and take no ${PACK.terms.items}.`} checked={draft.active !== false} onChange={set('active')} />
                  <div className="field">
                    <span>Autonomy</span>
                    <Choice
                      options={[
                        ['inherit', 'Office default'],
                        ['auto', 'Act on their own'],
                        ['approve', 'Ask me first'],
                      ]}
                      value={draft.autonomy ?? 'inherit'}
                      onChange={set('autonomy')}
                    />
                    <small className="hint">Whether this agent moves a {PACK.terms.item} on its own or waits for your approval.</small>
                  </div>
                  <Range label="Skill" hint={`How often this agent wins a ${PACK.terms.item} at the final stage.`} min={0.5} max={1.5} step={0.05} value={draft.skill} onChange={set('skill')} format={(v) => v.toFixed(2)} />
                </>
              )}
              <div className="field">
                <span>Tone of voice</span>
                <Choice options={TONES} value={draft.tone ?? ''} onChange={set('tone')} />
              </div>
              <label className="field">
                <span>Custom instructions</span>
                <textarea
                  rows={5}
                  value={draft.instructions ?? ''}
                  placeholder={
                    isMember
                      ? `e.g. Focus on ${PACK.terms.clients} in healthcare. Always mention our 30-day guarantee. Never offer discounts.`
                      : kind === 'head'
                        ? 'e.g. Keep answers under two sentences. Always ask before reassigning an item.'
                        : 'e.g. Be blunt. Focus on follow-up speed rather than call volume.'
                  }
                  onChange={(e) => set('instructions')(e.target.value)}
                />
                <small className="hint">Added to every prompt this agent uses. Plain English.</small>
              </label>
              {isMember && (
                <label className="field">
                  <span>Email sign-off</span>
                  <input className="text-input" value={draft.signature ?? ''} placeholder={`${draft.name || 'Name'}, ${draft.role || 'Role'}`} onChange={(e) => set('signature')(e.target.value)} />
                </label>
              )}
            </>
          )}

          {tab === 'model' && (
            <>
              <div className="field">
                <span>Model</span>
                {models.length ? (
                  <select className="text-input" value={draft.model ?? ''} onChange={(e) => set('model')(e.target.value)}>
                    <option value="">Office default{defaultModel ? ` (${defaultModel})` : ''}</option>
                    {models.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="ai-note">
                    This agent uses the office model{defaultModel ? ` (${defaultModel})` : ''}. To let agents pick their own, list the allowed models in <code>LLM_ALLOWED_MODELS</code> on the server.
                  </div>
                )}
              </div>
              <Range
                label="Creativity"
                hint="Low is steady and predictable; high is more varied."
                min={0}
                max={1}
                step={0.05}
                value={draft.temperature ?? 0.7}
                onChange={set('temperature')}
                format={(v) => v.toFixed(2)}
              />
            </>
          )}
        </div>
      </div>

      <footer>
        {!isMember && (
          <button type="button" className="btn light" style={{ marginRight: 'auto' }} onClick={resetHeadOrCoach}>
            Reset to defaults
          </button>
        )}
        <button type="button" className="btn light" onClick={closeConfig}>
          Cancel
        </button>
        <button type="button" className="btn dark" onClick={save}>
          <Icon name="check" size={16} />
          {isNew ? 'Add to team' : 'Save changes'}
        </button>
      </footer>
    </div>
  )
}

// The popup behind right-click → Config (and Settings → Config).
export default function AgentConfig() {
  const config = useStore((s) => s.config)
  const portal = usePortalTarget()
  const open = Boolean(config)
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && closeConfig()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])
  if (!config) return null
  if (config.kind === 'member' && !config.draft && !findMember(config.id)) return null
  return createPortal(
    <div className="modal-layer" onPointerDown={(e) => e.target === e.currentTarget && closeConfig()}>
      <AgentConfigForm key={`${config.kind}:${config.id ?? config.draft?.id}`} config={config} />
    </div>,
    portal,
  )
}
