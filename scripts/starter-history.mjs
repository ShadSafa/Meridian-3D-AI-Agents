// Writes server/starter-history.json: the SHA-1 of every earlier committed version of every starter template.
// A copy on the server that still matches one of them was never edited, so it is swapped for the current starter.
// Run after changing starters, before committing them: node scripts/starter-history.mjs
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dir = path.join(root, 'server/starter-templates')
const sha1 = (b) => crypto.createHash('sha1').update(b).digest('hex')
const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 1 << 28 })
const out = {}
for (const name of fs.readdirSync(dir).filter((n) => !n.startsWith('.'))) {
  const rel = `server/starter-templates/${name}`
  const now = sha1(fs.readFileSync(path.join(dir, name)))
  const all = new Set()
  for (const c of git('log', '--format=%H', '--', rel).toString().split('\n').filter(Boolean)) {
    try {
      all.add(sha1(git('show', `${c}:${rel}`)))
    } catch {
      // the file did not exist in that commit
    }
  }
  all.delete(now)
  if (all.size) out[name] = [...all]
}
fs.writeFileSync(path.join(root, 'server/starter-history.json'), JSON.stringify(out) + '\n')
console.log(`History of ${Object.keys(out).length} starters written.`)
