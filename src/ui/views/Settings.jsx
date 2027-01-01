import { useRef } from 'react'
import { PACK, cap } from '../../pack'
import { limitOf } from '../../jobs'
import { setState, toast, updateSettings, useStore } from '../../store'
import { recountSales } from '../../crm'
import { fmtMetric } from '../../lib/stats'
import { exportWorkspace, importDealsCsv, importWorkspace, resetDemo, startEmpty } from '../../workspace'
import { Card } from '../bits'
import AccessCard from '../AccessCard'
import AdapterCard from '../AdapterCard'
import HubspotCard from '../HubspotCard'
import IntegrationsCard from '../IntegrationsCard'
import TemplatesCard from '../TemplatesCard'
import AiProviderForm from '../AiProviderForm'
import AiUsageCard from '../AiUsageCard'
import SkillManager from '../SkillManager'
import { session } from '../../session'
import { Choice, Swatches } from '../controls'
import { CHARACTERS, DECOR, DEFAULT_OFFICE, FLOORS, LIGHTS, SEASONS, WALLS, officeOf } from '../../officeLook'
import Icon from '../Icon'
import OrgChart from '../OrgChart'
import HistoryCard from '../HistoryCard'
import { playSfx, setSound } from '../../audio/sfx'
import { useSound } from '../../audio/useSound'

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

// Office sounds: off until someone turns them on. This choice is kept in this browser only.
function SoundCard() {
  const sound = useSound()
  const box = (key, label) => (
    <label className="pe-gate">
      <input type="checkbox" checked={Boolean(sound[key])} disabled={key !== 'on' && !sound.on} onChange={(e) => setSound({ [key]: e.target.checked })} />
      {label}
    </label>
  )
  return (
    <Card>
      <div className="card-head">
        <div>
          <h3>Sounds</h3>
          <p>Short chimes when something needs you, a sale is won or a document is filed. Off by default; saved in this browser</p>
        </div>
      </div>
      <div className="form-grid">
        <div className="field">
          <span>Office sounds</span>
          <div className="choice-checks">
            {box('on', 'On')}
            {box('alerts', 'Alerts (approvals, wins, documents, chat)')}
            {box('ui', 'Screen (zoom and clicks)')}
            {box('ambience', 'Room tone and keyboards')}
          </div>
        </div>
        <div className="field">
          <span>Volume</span>
          <input type="range" min="0.1" max="1" step="0.05" value={sound.volume} onChange={(e) => setSound({ volume: Number(e.target.value) })} />
        </div>
        <div className="field">
          <span>Try them</span>
          <div className="choice-checks">
            {[['approval', 'Approval waiting'], ['win', 'Sale won'], ['approved', 'Approved'], ['rejected', 'Sent back'], ['file', 'Document filed'], ['whoosh', 'Zoom']].map(([k, l]) => (
              <button key={k} className="btn ghost" disabled={!sound.on} onClick={() => playSfx(k)}>
                {l}
              </button>
            ))}
          </div>
        </div>
      </div>
    </Card>
  )
}

// How the 3D office looks: floor, walls, decor, a seasonal dressing and the lighting mood.
function OfficeLookCard() {
  const settings = useStore((s) => s.settings)
  const o = officeOf(settings)
  const set = (patch) => updateSettings({ office: { ...o, ...patch } })
  const row = (label, children) => (
    <div className="field">
      <span>{label}</span>
      {children}
    </div>
  )
  return (
    <Card>
      <div className="card-head">
        <div>
          <h3>Office look</h3>
          <p>How the 3D office looks. Changes show on the floor straight away</p>
        </div>
        <button className="btn ghost" onClick={() => updateSettings({ office: DEFAULT_OFFICE })}>
          Reset
        </button>
      </div>
      <div className="form-grid">
        {row('People', <Choice options={CHARACTERS} value={o.characters} onChange={(characters) => set({ characters })} />)}
        {row('Floor', <Choice options={FLOORS} value={o.floor} onChange={(floor) => set({ floor })} />)}
        {row('Walls', <Choice options={WALLS.map(([k, l]) => [k, l])} value={o.wall} onChange={(wall) => set({ wall })} />)}
        {row('Lighting', <Choice options={LIGHTS} value={o.light} onChange={(light) => set({ light })} />)}
        {row('Seasonal dressing', <Choice options={SEASONS} value={o.season} onChange={(season) => set({ season })} />)}
        {row(
          'Decor',
          <div className="choice-checks">
            {DECOR.map(([k, l]) => (
              <label key={k} className="pe-gate">
                <input type="checkbox" checked={Boolean(o.decor[k])} onChange={(e) => set({ decor: { ...o.decor, [k]: e.target.checked } })} />
                {l}
              </label>
            ))}
          </div>,
        )}
      </div>
    </Card>
  )
}

