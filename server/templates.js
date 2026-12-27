// A shared folder of document templates (PPTX, DOCX, XLSX, MD, PDF): DATA_DIR/templates.
// Reps and the document maker can take slides or sections from these. Plain files, so they can also be
// copied in over the server (scp) and show up in the list.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DATA_DIR } from './store.js'

const DIR = path.join(DATA_DIR, 'templates')
// Starter templates shipped with the app (server/starter-templates) are copied into the folder once, so they can be
// edited. A file the company has removed or changed is never put back: the names already copied are remembered.
const STARTERS = path.join(path.dirname(fileURLToPath(import.meta.url)), 'starter-templates')
// Earlier versions of every starter file (SHA-1, from scripts/starter-history.mjs): a copy on the server that still
// matches one was never edited, so it is swapped for the current starter. A copy the company edited is left alone.
let HISTORY = {}
try {
  HISTORY = JSON.parse(fs.readFileSync(new URL('./starter-history.json', import.meta.url), 'utf8'))
} catch {
  HISTORY = {}
}
const sha1 = (buf) => crypto.createHash('sha1').update(buf).digest('hex')

export function seedStarters() {
  try {
    const names = fs.readdirSync(STARTERS).filter(validTemplate)
    fs.mkdirSync(DIR, { recursive: true, mode: 0o700 })
    const memo = path.join(DIR, '.seeded')
    let done = []
    try {
      done = JSON.parse(fs.readFileSync(memo, 'utf8'))
    } catch {
      done = []
    }
    const fresh = names.filter((n) => !done.includes(n))
    for (const n of fresh) if (!fs.existsSync(path.join(DIR, n))) fs.copyFileSync(path.join(STARTERS, n), path.join(DIR, n))
    if (fresh.length) fs.writeFileSync(memo, JSON.stringify([...done, ...fresh]))
    let swapped = 0
    for (const [name, old] of Object.entries(HISTORY)) {
      const file = path.join(DIR, name)
      if (fs.existsSync(file) && fs.existsSync(path.join(STARTERS, name)) && old.includes(sha1(fs.readFileSync(file)))) {
        fs.copyFileSync(path.join(STARTERS, name), file)
        swapped++
      }
    }
    return fresh.length + swapped
  } catch {
    return 0
  }
}

export const MAX_TEMPLATE = 40_000_000
const NAME = /^[\w][\w .()+&-]{0,99}\.(pptx|docx|xlsx|pdf|potx|dotx|md)$/i
export const validTemplate = (name) => NAME.test(String(name)) && !String(name).includes('..')

export function listTemplates() {
  try {
    return fs
      .readdirSync(DIR)
      .filter(validTemplate)
      .map((name) => {
        const st = fs.statSync(path.join(DIR, name))
        return { name, type: name.split('.').pop().toLowerCase(), size: st.size, at: st.mtimeMs }
      })
      .sort((a, b) => a.name.localeCompare(b.name))
  } catch {
    return []
  }
}

export function saveTemplate(name, buffer) {
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 })
  const file = path.join(DIR, name)
  const tmp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(tmp, buffer, { mode: 0o600 })
  fs.renameSync(tmp, file)
}

export const readTemplate = (name) => {
  try {
    return fs.readFileSync(path.join(DIR, name))
  } catch {
    return null
  }
}

export const removeTemplate = (name) => fs.rmSync(path.join(DIR, name), { force: true })

// Which outside services are set up on the server (names only, never the values).
const has = (...keys) => keys.every((k) => String(process.env[k] ?? '').trim())
export function integrationStatus() {
  return {
    ai: has('LLM_API_KEY') || has('ANTHROPIC_API_KEY'),
    hubspot: has('HUBSPOT_TOKEN'),
    email: { smtp: has('SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'), from: has('SMTP_FROM') },
    social: { linkedin: has('LINKEDIN_TOKEN'), instagram: has('INSTAGRAM_TOKEN'), facebook: has('FACEBOOK_TOKEN'), x: has('X_TOKEN'), tiktok: has('TIKTOK_TOKEN'), youtube: has('YOUTUBE_TOKEN') },
  }
}
