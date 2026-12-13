import { useState } from 'react'
import { DEFAULT_SETTINGS } from './config'
import { apiJson } from './lib/http'

// Shown before the dashboard when login is on and nobody is signed in. It
// deliberately imports nothing from the store, which loads after sign-in.
export default function Login() {
  const [form, setForm] = useState({ username: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await apiJson('POST', '/api/login', form)
      location.reload()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={submit}>
        {DEFAULT_SETTINGS.logo?.light ? <img className="login-logo" src={DEFAULT_SETTINGS.logo.light} alt={DEFAULT_SETTINGS.brand} /> : <h1>{DEFAULT_SETTINGS.brand || 'Meridian HQ'}</h1>}
        <p>Sign in to see your team.</p>
        <label>
          <span>Username</span>
          <input autoFocus autoComplete="username" value={form.username} onChange={set('username')} />
        </label>
        <label>
          <span>Password</span>
          <input type="password" autoComplete="current-password" value={form.password} onChange={set('password')} />
        </label>
        {error && <p className="login-error" role="alert">{error}</p>}
        <button className="btn dark" disabled={busy || !form.username || !form.password}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </div>
  )
}
