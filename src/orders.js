// A free-text order to the head agent ("Prepare a proposal for a new client in KSA ...").
//
// The pure parts, with no store and no AI: read who the client is, the contact, the
// country, how many trainings, the budget and the theme; pick catalogue courses for a
// theme when the AI is off; and split the budget so the fees add up exactly.
const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }
const tidy = (s) => String(s ?? '').replace(/\s+/g, ' ').replace(/[.,;:]+$/, '').trim()
const upFirst = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s)
const money = (n, k) => Math.round((Number(String(n).replace(/,/g, '')) || 0) * (k ? 1000 : 1))

// geo: { countries: { Name: rep }, aliases: { 'saudi arabia': 'KSA' } } from the office pack.
export function parseOrder(text, geo = {}) {
  const raw = String(text ?? '').replace(/\r/g, '')
  const quotes = [...raw.matchAll(/["“”]([^"“”]{2,70})["“”]/g)].map((m) => tidy(m[1]))
  const contact = tidy(
    raw.match(/contact(?:\s+person)?\s*(?:is|:|=)?\s*["“]([^"”]{2,60})["”]/i)?.[1] ?? raw.match(/contact(?:\s+person)?\s*(?:is|:)\s*([A-Z][\w'-]*(?:\s+[A-Za-z][\w'-]*){0,2})/)?.[1] ?? '',
  )
  const client = tidy(quotes.find((q) => q !== contact) ?? raw.match(/\b(?:called|named|client\s+is|company\s+is)\s+([A-Z][\w&'-]*(?:\s+[A-Z][\w&'-]*){0,3})/)?.[1] ?? '')

  const names = Object.keys(geo.countries ?? {})
  const aliases = geo.aliases ?? {}
  const hits = [...names, ...Object.keys(aliases)].filter((k) => new RegExp(`(^|[^a-z])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`, 'i').test(raw)).sort((a, b) => b.length - a.length)
  const hit = hits[0]
  const country = hit ? (names.find((n) => n.toLowerCase() === hit.toLowerCase()) ?? aliases[hit.toLowerCase()] ?? hit) : ''

  const c = raw.match(/\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:[\w-]+\s+){0,2}?(?:trainings?|courses?|programs?|programmes?|workshops?)\b/i)?.[1]?.toLowerCase()
  const count = c ? (WORDS[c] ?? Number(c)) : 0

  const m = raw.match(/(?:budget|fees?|price|total|worth)[^.\n]{0,40}?(\d[\d,]*(?:\.\d+)?)\s*(k\b)?\s*(?:usd|us\s*dollars?|dollars?|\$)/i) ?? raw.match(/(\d[\d,]*(?:\.\d+)?)\s*(k\b)?\s*(?:usd|us\s*dollars?|dollars?)\b/i) ?? raw.match(/\$\s*(\d[\d,]*(?:\.\d+)?)\s*(k\b)?/i)
  const budget = m ? money(m[1], m[2]) : 0

  const theme = tidy(raw.match(/\b(?:related to|covering|focused on|focusing on|about)\s+([^.\n]+)/i)?.[1] ?? '')
  const kind = /train|course|workshop|programme|program/i.test(raw) ? 'training' : /consult/i.test(raw) ? 'consultancy' : 'training'
  return { client: upFirst(client), contact, country, count, budget, theme, kind }
}

// A message that is an order: asks for a proposal for a named client with a size or a theme.
export function looksLikeOrder(text, geo) {
  const t = String(text ?? '')
  if (!/\b(proposal|proposals|quotation|quote|offer)\b/i.test(t) || !/\b(prepare|create|draft|write|build|make|need|put together|work on|set up)\b/i.test(t)) return false
  const o = parseOrder(t, geo)
  return Boolean(o.client && (o.count || o.theme))
}

// ---------------------------------------------------------------- themes to catalogue courses

const SOFT = ['communicat', 'emotional', 'leadership', 'team', 'time', 'conflict', 'problem', 'negotiat', 'present', 'stress', 'influenc', 'service', 'coaching', 'critical']
const STOP = new Set(['employees', 'employee', 'staff', 'people', 'skills', 'skill', 'training', 'trainings', 'and', 'the', 'for', 'their', 'corporate', 'of', 'a', 'to', 'in', 'on'])
const stemsOf = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(' ').filter((w) => w && !STOP.has(w))

// The courses whose title fits one part of a theme, best first.
function rank(courses, part) {
  const soft = /\bsoft\b/i.test(part)
  const words = soft ? SOFT : stemsOf(part).map((w) => w.slice(0, 6))
  if (!words.length) return []
  return courses
    .map((c) => {
      const t = String(c.title ?? '').toLowerCase()
      if (soft && /\bsales|selling\b/.test(t)) return { c, score: 0 }
      const at = words.findIndex((w) => t.includes(w))
      const score = at < 0 ? 0 : 10 - at * 0.1 - (/certif|diploma/.test(t) ? 3 : 0) - t.length / 200
      return { c, score, at }
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    // Soft skills cover many topics: one course per topic, so three picks are not all communication.
    .filter((x, i, all) => !soft || all.findIndex((y) => y.at === x.at) === i)
    .map((x) => x.c)
}

// `count` course titles spread over the parts of the theme ("soft skills and sales skills").
export function pickTopics(courses, theme, count) {
  const parts = String(theme ?? '').split(/\band\b|,|&|\/|;/i).map(tidy).filter(Boolean)
  const lists = (parts.length ? parts : [theme]).map((p) => rank(courses, p)).filter((l) => l.length)
  const out = []
  for (let i = 0; out.length < count && i < 60; i++) {
    const list = lists[i % Math.max(1, lists.length)] ?? []
    const next = list.find((c) => !out.includes(c.title))
    if (next) out.push(next.title)
    else if (lists.every((l) => l.every((c) => out.includes(c.title)))) break
  }
  return out.slice(0, count)
}

// The budget over the trainings, in whole hundreds, the last one taking what is left so it adds up.
export function splitFees(total, n) {
  if (!total || !n) return []
  const each = Math.floor(total / n / 100) * 100
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? total - each * (n - 1) : each))
}
