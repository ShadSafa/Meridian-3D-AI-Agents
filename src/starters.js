// Starter skills: the SKILL.md files that ship with an office pack
// (src/packs/skills/<pack id>/). They give every agent a first job description
// and the company a first set of rules, so the client can replace them with
// their own files later. A starter is marked "Starter" until someone edits it.
//
//   company/*.md   company skills (rules, voice, pricing ...)
//   roles/<id>.md  the skill of the roster member with that id
//   head.md        the head agent's job description
//   coach.md       the coach's playbook
import { PACK } from './pack'
import { convertChips, makeSkill, parseSkill, slugify } from './skills'

const files = import.meta.glob('./packs/skills/*/**/*.md', { query: '?raw', import: 'default', eager: true })

let cache = null

function load() {
  if (cache?.pack === PACK.id) return cache
  const out = { pack: PACK.id, company: [], roles: {}, head: [], coach: [] }
  const prefix = `./packs/skills/${PACK.id}/`
  for (const [path, text] of Object.entries(files)) {
    if (!path.startsWith(prefix)) continue
    const rel = path.slice(prefix.length).replace(/\.md$/, '')
    let parsed
    try {
      parsed = parseSkill(text, rel)
    } catch {
      continue // a broken starter file is skipped, not fatal
    }
    const scope = rel.startsWith('company/') ? 'company' : 'role'
    const skill = makeSkill(parsed, { source: 'starter', starterId: `${PACK.id}/${rel}`, scope, id: `starter-${slugify(rel)}` })
    if (rel.startsWith('company/')) out.company.push(skill)
    else if (rel.startsWith('roles/')) out.roles[rel.slice(6)] = skill
    else if (rel === 'head') out.head.push(skill)
    else if (rel === 'coach') out.coach.push(skill)
  }
  cache = out
  return out
}

// The starters for the company, the head agent, the coach, or one team member.
export function starterSkills(kind, memberId) {
  const s = load()
  if (kind === 'company') return s.company.map((x) => ({ ...x }))
  if (kind === 'head' || kind === 'coach') return s[kind].map((x) => ({ ...x }))
  return s.roles[memberId] ? [{ ...s.roles[memberId] }] : []
}

// Starters that can still be added to a list (every role skill for a member, so people can be cross-trained).
export function availableStarters(kind, current = []) {
  const s = load()
  const have = new Set(current.map((x) => x.starterId).filter(Boolean))
  const all = kind === 'company' ? s.company : kind === 'member' ? Object.values(s.roles) : s[kind] ?? []
  return all.filter((x) => !have.has(x.starterId)).map((x) => ({ ...x }))
}

// A team member for the first time (or from before skills were files): the old
// chips become skills, and the member gets the starter for their role. Done once.
export function seedSkills(member) {
  if (member.skillsSeeded) return member
  const old = member.skills ?? []
  const kept = old.filter((s) => s.id)
  const converted = convertChips(old).filter((c) => !kept.some((k) => k.id === c.id || (c.builtin && k.builtin === c.builtin)))
  const starter = starterSkills('member', member.id).filter((s) => !kept.some((k) => k.starterId === s.starterId))
  return { ...member, skills: [...starter, ...kept, ...converted], skillsSeeded: true }
}

// Settings for the first time: the company starts with the pack's company skills.
export const seedSettings = (settings) => (settings.skills ? settings : { ...settings, skills: starterSkills('company') })
