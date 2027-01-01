import { useEffect, useState } from 'react'
import { apiJson } from '../lib/http'
import { session } from '../session'
import { toast, useStore } from '../store'
import { Card } from './bits'
import EditModal from './EditModal'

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
  const members = useStore((s) => s.members)
  const repName = (id) => members.find((m) => m.id === id)?.name
  const [users, setUsers] = useState([])
  const [editing, setEditing] = useState(null) // null | a user to edit | a blank user to add
  const setEdit = (k) => (e) => setEditing((f) => ({ ...f, [k]: e.target.value }))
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
              <small>
                {u.username} · {u.role === 'admin' ? 'Admin' : u.role === 'manager' ? `Manager${repName(u.repId) ? ` of ${repName(u.repId)}'s team` : ' (no rep chosen yet)'}` : 'Member'}
              </small>
            </span>
            <button className="btn light sm" onClick={() => setEditing({ ...u, password: '' })}>
              Edit
            </button>
            {u.id !== session.user?.id && (
              <button className="btn light sm danger" onClick={() => window.confirm(`Remove ${u.name}?`) && run(() => apiJson('DELETE', `/api/users/${u.id}`), `${u.name} removed.`)()}>
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>
      <button className="btn dark" onClick={() => setEditing({ name: '', username: '', password: '', role: 'member', repId: '' })}>
        Add a user
      </button>

      {editing && (
        <EditModal title={editing.id ? `Edit ${editing.name}` : 'Add a user'} subtitle={editing.id ? 'Change the role, or set a new password.' : 'They sign in with this username and password.'} onClose={() => setEditing(null)}>
          <form
            className="form-grid"
            onSubmit={(e) => {
              e.preventDefault()
              run(async () => {
                if (editing.id) {
                  const patch = { role: editing.role, repId: editing.role === 'manager' ? editing.repId ?? '' : '' }
                  if (editing.password) patch.password = editing.password
                  await apiJson('PATCH', `/api/users/${editing.id}`, patch)
                } else await apiJson('POST', '/api/users', editing)
                setEditing(null)
              }, editing.id ? 'User saved.' : 'User added.')()
            }}
          >
            {!editing.id && (
              <>
                <Field label="Name">
                  <input autoFocus value={editing.name} onChange={setEdit('name')} />
                </Field>
                <Field label="Username">
                  <input value={editing.username} onChange={setEdit('username')} autoComplete="off" />
                </Field>
              </>
            )}
            <Field label={editing.id ? 'New password (leave empty to keep the current one)' : 'Password (at least 8 characters)'}>
              <input type="password" value={editing.password} onChange={setEdit('password')} autoComplete="new-password" />
            </Field>
            <Field label="Role">
              <select value={editing.role} onChange={setEdit('role')}>
                <option value="member">Member (the whole dashboard)</option>
                <option value="manager">Manager (their rep and the reps that report to them)</option>
                <option value="admin">Admin</option>
              </select>
            </Field>
            {editing.role === 'manager' && (
              <Field label="Their rep (they work on this rep and everyone who reports to them)">
                <select value={editing.repId ?? ''} onChange={setEdit('repId')}>
                  <option value="">Choose a rep…</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} · {m.role}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <div className="add-course-actions span-2">
              <button type="button" className="btn light sm" onClick={() => setEditing(null)}>
                Cancel
              </button>
              <button className="btn dark sm" disabled={editing.id ? Boolean(editing.password) && editing.password.length < 8 : !editing.username || editing.password.length < 8}>
                {editing.id ? 'Save' : 'Add user'}
              </button>
            </div>
          </form>
        </EditModal>
      )}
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
    <Card>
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
