// Pipeline edits made in the app, kept in DATA_DIR/pipelines.json (see src/pipelineEdits.js for the shape).
import fs from 'node:fs'
import path from 'node:path'
import { DATA_DIR } from './store.js'

const FILE = path.join(DATA_DIR, 'pipelines.json')
const LOG_MAX = 200
const VERSIONS_MAX = 20 // saved versions kept per pipeline

export function readEdits() {
  try {
    const d = JSON.parse(fs.readFileSync(FILE, 'utf8'))
    return { pipelines: d.pipelines && typeof d.pipelines === 'object' ? d.pipelines : {}, log: Array.isArray(d.log) ? d.log : [], versions: d.versions && typeof d.versions === 'object' ? d.versions : {} }
  } catch {
    return { pipelines: {}, log: [], versions: {} }
  }
}

// def === null puts the pack's version back.
export function saveEdit(id, def, by) {
  if (!/^[\w-]{1,40}$/.test(String(id))) throw Object.assign(new Error('Bad pipeline id.'), { status: 400 })
  if (def !== null && (typeof def !== 'object' || !Array.isArray(def.stages) || def.stages.length > 40)) throw Object.assign(new Error('Bad pipeline.'), { status: 400 })
  const edits = readEdits()
  if (def === null) delete edits.pipelines[id]
  else {
    edits.pipelines[id] = def
    // every saved version is kept (newest first) so an earlier one can be restored
    edits.versions[id] = [{ at: Date.now(), by: String(by ?? 'admin').slice(0, 60), def }, ...(edits.versions[id] ?? [])].slice(0, VERSIONS_MAX)
  }
  edits.log = [{ at: Date.now(), by: String(by ?? 'admin').slice(0, 60), pipeline: id, action: def === null ? 'reset' : 'edit', steps: def?.stages?.length }, ...edits.log].slice(0, LOG_MAX)
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 })
  const tmp = `${FILE}.${process.pid}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(edits), { mode: 0o600 })
  fs.renameSync(tmp, FILE)
  return edits
}
