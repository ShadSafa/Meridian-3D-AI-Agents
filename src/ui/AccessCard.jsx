import { useEffect, useState } from 'react'
import { apiJson } from '../lib/http'
import { session } from '../session'
import { toast } from '../store'
import { Card } from './bits'

const say = (body, tone = 'info') => toast({ tone, title: 'Access', body })
const fail = (err) => say(err.message)

function Field({ label, children }) {
  return (
    <label>
      <span>{label}</span>
      {children}
    </label>
  )
}

function Users() {
  const [users, setUsers] = useState([])
  const [form, setForm] = useState({ name: '', username: '', password: '', role: 'member' })
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const load = () => apiJson('GET', '/api/users').then((d) => setUsers(d.users)).catch(fail)
  useEffect(() => {
    load()
  }, [])

  const run = (fn, done) => async () => {
    try {
      await fn()
      if (done) say(done)
      load()
    } catch (err) {
      fail(err)
    }
  }

  return (
    <>
      <ul className="user-list">
        {users.map((u) => (
          <li key={u.id}>
            <span className="grow">
              <b>{u.name}</b>
              <small>{u.username}</small>
            </span>
            <select value={u.role} onChange={(e) => run(() => apiJson('PATCH', `/api/users/${u.id}`, { role: e.target.value }))()} aria-label={`Role for ${u.name}`}>
              <option value="member">Member</option>
              <option value="admin">Admin</option>
            </select>
            <button
              className="btn light sm"
              onClick={() => {
                const password = window.prompt(`New password for ${u.name} (at least 8 characters):`)
                if (password) run(() => apiJson('PATCH', `/api/users/${u.id}`, { password }), 'Password changed.')()
              }}
            >
              Reset password
            </button>
            {u.id !== session.user?.id && (
              <button className="btn light sm danger" onClick={() => window.confirm(`Remove ${u.name}?`) && run(() => apiJson('DELETE', `/api/users/${u.id}`), `${u.name} removed.`)()}>
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>
      <form
        className="form-grid user-add"
        onSubmit={(e) => {
          e.preventDefault()
          run(async () => {
            await apiJson('POST', '/api/users', form)
            setForm({ name: '', username: '', password: '', role: 'member' })
          }, 'User added.')()
        }}
      >
        <Field label="Name">
          <input value={form.name} onChange={set('name')} />
        </Field>
        <Field label="Username">
          <input value={form.username} onChange={set('username')} autoComplete="off" />
        </Field>
        <Field label="Password">
          <input type="password" value={form.password} onChange={set('password')} autoComplete="new-password" />
        </Field>
        <Field label="Role">
          <select value={form.role} onChange={set('role')}>
            <option value="member">Member</option>
            <option value="admin">Admin</option>
          </select>
        </Field>
        <button className="btn dark" disabled={!form.username || form.password.length < 8}>
          Add user
        </button>
      </form>
    </>
  )
}

function Password() {
  const [form, setForm] = useState({ current: '', next: '' })
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  return (
    <form
      className="form-grid user-add"
      onSubmit={async (e) => {
        e.preventDefault()
        try {
          await apiJson('POST', '/api/password', form)
          setForm({ current: '', next: '' })
          say('Your password was changed.')
        } catch (err) {
          fail(err)
        }
      }}
    >
      <Field label="Current password">
        <input type="password" value={form.current} onChange={set('current')} autoComplete="current-password" />
      </Field>
      <Field label="New password">
        <input type="password" value={form.next} onChange={set('next')} autoComplete="new-password" />
      </Field>
      <button className="btn light" disabled={!form.current || form.next.length < 8}>
        Change password
      </button>
    </form>
  )
}

function TurnOn() {
  const [form, setForm] = useState({ name: '', username: '', password: '' })
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  return (
    <form
      className="form-grid user-add"
      onSubmit={async (e) => {
        e.preventDefault()
        try {
          await apiJson('POST', '/api/setup', form)
          location.reload()
        } catch (err) {
          fail(err)
        }
      }}
    >
      <Field label="Your name">
        <input value={form.name} onChange={set('name')} />
      </Field>
      <Field label="Admin username">
        <input value={form.username} onChange={set('username')} autoComplete="off" />
      </Field>
      <Field label="Password (8+ characters)">
        <input type="password" value={form.password} onChange={set('password')} autoComplete="new-password" />
      </Field>
      <button className="btn dark" disabled={!form.username || form.password.length < 8}>
        Turn on login
      </button>
    </form>
  )
}

// Who can open this dashboard. Needs the Meridian server (shared data and login
// do not exist in browser-only mode).
export default function AccessCard() {
  if (!session.server) return null
  const signOut = async () => {
    await apiJson('POST', '/api/logout').catch(() => {})
    location.reload()
  }
  return (
    <Card className="span-2">
      <div className="card-head">
        <div>
          <h3>Users & access</h3>
          <p>
            {session.auth
              ? `Signed in as ${session.user?.name} (${session.user?.role}). Everyone sees the same team and pipeline.`
              : 'Anyone with the link can open and change this dashboard. Turn on login to require a sign-in.'}
          </p>
        </div>
        {session.auth && (
          <button className="btn light" onClick={signOut}>
            Sign out
          </button>
        )}
      </div>
      {!session.auth && <TurnOn />}
      {session.auth && session.user?.role === 'admin' && <Users />}
      {session.auth && <Password />}
    </Card>
  )
}
