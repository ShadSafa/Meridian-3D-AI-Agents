// The contact book: people at client companies, saved with the shared settings (settings.contacts).
// The first time the book is opened it starts from the demo accounts and the companies on existing cards,
// so nothing disappears. After that it is only what you add, edit and delete.

const lower = (t) => String(t ?? '').trim().toLowerCase()
const uid = () => `C${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

export const EMPTY_CONTACT = { contact: '', name: '', jobTitle: '', email: '', phone: '', country: '', ownerId: '', notes: '' }

// companies: [{ name, contact, phone }]; deals: cards with company, contact, email, phone, country.
export function seedContacts({ companies = [], deals = [], emailOf = () => '' }) {
  const out = []
  const seen = new Set()
  const add = (row) => {
    const key = lower(row.name)
    if (!key || seen.has(key)) return
    seen.add(key)
    out.push({ ...EMPTY_CONTACT, ...row, id: uid() })
  }
  for (const c of companies) add({ name: c.name, contact: c.contact ?? '', phone: c.phone ?? '', email: emailOf(c.name) })
  for (const d of [...deals].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))) add({ name: d.company, contact: d.contact ?? '', email: d.email ?? '', phone: d.phone ?? '', country: d.country ?? '' })
  return out
}

export const findByCompany = (contacts, company) => (contacts ?? []).find((c) => lower(c.name) === lower(company))

// A form value, ready to save: trimmed, with an id.
export const cleanContact = (f) => ({
  ...EMPTY_CONTACT,
  ...f,
  id: f.id ?? uid(),
  contact: String(f.contact ?? '').trim(),
  name: String(f.name ?? '').trim(),
  jobTitle: String(f.jobTitle ?? '').trim(),
  email: String(f.email ?? '').trim(),
  phone: String(f.phone ?? '').trim(),
  notes: String(f.notes ?? '').trim(),
})

// Adds a new contact or replaces the one with the same id.
export const saveContact = (list, c) => (list.some((x) => x.id === c.id) ? list.map((x) => (x.id === c.id ? c : x)) : [...list, c])

// The book with every company on `deals` in it. A company that is missing is added with the card's details; an entry
// with a blank contact, email, phone or country takes it from the card. Returns the same list when nothing changed.
export function addMissingContacts(list, deals) {
  let out = list
  for (const d of deals) {
    const name = String(d.company ?? '').trim()
    if (!name) continue
    const at = out.findIndex((c) => lower(c.name) === lower(name))
    if (at < 0) {
      out = [...out, { ...EMPTY_CONTACT, id: uid(), name, contact: d.contact ?? '', email: d.email ?? '', phone: d.phone ?? '', country: d.country ?? '' }]
      continue
    }
    const c = out[at]
    const fill = { contact: d.contact, email: d.email, phone: d.phone, country: d.country }
    const patch = Object.fromEntries(Object.entries(fill).filter(([k, v]) => v && !String(c[k] ?? '').trim()))
    if (Object.keys(patch).length) out = out.map((x, i) => (i === at ? { ...x, ...patch } : x))
  }
  return out
}