export default function Settings() {
  const settings = useStore((s) => s.settings)
  const deals = useStore((s) => s.deals)
  const ai = useStore((s) => s.ai)
  const autoCoach = useStore((s) => s.autoCoach)
  const handoffs = useStore((s) => s.settings.skillHandoffs) !== false
  const coachChecks = useStore((s) => s.settings.coachChecks) !== false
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
          <p>Make {settings.brand} yours: brand, AI and data. Changes save automatically in this browser.</p>
        </div>
      </div>

      <div className="settings-grid">
        <div className="col-stack">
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
          <OfficeLookCard />
          <SoundCard />
          <IntegrationsCard />
          <TemplatesCard />
          <HubspotCard />
          <AiUsageCard />
          <Card>
            <div className="card-head">
              <div>
                <h3>Data</h3>
                <p>
                  {deals.length} {PACK.terms.items} {session.server ? 'stored on the server and shared with your team' : 'stored in this browser'}. Import your own CRM export, or connect your backend with the JavaScript API.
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
              <button
                className="data-tile"
                onClick={() => {
                  if (!window.confirm('Set every rep\'s sales and deal count from the won cards that exist now? Figures typed by hand are replaced.')) return
                  const r = recountSales()
                  toast({ tone: 'info', title: 'Sales recalculated', body: `Team total ${fmtMetric(r.was)} → ${fmtMetric(r.now)}` })
                }}
              >
                <Icon name="reset" size={20} />
                <b>Recalculate sales</b>
                <small>Match each rep's total to the won {PACK.terms.items} that exist</small>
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

        <div className="col-stack">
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
              <b>{ai.status === 'online' ? `Connected to ${ai.provider}` : ai.status === 'checking' ? 'Checking the AI service…' : ai.budget === 'stopped' ? 'AI paused: the monthly budget is used up' : ai.problem ? 'Could not check the AI service' : 'No AI provider configured'}</b>
              <small>{ai.model ? `Model: ${ai.model}` : ai.problem ? `The dashboard asked the server for the AI status and got: ${ai.problem}. If this says 401, sign out and in again. Your key is not lost.` : ai.budget === 'stopped' ? `Your API key is still saved. Raise or clear the budget under AI usage below and the AI comes back. ${PACK.coach.name} uses a built-in assistant until then.` : `Set an API key on the server (see docs/LLM-PROVIDERS.md). ${PACK.coach.name} uses a built-in assistant until then.`}</small>
            </div>
          </div>
          <AiProviderForm adminEnabled />
          <label className="toggle-row">
            <span>
              <b>Auto-coach</b>
              <small>{PACK.coach.name} visits a {PACK.terms.worker} who has open {PACK.terms.items}, at most once an hour, with a free built-in tip. Nothing when there are no open {PACK.terms.items}. Click Coach on someone for an AI-written tip.</small>
            </span>
            <span className="switch">
              <input type="checkbox" checked={autoCoach} onChange={(e) => setState({ autoCoach: e.target.checked })} />
              <span />
            </span>
          </label>
          <label className="toggle-row">
            <span>
              <b>{PACK.coach.name} checks work and pairs people up</b>
              <small>{PACK.coach.name} checks each document against the company rules before it reaches your approvals, and suggests a colleague when someone lacks a skill a card needs. Turn off to save AI use.</small>
            </span>
            <span className="switch">
              <input type="checkbox" checked={coachChecks} onChange={(e) => updateSettings({ coachChecks: e.target.checked })} />
              <span />
            </span>
          </label>
          <label className="toggle-row">
            <span>
              <b>Hand work to a colleague with the skill</b>
              <small>When a {PACK.terms.worker} cannot file a document a stage calls for (PDF, PowerPoint, Excel, Word), a free colleague who can does it for them. Off: the document is skipped.</small>
            </span>
            <span className="switch">
              <input type="checkbox" checked={handoffs} onChange={(e) => updateSettings({ skillHandoffs: e.target.checked })} />
              <span />
            </span>
          </label>
          <label className="toggle-row">
            <span>
              <b>Tasks at once</b>
              <small>The most tasks {PACK.head.name}'s team runs side by side on a project or a job that needs several skills (1 to 8). Each AI call still queues, so more than 3 mostly adds waiting time.</small>
            </span>
            <input type="number" min={1} max={8} className="input narrow" value={limitOf(settings)} onChange={(e) => updateSettings({ parallelLimit: Math.max(1, Math.min(8, Number(e.target.value) || 4)) })} />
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
          <div className="toggle-row">
            <span>
              <b>AI pace</b>
              <small>How long a rep waits before working the same {PACK.terms.item} again. A card moves one step per turn, so a shorter wait moves cards faster and uses more AI.</small>
            </span>
            <Choice
              options={[
                ['1', '1 min'],
                ['5', '5 min'],
                ['15', '15 min'],
                ['30', '30 min'],
                ['60', '1 hour'],
              ]}
              value={String(settings.aiPaceMinutes ?? 60)}
              onChange={(v) => updateSettings({ aiPaceMinutes: Number(v) })}
            />
          </div>
          <label className="toggle-row">
            <span>
              <b>Partner commissions</b>
              <small>Track the partner who referred a {PACK.terms.item}, the commission rate and when it is paid. {PACK.head.name} flags missing rates and commissions left unpaid after the client paid. Off for now.</small>
            </span>
            <span className="switch">
              <input type="checkbox" checked={Boolean(settings.partnerCommissions)} onChange={(e) => updateSettings({ partnerCommissions: e.target.checked })} />
              <span />
            </span>
          </label>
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

        <Card>
          <div className="card-head">
            <div>
              <h3>Company skills</h3>
              <p>Rules, regulations and know-how that every agent follows, {PACK.head.name} and {PACK.coach.name} included.</p>
            </div>
          </div>
          <SkillManager kind="company" skills={settings.skills ?? []} onChange={(skills) => updateSettings({ skills })} />
        </Card>
          <AccessCard />
          {session.server && (!session.auth || session.user?.role === 'admin') && <HistoryCard />}
          <AdapterCard />
        </div>

      </div>

      <OrgChart />

    </div>
  )
}
