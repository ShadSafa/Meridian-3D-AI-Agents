// Proposed posting dates for a content calendar: worked out from the campaign period named on the card
// ("Q1-Q2 2027", "March 2027") and the platforms, never invented: every date is marked as proposed.

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
// A weekday for each platform, Monday to Thursday (the working week in the Gulf and the Levant has Friday and Saturday off).
const DAY_OF = { linkedin: 2, instagram: 3, facebook: 4, x: 2, twitter: 2, tiktok: 3, youtube: 4 }

const utc = (y, m, d) => new Date(Date.UTC(y, m, d))
const pretty = (dt) => `${DAYS[dt.getUTCDay()]} ${dt.getUTCDate()} ${MONTHS[dt.getUTCMonth()]} ${dt.getUTCFullYear()}`

// { start, end } (Date, UTC) of the period in the text, or null.
export function periodOf(text) {
  const t = String(text ?? '')
  const q = t.match(/\bQ([1-4])\s*(?:[–—-]|to)?\s*(?:Q([1-4]))?\s*,?\s*(20\d\d)\b/i)
  if (q) {
    const a = Number(q[1])
    const b = Number(q[2] ?? q[1])
    const y = Number(q[3])
    return { start: utc(y, (a - 1) * 3, 1), end: utc(y, b * 3, 0) }
  }
  const m = t.match(new RegExp(`\\b(${MONTHS.join('|')})\\s+(20\\d\\d)\\b`, 'i'))
  if (m) {
    const mi = MONTHS.findIndex((x) => x.toLowerCase() === m[1].toLowerCase())
    return { start: utc(Number(m[2]), mi, 1), end: utc(Number(m[2]), mi + 1, 0) }
  }
  return null
}

export const periodText = (p) => (p ? `${MONTHS[p.start.getUTCMonth()]}${p.start.getUTCFullYear() === p.end.getUTCFullYear() && p.start.getUTCMonth() === p.end.getUTCMonth() ? '' : ` to ${MONTHS[p.end.getUTCMonth()]}`} ${p.end.getUTCFullYear()}` : '')

const NOT_A_DATE = /^(|to be confirmed|tbc|to be agreed|week\s*\d+.*)$/i

// rows: the table rows; dateCol and platformCol are column numbers. Rows that already hold a real date are kept.
// The first post of each platform goes in the first week (the first Monday on or after the period starts, or after today),
// the next one in the following week, and so on.
export function proposeDates(rows, { dateCol = 0, platformCol = 1, text = '', today = new Date() } = {}) {
  const period = periodOf(text)
  const from = period && period.start > today ? period.start : today
  const monday = utc(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate())
  while (monday.getUTCDay() !== 1) monday.setUTCDate(monday.getUTCDate() + 1)
  const seen = {}
  return rows.map((r) => {
    if (!NOT_A_DATE.test(String(r[dateCol] ?? '').trim())) return r
    const key = String(r[platformCol] ?? '').trim().toLowerCase()
    const week = (seen[key] = (seen[key] ?? -1) + 1)
    const day = new Date(monday)
    day.setUTCDate(day.getUTCDate() + week * 7 + ((DAY_OF[key] ?? 2) - 1))
    if (period && day > period.end) return r // past the end of the campaign: left for the team
    const out = [...r]
    out[dateCol] = `${pretty(day)} (proposed)`
    return out
  })
}
