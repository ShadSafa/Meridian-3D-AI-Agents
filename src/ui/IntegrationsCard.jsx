import { useEffect, useState } from 'react'
import { apiJson } from '../lib/http'
import { updateSettings, useStore } from '../store'
import { Card } from './bits'
import EditModal from './EditModal'

const SOCIAL = [
  ['linkedin', 'LinkedIn', 'LINKEDIN_TOKEN'],
  ['instagram', 'Instagram', 'INSTAGRAM_TOKEN'],
  ['facebook', 'Facebook', 'FACEBOOK_TOKEN'],
  ['x', 'X (Twitter)', 'X_TOKEN'],
  ['tiktok', 'TikTok', 'TIKTOK_TOKEN'],
  ['youtube', 'YouTube', 'YOUTUBE_TOKEN'],
]

const Dot = ({ on }) => <span className={`int-dot${on ? ' on' : ''}`}>{on ? 'Connected on the server' : 'Not connected'}</span>

function IntegrationsModal({ onClose }) {
  const saved = useStore((s) => s.settings.integrations) ?? {}
  const [status, setStatus] = useState(null)
  useEffect(() => {
    apiJson('GET', '/api/integrations').then(setStatus).catch(() => setStatus({ offline: true }))
  }, [])
  const set = (patch) => updateSettings({ integrations: { ...saved, ...patch } })
  const social = saved.social ?? {}
  const setSocial = (id, patch) => set({ social: { ...social, [id]: { ...(social[id] ?? {}), ...patch } } })
  return (
    <EditModal title="Integrations" subtitle="What is connected, and what may be sent out. Keys and passwords never go here: they are typed into the server's .env file." onClose={onClose} wide>
      <div className="int-body">
        <section>
          <h4>Email to clients</h4>
          <p className="muted">
            Server: <Dot on={status?.email?.smtp} />. To connect it, add SMTP_HOST, SMTP_USER, SMTP_PASS and SMTP_FROM to the server's .env and restart.
          </p>
          <label className="check">
            <input type="checkbox" checked={saved.emailSend === true} onChange={(e) => set({ emailSend: e.target.checked })} />
            <span>Allow approved emails to be sent from here</span>
          </label>
          <div className="form-grid">
            <label>
              <span>Sender name</span>
              <input value={saved.fromName ?? ''} onChange={(e) => set({ fromName: e.target.value })} />
            </label>
            <label>
              <span>Reply-to address</span>
              <input value={saved.replyTo ?? ''} onChange={(e) => set({ replyTo: e.target.value })} />
            </label>
          </div>
        </section>
        <section>
          <h4>Social media</h4>
          <p className="muted">Posts are written by the content team and stay as drafts until you approve each one.</p>
          <ul className="int-list">
            {SOCIAL.map(([id, label, key]) => (
              <li key={id}>
                <label className="check">
                  <input type="checkbox" checked={social[id]?.enabled === true} onChange={(e) => setSocial(id, { enabled: e.target.checked })} />
                  <span>{label}</span>
                </label>
                <Dot on={status?.social?.[id]} />
                <code>{key}</code>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h4>Other connections</h4>
          <ul className="int-list">
            <li>
              <span>AI provider</span>
              <Dot on={status?.ai} />
            </li>
            <li>
              <span>HubSpot (read only)</span>
              <Dot on={status?.hubspot} />
            </li>
          </ul>
        </section>
        <p className="muted">
          Important: sending email and publishing posts are not built yet. These switches record your choice for when they are. Until then nothing leaves the app, and every document and email still waits for your approval.
        </p>
        <div className="form-actions">
          <button type="button" className="btn primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </EditModal>
  )
}

export default function IntegrationsCard() {
  const [open, setOpen] = useState(false)
  return (
    <Card>
      <div className="card-head">
        <div>
          <h3>Integrations</h3>
          <p>Email to clients, social media accounts and the other services the app connects to.</p>
        </div>
        <button type="button" className="btn" onClick={() => setOpen(true)}>
          Configure integrations
        </button>
      </div>
      {open && <IntegrationsModal onClose={() => setOpen(false)} />}
    </Card>
  )
}
