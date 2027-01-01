// Email signatures are laid out by the app, not written by the AI: the logo, the fonts and the colours come from the
// client's document theme, and the only words that come from the order are the tagline and who it is for.

export const isSignatureJob = (text) => /\be-?mail\s+signatures?\b|\bsignature\s+(template|block)\b/i.test(String(text))
// A document that is an email signature (made by the layout, or an older text version of one).
export const isSignatureSpec = (spec) => Boolean(spec?.sections?.some((x) => x.signatures)) || isSignatureJob(spec?.title ?? '')

// A tagline asked for in a remark ("the tagline should be ..."), with nothing guessed from other quotes.
export const taglineInRemarks = (remarks) => remarks.map((r) => String(r).match(/tag\s?line[^"“'‘]*["“'‘]([^"”'’]+)["”'’]/i)?.[1]?.trim().replace(/!/g, '')).find(Boolean)

export const wantsEveryone = (text) => /\b(all|every|each)\b[^.]{0,30}\b(staff|team|employees?|members?|reps?|people|colleagues)\b|\beveryone\b/i.test(String(text))

// The tagline the order gives in quotes, else the middle part of the theme's footer ("NAME · Tagline · website").
export function taglineFor(text, footer = '') {
  const q = String(text).match(/tag\s?line[^"“'‘]*["“'‘]([^"”'’]+)["”'’]/i) ?? String(text).match(/["“]([^"”]{8,60})["”]/)
  if (q) return q[1].trim().replace(/!/g, '')
  const parts = String(footer).split('·').map((x) => x.trim()).filter(Boolean)
  return parts.length === 3 ? parts[1] : ''
}

// Office lines from the theme's address list: not the phone numbers, email or website.
export const officesOf = (address = []) => address.filter((l) => !/@/.test(l) && !/^\+?[\d\s|().+-]{7,}$/.test(l) && !/^(www\.)?[\w-]+\.(com|org|net)\b/i.test(l))

export function signatureOf({ person, theme, tagline, offices }) {
  return {
    name: person?.name || '[Full name]',
    title: person?.role || '[Job title]',
    company: theme.company || theme.brand || '',
    offices: offices ?? officesOf(theme.address),
    lines: [
      ['T', '[Direct phone, with country code]'],
      ['M', '[Mobile, with country code]'],
      ['E', '[Work email address]'],
      ...(theme.web ? [['W', theme.web]] : []),
    ],
    tagline,
  }
}

export const linesOf = (s) => [s.name, s.title, s.company, ...s.offices, ...s.lines.map(([k, v]) => `${k}: ${v}`), s.tagline].filter(Boolean)

// The document: the template first, then one ready signature per person when the order is for everyone.
export function signatureSpec({ task, title, by, theme, members = [], tagline: given }) {
  const tagline = given ?? taglineFor(task, theme.footer)
  const make = (person) => signatureOf({ person, theme, tagline })
  const tpl = make(null)
  const sections = [{ heading: 'Signature template', signatures: [tpl], paragraphs: linesOf(tpl) }]
  const people = wantsEveryone(task) ? members.filter((m) => m.active !== false && m.name) : []
  if (people.length) {
    const list = people.map(make)
    sections.push({ heading: 'One for each person', signatures: list, paragraphs: list.map((s) => `${s.name}, ${s.title}`) })
  }
  sections.push({
    heading: 'How to use it',
    bullets: [
      'Replace every [square bracket] with the person’s own details. Keep the layout, the order and the wording of the tagline the same for everyone.',
      `Use the company fonts (${theme.headingFont} for the name, ${theme.bodyFont} for the rest) and the colours shown. Install the fonts on each computer, or the mail program will show a plain font instead.`,
      'In Outlook or Gmail, open the signature settings and paste the signature from this file, picture included.',
      'Nothing else goes in the signature: no extra pictures, banners, quotes or exclamation marks.',
    ],
  })
  return { kind: 'deliverable', client: theme.company || theme.brand || '', title, subtitle: by ? `Prepared by ${by}` : '', meta: by ? [['Prepared by', by]] : [], sections }
}
