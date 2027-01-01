import { useEffect, useState } from 'react'
import { wouldLoop } from '../lib/scope'
import { createPortal } from 'react-dom'
import { TONES, newKpi, presetFor, sourcesFor } from '../agentCfg'
import { ACCESSORIES, BEARDS, DESK_ITEMS, EXTRAS, GENDERS, HAIR_COLORS, HAIR_STYLES, forGender, LOOK_PRESETS, OUTFITS, SHIRT_COLORS, SKIN_TONES, randomLook } from '../data/looks'
import { PACK, cap } from '../pack'
import { closeConfig, findMember, getState, saveAgentOverride, setState, toast, useStore } from '../store'
import { fmtMetric } from '../lib/stats'
import { usePortalTarget } from '../lib/usePortalTarget'
import CharacterPreview from './CharacterPreview'
import { Choice, Swatches } from './controls'
import Icon from './Icon'
import { metric } from '../metrics'
import { starterSkills } from '../starters'
import SkillManager from './SkillManager'

const TABS = {
  member: [['profile', 'Profile'], ['kpis', 'KPIs'], ['skills', 'Skills'], ['look', 'Look'], ['behaviour', 'Behaviour'], ['model', 'AI model']],
  head: [['profile', 'Profile'], ['skills', 'Skills'], ['look', 'Look'], ['behaviour', 'Behaviour'], ['model', 'AI model']],
  coach: [['profile', 'Profile'], ['skills', 'Skills'], ['behaviour', 'Behaviour'], ['model', 'AI model']],
}
const POSES = [['wave', 'Wave'], ['talk', 'On call'], ['champion', 'Cheer'], ['walk', 'Walk'], ['smokeStand', 'Smoke']]

