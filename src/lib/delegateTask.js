// "Delegate the job of creating the email signature": a task that is not tied to a card. The head agent reads the request,
// picks the rep whose SKILL.md files fit it best and has them do it. Pure: no store, no AI.

const STOP = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'your', 'you', 'are', 'into', 'about', 'our', 'their', 'job', 'task', 'work', 'please', 'someone', 'whoever', 'create', 'creating', 'making', 'writing', 'designing', 'preparing', 'drafting', 'make', 'write', 'prepare', 'draft', 'new', 'one', 'can', 'who', 'has', 'have', 'got', 'need', 'needs', 'want', 'wants'])
const stem = (w) => w.slice(0, 5)
const wordsOf = (t) => [...new Set((String(t ?? '').toLowerCase().match(/[a-z0-9]{3,}/g) ?? []).filter((w) => !STOP.has(w)).map(stem))]

const VERB = '(?:create|make|write|draft|prepare|design|build|produce|set up|put together|do|handle|work on|come up with|compile|update|review|translate|plan)'

// The task in a message that asks for something to be handed to the team, or null.
//   "Delegate the job of creating the email signature"  ->  { task: 'creating the email signature', rep: '' }
//   "Ask Yara to write the welcome note"                 ->  { task: 'write the welcome note', rep: 'Yara' }
//   "Get someone to design the LinkedIn banner"          ->  { task: 'design the LinkedIn banner', rep: '' }
export function parseDelegation(text, isRepName = () => false) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim().replace(/[.!]+$/, '')
  let m = t.match(/\bdelegate\s+(?:the\s+)?(?:job|task|work)\s+(?:of|to)\s+(.+?)(?:\s+to\s+(?:someone|whoever|the right \w+)\b.*)?$/i)
  if (m) return { task: m[1].trim(), rep: '' }
  m = t.match(/\bdelegate\s+(.+?)(?:\s+to\s+(?:someone|whoever|the right \w+)\b.*)?$/i)
  if (m && /\b(create|creating|writing|write|design|prepare|make|making|draft|build|signature|banner|template|plan)\b/i.test(m[1])) return { task: m[1].trim(), rep: '' }
  m = t.match(new RegExp(`\\b(?:ask|have|get|tell|let)\\s+(?:someone|somebody|whoever|the right (?:person|rep|consultant)|a (?:rep|consultant|colleague|teammate))\\s+(?:to\\s+|who can\\s+)?(${VERB}\\b.*)$`, 'i'))
  if (m) return { task: m[1].trim(), rep: '' }
  m = t.match(new RegExp(`\\b(?:ask|have|get|tell|let)\\s+([A-Za-z][\\w&'-]*)\\s+(?:to\\s+)?(${VERB}\\b.*)$`, 'i'))
  if (m && isRepName(m[1])) return { task: m[2].trim(), rep: m[1] }
  m = t.match(new RegExp(`^(?:who|which (?:rep|consultant|person))\\s+(?:can|could|should|is able to)\\s+(${VERB}\\b.*)$`, 'i'))
  if (m) return { task: m[1].trim(), rep: '', onlyAsk: true }
  return null
}

// How well one skill fits a task. Name and tags weigh most, then the description, then the words in the skill's own text.
export function fitOfSkill(skill, task) {
  const job = wordsOf(task)
  if (!job.length) return 0
  const lower = String(task ?? '').toLowerCase()
  const name = wordsOf(skill.name)
  const tags = (skill.tags ?? []).flatMap(wordsOf)
  const desc = new Set(wordsOf(skill.description))
  const body = new Set(wordsOf(String(skill.body ?? skill.summary ?? '').slice(0, 20000)))
  let score = 0
  for (const w of job) {
    if (name.includes(w)) score += 3
    if (tags.includes(w)) score += 3
    if (desc.has(w)) score += 2
    if (body.has(w)) score += 1
  }
  // Two task words in a row ("email signature") found in the skill's name, description or text is a strong hit.
  const plain = (t) => String(t ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ')
  const hay = ` ${plain(skill.name)} ${plain(skill.description)} ${plain(String(skill.body ?? skill.summary ?? '').slice(0, 20000))} `
  const seq = plain(task).split(' ').filter((w) => w.length >= 3 && !STOP.has(w))
  for (let i = 0; i + 1 < seq.length; i++) if (hay.includes(` ${seq[i]} ${seq[i + 1]}`)) score += 5
  // The whole name of a skill appearing in the task ("email signature") is a strong hit.
  const nm = String(skill.name ?? '').toLowerCase().replace(/[-_]+/g, ' ').trim()
  if (nm && lower.includes(nm)) score += 6
  return score
}

// The rep to give a task to: the best skill fit, then the least busy, then the fewest open cards. `need` is the smallest fit that counts.
export function pickBySkill({ members, task, exclude = [], load = () => 0, need = 3 }) {
  const ranked = members
    .filter((m) => m.active !== false && !exclude.includes(m.id))
    .map((m) => {
      const fits = (m.skills ?? []).filter((s) => !s.builtin).map((skill) => ({ skill, score: fitOfSkill(skill, task) })).sort((a, b) => b.score - a.score)
      return { member: m, skill: fits[0]?.skill, score: fits[0]?.score ?? 0, busy: m.working || m.visiting ? 1 : 0, load: load(m) }
    })
    .filter((x) => x.score >= need)
    .sort((a, b) => b.score - a.score || a.busy - b.busy || a.load - b.load)
  return { best: ranked[0] ?? null, others: ranked.slice(1, 4) }
}
