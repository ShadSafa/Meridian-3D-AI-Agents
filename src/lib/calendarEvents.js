// The dates on the office calendar: what the cards say is happening in the four weeks shown (last week, this week and
// the next two). Pure functions, so they can be tested: nothing here reads the store or the clock.

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const monthOf = (w) => MONTHS.findIndex((m) => m === w.toLowerCase() || m.slice(0, 3) === w.toLowerCase().slice(0, 3) && w.length <= 4)

export const keyOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const day = (y, m, d) => new Date(y, m, d, 12) // noon: clear of daylight-saving shifts

// A date written in a card: 2027-01-12, "12 January 2027", "Tue 5 Jan 2027 (proposed)", "May 20", "Jan 20, 2027".
// With no year, the year of `ref` (and the next year when that puts it long before `ref`). null when it is not a date.
export function parseDate(text, ref = new Date()) {
  const t = String(text ?? '').replace(/\(.*?\)/g, ' ').replace(/\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*\b[,.]?/gi, ' ').trim()
  let y
  let m
  let d
  let hit = t.match(/\b(20\d\d)-(\d\d)-(\d\d)(?!\d)/)
  if (hit) [y, m, d] = [Number(hit[1]), Number(hit[2]) - 1, Number(hit[3])]
  else if ((hit = t.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?(?:,?\s+(20\d\d))?\b/)) && monthOf(hit[2]) >= 0) [y, m, d] = [hit[3] ? Number(hit[3]) : null, monthOf(hit[2]), Number(hit[1])]
  else if ((hit = t.match(/\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(20\d\d))?\b/)) && monthOf(hit[1]) >= 0) [y, m, d] = [hit[3] ? Number(hit[3]) : null, monthOf(hit[1]), Number(hit[2])]
  else return null
  if (d < 1 || d > 31) return null
  let year = y ?? ref.getFullYear()
  let out = day(year, m, d)
  if (y == null && out < new Date(ref.getTime() - 180 * 86400000)) out = day(year + 1, m, d)
  return out.getMonth() === m ? out : null
}

// The Monday of last week, and the four weeks that start there.
export function weeksFrom(ref = new Date()) {
  const start = day(ref.getFullYear(), ref.getMonth(), ref.getDate())
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7) - 7)
  return Array.from({ length: 28 }, (_, i) => {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    return d
  })
}

const short = (s, n = 34) => (String(s).length > n ? `${String(s).slice(0, n - 1)}…` : String(s))

// [{ key: '2027-01-12', label, kind, dealId }] for the days shown, from every card.
export function collectEvents(deals, days) {
  const first = keyOf(days[0])
  const last = keyOf(days[days.length - 1])
  const ref = days[7] // this week, for dates written without a year
  const out = []
  const add = (date, label, kind, dealId) => {
    if (!date) return
    const key = keyOf(date)
    if (key >= first && key <= last) out.push({ key, label: short(label), kind, dealId })
  }
  for (const d of deals ?? []) {
    if (d.eventDate) add(parseDate(d.eventDate, ref), d.title, 'event', d.id)
    if (d.expectedClose && !/signed|declined|published|done|cancelled|won|lost/i.test(String(d.stage))) add(parseDate(d.expectedClose, ref), `Close: ${d.company}`, 'close', d.id)
    for (const m of d.milestones ?? []) if (m?.label) add(parseDate(m.date, ref), `${m.label} · ${d.company}`, 'milestone', d.id)
    for (const f of d.files ?? []) {
      if (f.kind !== 'content-calendar') continue
      for (const sec of f.spec?.sections ?? []) {
        const head = sec.table?.head ?? []
        const dc = head.findIndex((h) => /^date$/i.test(h))
        const pc = head.findIndex((h) => /platform/i.test(h))
        const tc = head.findIndex((h) => /topic/i.test(h))
        if (dc < 0) continue
        for (const r of sec.table.rows) add(parseDate(r[dc], ref), `${pc >= 0 ? r[pc] : 'Post'}${tc >= 0 && r[tc] ? `: ${r[tc]}` : ''}`, 'post', d.id)
      }
    }
  }
  return out
}
