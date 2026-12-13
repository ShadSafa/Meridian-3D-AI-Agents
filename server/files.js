// Binary storage for generated documents (PDF, PPTX, XLSX, DOCX): one file per
// version in DATA_DIR/files. The workspace keeps only the metadata.
import fs from 'node:fs'
import path from 'node:path'
import { DATA_DIR } from './store.js'

const DIR = path.join(DATA_DIR, 'files')
export const MAX_FILE = 30_000_000
const ID = /^[a-z0-9][a-z0-9_-]{5,63}$/i
export const validId = (id) => ID.test(String(id))

export function saveFile(id, buffer) {
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 })
  const file = path.join(DIR, id)
  const tmp = `${file}.${process.pid}.tmp`
  fs.writeFileSync(tmp, buffer, { mode: 0o600 })
  fs.renameSync(tmp, file)
}

export const readFile = (id) => {
  try {
    return fs.readFileSync(path.join(DIR, id))
  } catch {
    return null
  }
}

export const removeFile = (id) => fs.rmSync(path.join(DIR, id), { force: true })

export async function readBody(req, limit = MAX_FILE) {
  let size = 0
  const chunks = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) throw Object.assign(new Error('File too large'), { status: 413 })
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}
