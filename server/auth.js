// Users, passwords and sessions. No dependencies: scrypt for passwords, an
// HMAC-signed cookie for sessions. Login is switched on by creating the first
// admin (from the Settings page, or ADMIN_PASSWORD in .env).
import crypto from 'node:crypto'
import { readJson, writeJson } from './store.js'

const SESSION_DAYS = 7
const COOKIE = 'mhq_session'
// admin: everything. manager: works on their own rep and the reps that report to them (repId). member: the whole dashboard.
export const ROLES = ['admin', 'manager', 'member']

let users = readJson('users.json', { users: [] }).users
let secret = readJson('secret.json')?.secret
if (!secret) {
  secret = crypto.randomBytes(32).toString('hex')
  writeJson('secret.json', { secret })
}
const save = () => writeJson('users.json', { users })

const hash = (password, salt) => crypto.scryptSync(password, salt, 64).toString('hex')
const safeEqual = (a, b) => {
  const x = Buffer.from(String(a))
  const y = Buffer.from(String(b))
  return x.length === y.length && crypto.timingSafeEqual(x, y)
}
const pub = (u) => ({ id: u.id, username: u.username, name: u.name, role: u.role, repId: u.repId ?? '' })
const clean = (v, max = 60) => String(v ?? '').trim().slice(0, max)

export const authEnabled = () => users.length > 0
export const listUsers = () => users.map(pub)

function checkPassword(p) {
  if (String(p ?? '').length < 8) throw Object.assign(new Error('Use a password of at least 8 characters.'), { status: 400 })
  return String(p)
}

export function createUser({ username, name, password, role = 'member', repId = '' }) {
  const login = clean(username, 40).toLowerCase()
  if (!/^[a-z0-9._-]{2,40}$/.test(login)) throw Object.assign(new Error('Usernames use letters, numbers, dots, dashes and underscores.'), { status: 400 })
  if (users.some((u) => u.username === login)) throw Object.assign(new Error('That username is taken.'), { status: 409 })
  if (!ROLES.includes(role)) throw Object.assign(new Error('Unknown role.'), { status: 400 })
  const salt = crypto.randomBytes(16).toString('hex')
  const user = { id: crypto.randomUUID(), username: login, name: clean(name) || login, role, repId: role === 'manager' ? clean(repId, 80) : '', salt, hash: hash(checkPassword(password), salt) }
  users = [...users, user]
  save()
  return pub(user)
}

const admins = () => users.filter((u) => u.role === 'admin')

export function updateUser(id, { name, role, password, repId }) {
  const user = users.find((u) => u.id === id)
  if (!user) throw Object.assign(new Error('User not found.'), { status: 404 })
  if (role !== undefined) {
    if (!ROLES.includes(role)) throw Object.assign(new Error('Unknown role.'), { status: 400 })
    if (user.role === 'admin' && role !== 'admin' && admins().length < 2) throw Object.assign(new Error('Keep at least one admin.'), { status: 400 })
    user.role = role
  }
  if (name !== undefined) user.name = clean(name) || user.username
  if (repId !== undefined) user.repId = clean(repId, 80)
  if (user.role !== 'manager') user.repId = ''
  if (password) {
    user.salt = crypto.randomBytes(16).toString('hex')
    user.hash = hash(checkPassword(password), user.salt)
  }
  save()
  return pub(user)
}

export function deleteUser(id) {
  const user = users.find((u) => u.id === id)
  if (!user) throw Object.assign(new Error('User not found.'), { status: 404 })
  if (user.role === 'admin' && admins().length < 2) throw Object.assign(new Error('Keep at least one admin.'), { status: 400 })
  users = users.filter((u) => u.id !== id)
  save()
}

export function verifyLogin(username, password) {
  const user = users.find((u) => u.username === clean(username, 40).toLowerCase())
  // Hash even for unknown users so timing does not reveal which names exist.
  const salt = user?.salt ?? '00'.repeat(16)
  const ok = safeEqual(hash(String(password ?? ''), salt), user?.hash ?? '0'.repeat(128))
  return ok && user ? pub(user) : null
}

export const verifyOwn = (id, password) => {
  const user = users.find((u) => u.id === id)
  return Boolean(user) && safeEqual(hash(String(password ?? ''), user.salt), user.hash)
}

// ---- sessions ----
const sign = (body) => crypto.createHmac('sha256', secret).update(body).digest('base64url')

export function sessionCookie(user, secure) {
  const body = Buffer.from(JSON.stringify({ uid: user.id, exp: Date.now() + SESSION_DAYS * 864e5 })).toString('base64url')
  return `${COOKIE}=${body}.${sign(body)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}${secure ? '; Secure' : ''}`
}

export const clearCookie = () => `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`

export function sessionUser(req) {
  const raw = (req.headers.cookie ?? '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`))
  if (!raw) return null
  const [body, sig] = raw.slice(COOKIE.length + 1).split('.')
  if (!body || !sig || !safeEqual(sig, sign(body))) return null
  try {
    const { uid, exp } = JSON.parse(Buffer.from(body, 'base64url').toString())
    const user = exp > Date.now() && users.find((u) => u.id === uid)
    return user ? pub(user) : null
  } catch {
    return null
  }
}

// Optional bootstrap for unattended deployments: ADMIN_PASSWORD in .env makes
// the first admin on startup (once).
if (!users.length && process.env.ADMIN_PASSWORD) {
  try {
    createUser({ username: process.env.ADMIN_USER || 'admin', name: 'Admin', password: process.env.ADMIN_PASSWORD, role: 'admin' })
    console.log(`Created admin user "${process.env.ADMIN_USER || 'admin'}" from ADMIN_PASSWORD.`)
  } catch (err) {
    console.error(`ADMIN_PASSWORD was not used: ${err.message}`)
  }
}
