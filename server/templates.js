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
// Starter files that were replaced by a better version: a copy on the server that is still byte-for-byte the old
// starter (never edited) is swapped for the new one. Value: the SHA-1 of each old version.
const REPLACED = {
  'attendance-sheet.docx': ['f583f2c3b1faa3961a2551d1efc5eb1d93514373'],
  'attendance-sheet.xlsx': ['26d6d77a59397e350b080ea4f8da0a53c3f0506a'],
  'certificate.docx': ['4b3be47b5c019667de8e3536e77a0004e3978c83'],
  'evaluation-form.docx': ['c9f6d0ce262764ed9fb253cd552efc996f2296f8'],
  'proposal.pptx': ['4a22e8a1a6b07a7aba1023f386e42b1c318919bc', '82c92d0156f4dc69b54338a3321ae86a472f5155'],
  'briefProposal.pptx': ['c5a33010625abd1e66c4b0d292e8073a1d42cf05', '82c92d0156f4dc69b54338a3321ae86a472f5155'],
  'exec-summary.pptx': ['e4d123e8bf3376fcc86e03489c4237f88edd1644', '82c92d0156f4dc69b54338a3321ae86a472f5155'],
  'champion-one-pager.pptx': ['638d539d6fe2f0c79d909636a122d11a606916f0', '82c92d0156f4dc69b54338a3321ae86a472f5155'],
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
    for (const [name, old] of Object.entries(REPLACED)) {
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
