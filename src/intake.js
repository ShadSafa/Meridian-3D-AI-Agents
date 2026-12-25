// Requests that are not sales orders or proposal briefs: a campaign, an R&D request, a trainer to recruit.
// A pipeline can say what it takes in with `intake: { label, words, contact }` (see docs/PIPELINES.md).
// This file only reads the text; the head agent (src/ai/intake.js) opens the card and hands it out. Pure.

const CHANNELS = [
  ['LinkedIn', /\blinked-?in\b/i],
  ['Instagram', /\binstagram\b/i],
  ['Facebook', /\bfacebook\b/i],
  ['X (Twitter)', /\b(twitter|x\.com)\b|\bon x\b/i],
  ['TikTok', /\btik-?tok\b/i],
  ['YouTube', /\byoutube\b/i],
  ['WhatsApp', /\bwhatsapp\b/i],
  ['Email', /\be-?mail (campaign|newsletter|blast)\b|\bnewsletter\b/i],
]
export const channelsIn = (text) => CHANNELS.filter(([, re]) => re.test(text)).map(([name]) => name)

const MONTHS = 'january|february|march|april|may|june|july|august|september|october|november|december'
// "Q1 and Q2 of 2027" -> "Q1–Q2 2027"; "March to June 2027" -> "March–June 2027"; "Q3 2026" -> "Q3 2026".
export function periodIn(raw) {
  const text = String(raw).replace(/\bquarter\s*([1-4])\b/gi, 'Q$1')
  const q = String(text).match(/\b(Q[1-4])(?:\s*(?:and|&|-|–|to|,)\s*(Q[1-4]))?(?:\s*(?:of|,)?\s*(20\d\d))?/i)
  if (q) return `${q[1].toUpperCase()}${q[2] ? `–${q[2].toUpperCase()}` : ''}${q[3] ? ` ${q[3]}` : ''}`
  const m = String(text).match(new RegExp(`\\b(${MONTHS})(?:\\s*(?:to|-|–|until|through)\\s*(${MONTHS}))?\\s*(20\\d\\d)?`, 'i'))
  if (m && (m[2] || m[3])) return `${cap(m[1])}${m[2] ? `–${cap(m[2])}` : ''}${m[3] ? ` ${m[3]}` : ''}`
  return ''
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()

// What the request is about: "for the Corporate Training Programs of Standards to be..." -> "Corporate Training Programs".
export function subjectIn(text) {
  const m = String(text).match(/\b(?:campaign|plan|content|programme|program|series|request)\s+(?:for|about|on)\s+(?:the\s+)?(.+?)(?:\s+(?:of|at|by|to be|to|in|on|during|across|from|through|via)\s|[.,;:]|$)/i)
  return m ? m[1].trim().replace(/\s+/g, ' ').slice(0, 70) : ''
}

// Which pipeline takes this request: the one whose intake words appear most, or null when none clearly does.
// Needs a whole word or phrase; a single weak hit is enough only for a word like "campaign".
export function classify(text, pipelines) {
  const t = String(text)
  let best = null
  for (const p of pipelines) {
    if (!p.intake?.words?.length) continue
    const hits = p.intake.words.filter((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(t))
    if (!hits.length) continue
    const score = hits.length + (hits.some((w) => /campaign/.test(w)) ? 1 : 0)
    if (score >= 2 && (!best || score > best.score)) best = { pipeline: p, score, hits }
  }
  return best
}

// { title, channels, period, subject, label } for the card.
export function readRequest(text, pipeline) {
  const channels = channelsIn(text)
  const period = periodIn(text)
  const subject = subjectIn(text)
  const label = /campaign/i.test(text) ? (channels.length ? 'Social media campaign' : 'Campaign') : cap(pipeline.intake?.label ?? 'request')
  const title = `${label}${subject ? `: ${subject}` : ''}${period ? `, ${period}` : ''}${channels.length ? ` (${channels.join(', ')})` : ''}`
  return { title: title.slice(0, 140), channels, period, subject, label }
}
