import { useState } from 'react'
import { getStatus } from '../ai/provider'
import { apiFetch } from '../lib/http'
import { session } from '../session'
import { PACK } from '../pack'
import { setState, toast } from '../store'

const TOKEN_KEY = 'meridian-admin-token'

async function call(method, path, token, body) {
  const res = await apiFetch(path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`)
  return data
}

const refreshAi = async () => {
  const info = await getStatus().catch(() => null)
  setState((s) => ({ ai: { ...s.ai, status: info?.configured && info.budget !== 'stopped' ? 'online' : 'offline', model: info?.configured ? info.model : null, provider: info?.configured ? info.label : null, budget: info?.budget ?? 'off' } }))
}

// Lets the client switch from the default Claude key to their own provider and
// key. The key goes to the server and is never shown again (only the last 4
// characters). Needs the deployment's ADMIN_TOKEN.
export default function AiProviderForm({ adminEnabled }) {
  const [open, setOpen] = useState(false)
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY) ?? '')
  const [info, setInfo] = useState(null)
  const [form, setForm] = useState({ provider: 'anthropic', apiKey: '', model: '', baseUrl: '' })
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const preset = info?.providers?.find((p) => p.id === form.provider)

  const run = async (fn) => {
    setBusy(true)
    try {
      await fn()
    } catch (err) {
      toast({ tone: 'info', title: 'AI settings', body: err.message })
    } finally {
      setBusy(false)
    }
  }

  const unlock = () =>
    run(async () => {
      const status = await call('GET', '/api/llm/status', token)
      if (!status.admin) throw new Error('Invalid admin token.')
      sessionStorage.setItem(TOKEN_KEY, token)
      setInfo(status)
      setForm({ provider: status.provider === 'none' ? 'anthropic' : status.provider, apiKey: '', model: status.model ?? '', baseUrl: status.baseUrl ?? '' })
    })

  const save = () =>
    run(async () => {
      setInfo(await call('POST', '/api/admin/llm', token, form).then((s) => ({ ...s, admin: true })))
      setForm((f) => ({ ...f, apiKey: '' }))
      await refreshAi()
      toast({ tone: 'info', title: 'AI provider saved', body: 'Click Test to confirm the key works.' })
    })

  const test = () =>
    run(async () => {
      const out = await call('POST', '/api/admin/llm/test', token)
      toast({ tone: 'win', title: 'AI connection works', body: out.reply })
    })

  const reset = () =>
    run(async () => {
      setInfo(await call('DELETE', '/api/admin/llm', token).then((s) => ({ ...s, admin: true })))
      await refreshAi()
      toast({ tone: 'info', title: 'Back to the server default' })
    })

  if (!open)
    return (
      <button
        className="btn light"
        onClick={() => {
          setOpen(true)
          // Signed-in admins don't need the ADMIN_TOKEN.
          if (session.user?.role === 'admin') unlock()
        }}
      >
        Change AI provider or API key
      </button>
    )

  return (
    <div className="ai-provider">
      {!adminEnabled && !info ? (
        <p className="ai-note">Set <code>ADMIN_TOKEN</code> in the server <code>.env</code> to manage the AI provider here. Until then it is configured with <code>LLM_*</code> variables.</p>
      ) : !info ? (
        <div className="form-grid">
          <label>
            <span>Admin token</span>
            <input type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder="ADMIN_TOKEN from the server .env" />
          </label>
          <button className="btn dark" disabled={busy || !token} onClick={unlock}>
            Unlock
          </button>
        </div>
      ) : (
        <>
          <p className="ai-note">
            Use your own model for {PACK.head.name} and the team. Your key is stored on this server only and is never sent to the browser.
            {info.keyHint ? ` Current key: ${info.keyHint} (${info.source}).` : ''}
          </p>
          <div className="form-grid">
            <label>
              <span>Provider</span>
              <select value={form.provider} onChange={(e) => setForm({ provider: e.target.value, apiKey: '', model: '', baseUrl: '' })}>
                {info.providers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Model</span>
              <input value={form.model} onChange={set('model')} placeholder={preset?.model || 'model name'} />
            </label>
            {(form.provider === 'custom' || form.provider === 'ollama' || form.provider === 'openai') && (
              <label>
                <span>Base URL</span>
                <input value={form.baseUrl} onChange={set('baseUrl')} placeholder={preset?.baseUrl || 'https://your-llm-host/v1'} />
              </label>
            )}
            <label>
              <span>API key{preset && !preset.needsKey ? ' (optional)' : ''}</span>
              <input type="password" autoComplete="off" value={form.apiKey} onChange={set('apiKey')} placeholder={info.keyHint ? 'Leave blank to keep the current key' : 'Paste key'} />
            </label>
          </div>
          <div className="row-actions">
            <button className="btn dark" disabled={busy} onClick={save}>
              Save
            </button>
            <button className="btn light" disabled={busy} onClick={test}>
              Test
            </button>
            <button className="btn light" disabled={busy} onClick={reset}>
              Use server default
            </button>
          </div>
        </>
      )}
    </div>
  )
}