// What each kind of agent starts from when the popup opens.
function initialDraft(config) {
  if (config.kind === 'member') return config.draft ?? { ...findMember(config.id) }
  const { agents } = getState().settings
  if (config.kind === 'head')
    // The card shows the name and role the office uses (an old saved default such as the previous head name is already replaced there).
    return { look: { ...PACK.head.look }, tone: '', instructions: '', model: '', temperature: 0.5, skills: starterSkills('head'), ...agents?.head, name: PACK.head.name, role: PACK.head.role }
  return { name: PACK.coach.name, tone: '', instructions: '', model: '', temperature: 0.9, skills: starterSkills('coach'), ...agents?.coach }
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

function Field({ label, children }) {
  return (
    <label>
      <span>{label}</span>
      {children}
    </label>
  )
}

// Core figures the dashboard's charts use, plus any extra KPIs for this role.
function KpiTab({ draft, set }) {
  const kpis = draft.kpis ?? []
  const preset = presetFor(draft.role)
  const update = (id, patch) => set('kpis')(kpis.map((k) => (k.id === id ? { ...k, ...patch } : k)))
  const missing = preset?.[2].filter((p) => !kpis.some((k) => k.label === p.label)) ?? []
  return (
    <>
      <div className="cfg-section">
        <h4>Core figures</h4>
        <p className="hint">These drive the leaderboard, charts and the agent's progress ring.</p>
        <div className="form-grid">
          <Field label={metric().targetLabel}>
            <input type="number" min="0" step="1000" value={draft.target} onChange={(e) => set('target')(e.target.value)} />
          </Field>
          <Field label={`${metric().short} this month (${fmtMetric(draft.sales)})`}>
            <input type="number" min="0" step="100" value={draft.sales} onChange={(e) => set('sales')(Number(e.target.value) || 0)} />
          </Field>
          <Field label={`${cap(PACK.terms.items)} ${metric().wonWord}`}>
            <input type="number" min="0" value={draft.deals} onChange={(e) => set('deals')(Number(e.target.value) || 0)} />
          </Field>
          <Field label={`${metric().callsLabel} made`}>
            <input type="number" min="0" value={draft.calls} onChange={(e) => set('calls')(Number(e.target.value) || 0)} />
          </Field>
        </div>
      </div>

      <div className="cfg-section">
        <h4>
          Role KPIs{preset ? <span className="chip-note"> · suggested for {preset[1]}</span> : null}
        </h4>
        {kpis.length === 0 && <p className="hint">No extra KPIs yet. Add the figures this agent should be measured on.</p>}
        {kpis.map((k) => (
          <div key={k.id} className="kpi-block">
            <div className="kpi-row">
              <input className="text-input" placeholder="KPI name" value={k.label} onChange={(e) => update(k.id, { label: e.target.value })} aria-label="KPI name" />
              <select className="text-input" value={k.unit} onChange={(e) => update(k.id, { unit: e.target.value, source: sourcesFor(e.target.value).some(([s]) => s === k.source) ? k.source : '' })} aria-label="Unit">
                <option value="number">Number</option>
                <option value="money">Money</option>
                <option value="percent">Percent</option>
              </select>
              <input className="text-input" type="number" min="0" value={k.value} onChange={(e) => update(k.id, { value: Number(e.target.value) || 0 })} aria-label="Current value" title="Current value" />
              <input className="text-input" type="number" min="0" value={k.target} onChange={(e) => update(k.id, { target: Number(e.target.value) || 0 })} aria-label="Target" title="Target" />
              <button type="button" className="icon-btn ghost" onClick={() => set('kpis')(kpis.filter((x) => x.id !== k.id))} aria-label={`Remove ${k.label || 'KPI'}`}>
                <Icon name="x" size={16} />
              </button>
            </div>
            {sourcesFor(k.unit).length > 0 && (
              <label className="kpi-src">
                <span>Updates from</span>
                <select className="text-input" value={k.source ?? ''} onChange={(e) => update(k.id, { source: e.target.value })} aria-label="Update automatically from">
                  <option value="">Manual entry</option>
                  {sourcesFor(k.unit).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label} (automatic)
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        ))}
        {kpis.length > 0 && <p className="hint">Columns: name · unit · current · target. Automatic KPIs count up as this agent works, and the agent steers toward the one furthest behind.</p>}
        <div className="cfg-actions">
          <button type="button" className="btn light sm" onClick={() => set('kpis')([...kpis, newKpi()])}>
            <Icon name="plus" size={14} /> Add KPI
          </button>
          {missing.length > 0 && (
            <button type="button" className="btn soft sm" onClick={() => set('kpis')([...kpis, ...missing.map((p) => newKpi(p))])}>
              <Icon name="sparkle" size={14} /> Add {preset[1]} KPIs
            </button>
          )}
        </div>
      </div>
    </>
  )
}

// What the agent knows how to do: SKILL.md files that go into its prompts. For a
// team member, the win-rate multiplier also lives here: it decides how often
// the agent closes at the final stage.
function SkillsTab({ draft, set, kind }) {
  return (
    <>
      {kind === 'member' && <Range label="Overall skill" hint={`How often this agent wins a ${PACK.terms.item} at the final stage.`} min={0.5} max={1.5} step={0.05} value={draft.skill} onChange={set('skill')} format={(v) => v.toFixed(2)} />}
      <SkillManager skills={draft.skills ?? []} onChange={set('skills')} kind={kind} />
    </>
  )
}

function AgentConfigForm({ config }) {
  const { kind } = config
  const isMember = kind === 'member'
  const [draft, setDraft] = useState(() => initialDraft(config))
  const [tab, setTab] = useState('profile')
  const [pose, setPose] = useState(() => (isMember && config.id && getState().members.find((m) => m.id === config.id)?.smoker !== false ? 'smokeStand' : 'wave'))
  const models = useStore((s) => s.ai.models)
  const defaultModel = useStore((s) => s.ai.model)
  const demo = useStore((s) => Boolean(s.settings.demo))
  const set = (key) => (value) => setDraft((d) => ({ ...d, [key]: value }))
  const setLook = (key) => (value) => setDraft((d) => ({ ...d, look: { ...d.look, [key]: value } }))
  const isNew = isMember && !getState().members.some((m) => m.id === draft.id)
  const look = isMember ? draft : draft.look ?? {}
  // Applies a whole look at once (a preset or a random one), keeping the name, role and team colour unless the preset sets a colour.
  const applyLook = (patch) => (isMember ? setDraft((d) => ({ ...d, ...patch })) : setDraft((d) => ({ ...d, look: { ...d.look, ...patch } })))
  const setLookKey = isMember ? set : setLook

  const title = isNew ? `Add a ${PACK.terms.worker}` : `Configure ${draft.name || 'agent'}`
  const subtitle = isMember ? draft.role : kind === 'head' ? 'Head agent' : 'Coach'

  const save = () => {
    if (isMember) {
      const rep = { ...draft, name: draft.name.trim() || `New ${PACK.terms.worker}`, target: Number(draft.target) || 0, accessory: draft.accessory || null }
      setState((s) => ({ members: isNew ? [...s.members, rep] : s.members.map((m) => (m.id === rep.id ? { ...m, ...rep, ...(rep.name !== m.name ? { nameKept: true } : {}) } : m)) }))
      toast({ tone: 'info', title: isNew ? `${rep.name} joined the team` : `${rep.name} updated` })
    } else {
      // Typing a name other than the pack's (even an old default such as the previous head name) means you want it kept.
      saveAgentOverride(kind, kind === 'head' && draft.name?.trim() && draft.name.trim() !== PACK.head.name ? { ...draft, nameKept: true } : draft)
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
            <CharacterPreview member={look} pose={pose === 'smokeStand' && !(isMember && look.smoker !== false) ? 'wave' : pose} />
            <div className="segmented small">
              {POSES.filter(([k]) => k !== 'smokeStand' || (isMember && look.smoker !== false)).map(([k, l]) => (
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
                <label>
                  <span>Reports to</span>
                  <select value={draft.reportsTo ?? ''} onChange={(e) => set('reportsTo')(e.target.value || null)}>
                    <option value="">Nobody (reports to the boss)</option>
                    {getState().members.filter((m) => m.id !== draft.id && !wouldLoop(getState().members, draft.id, m.id)).map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} · {m.role}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {isMember && (
                <div className="field span-all">
                  <span>Gender</span>
                  <Choice options={GENDERS} value={draft.gender ?? ''} onChange={set('gender')} />
                  <small className="muted">Set by you. It narrows the look choices (for example a ghutra or beard for men, a hijab or abaya for women).</small>
                </div>
              )}
              {isMember && (
                <div className="field span-all">
                  <span>Desk activity</span>
                  {demo ? (
                    <Choice
                      options={[
                        ['typing', 'Working at the desk'],
                        ['calling', 'On the phone'],
                      ]}
                      value={draft.task}
                      onChange={set('task')}
                    />
                  ) : (
                    <small className="muted">Shown automatically: on the phone while a call is logged as live on a card (Calls tab), at the desk otherwise.</small>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'kpis' && isMember && <KpiTab draft={draft} set={set} />}
          {tab === 'skills' && <SkillsTab draft={draft} set={set} kind={kind} />}

          {tab === 'look' && (
            <>
              <div className="field">
                <span>Quick looks</span>
                <div className="look-presets">
                  {LOOK_PRESETS.map(([label, preset]) => (
                    <button key={label} type="button" className="btn soft" onClick={() => applyLook(preset)}>
                      {label}
                    </button>
                  ))}
                  <button type="button" className="btn ghost" onClick={() => applyLook(randomLook(look.gender))}>
                    <Icon name="sparkle" size={14} /> Randomize
                  </button>
                </div>
              </div>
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
                <Choice options={forGender(HAIR_STYLES, look.gender)} value={look.hair} onChange={setLookKey('hair')} />
              </div>
              <div className="look-row">
                <div className="field">
                  <span>{look.hair === 'hijab' ? 'Hijab colour' : look.hair === 'ghutra' ? 'Ghutra colour' : look.hair === 'shemagh' ? 'Hair colour (hidden)' : 'Hair colour'}</span>
                  <Swatches label="Hair colour" colors={HAIR_COLORS} value={look.hairColor} onChange={setLookKey('hairColor')} />
                </div>
                {isMember && (
                  <div className="field smoker-field">
                    <span>Smoker</span>
                    <label className="switch" title="Smokes a cigarette when resting on the couch">
                      <input type="checkbox" checked={look.smoker !== false} onChange={(e) => set('smoker')(e.target.checked)} />
                      <span />
                    </label>
                    {look.smoker !== false && (
                      <Choice
                        options={[
                          ['cigarette', 'Cigarette'],
                          ['vape', 'Vape'],
                        ]}
                        value={look.smokeType === 'vape' ? 'vape' : 'cigarette'}
                        onChange={setLookKey('smokeType')}
                      />
                    )}
                    {look.smoker !== false && (
                      <Choice
                        options={[
                          ['white', 'White'],
                          ['brown', 'Brown'],
                        ]}
                        value={look.cigarette === 'brown' ? 'brown' : 'white'}
                        onChange={setLookKey('cigarette')}
                      />
                    )}
                  </div>
                )}
              </div>
              <div className="field">
                <span>Outfit</span>
                <Choice options={forGender(OUTFITS, look.gender)} value={look.outfit} onChange={setLookKey('outfit')} />
              </div>
              <div className="field">
                <span>Accessory</span>
                <Choice options={ACCESSORIES} value={look.accessory} onChange={(v) => setLookKey('accessory')(v || null)} />
              </div>
              {look.hair !== 'hijab' && (
                <div className="field">
                  <span>Facial hair</span>
                  <Choice options={forGender(BEARDS, look.gender)} value={look.beard ?? ''} onChange={setLookKey('beard')} />
                </div>
              )}
              <div className="field">
                <span>Extras</span>
                <div className="choice-checks">
                  {EXTRAS.map(([k, l]) => (
                    <label key={k} className="pe-gate">
                      <input type="checkbox" checked={(look.extras ?? []).includes(k)} onChange={(e) => setLookKey('extras')(e.target.checked ? [...(look.extras ?? []), k] : (look.extras ?? []).filter((x) => x !== k))} />
                      {l}
                    </label>
                  ))}
                </div>
              </div>
              {isMember && (
                <div className="field">
                  <span>Desk item</span>
                  <Choice options={DESK_ITEMS} value={look.deskItem ?? ''} onChange={setLookKey('deskItem')} />
                </div>
              )}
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
