// A job given to a rep outside any card ("create the email signature") ends as a document, not a chat message.
// These helpers pick the file type, a title, and turn the rep's text into a document spec.

// Word unless the words ask for something else.
export function formatFor(task) {
  const t = String(task).toLowerCase()
  if (/\b(spreadsheet|excel|xlsx|tracker|workbook)\b/.test(t)) return 'xlsx'
  if (/\b(presentation|powerpoint|pptx|slide deck|slides|deck)\b/.test(t)) return 'pptx'
  if (/\bpdf\b/.test(t)) return 'pdf'
  return 'docx'
}

// "Create a unified email signature template for all staff. Include..." -> "Unified email signature template for all staff"
export function titleFor(task) {
  let t = String(task).trim().split(/(?<=[.!?])\s|\n/)[0].replace(/[.!?]+$/, '')
  t = t.replace(/^(please\s+)?(can you\s+)?(creat(?:e|ing)|mak(?:e|ing)|writ(?:e|ing)|design(?:ing)?|draft(?:ing)?|prepar(?:e|ing)|build(?:ing)?|produc(?:e|ing)|put(?:ting)? together|develop(?:ing)?)\s+(me\s+)?(an?\s+|the\s+|some\s+)?/i, '')
  t = t.replace(/\s+(and|then)\s+(send|email|post|share)\b.*$/i, '').trim()
  if (t.length > 70) t = t.slice(0, 70).replace(/\s+\S*$/, '')
  return t ? t[0].toUpperCase() + t.slice(1) : 'Delegated job'
}

const headingOf = (line) => {
  const m = line.match(/^#{1,4}\s+(.+)$/) ?? line.match(/^\*\*(.+?)\*\*:?$/)
  return m ? m[1].replace(/\*+/g, '').trim() : null
}

// The rep's text as sections: **Heading** or # Heading starts one, "- " lines are bullets, every other line is a paragraph
// (line breaks matter in a signature, so each line stays its own line).
export function specFromText(text, { title, client, by, kind = 'deliverable' } = {}) {
  const sections = []
  let cur = null
  const open = (heading) => sections.push((cur = { heading, paragraphs: [], bullets: [] }))
  for (const raw of String(text).replace(/\r/g, '').split('\n')) {
    const line = raw.trim()
    if (!line || /^[-_*]{3,}$/.test(line)) continue
    const h = headingOf(line)
    if (h) {
      open(h)
      continue
    }
    if (!cur) open('Draft')
    const bullet = line.match(/^(?:[-•*]|\d+[.)])\s+(.*)$/)
    if (bullet) cur.bullets.push(bullet[1].replace(/\*\*/g, ''))
    else cur.paragraphs.push(line.replace(/\*\*/g, ''))
  }
  const clean = sections.filter((s) => s.paragraphs.length || s.bullets.length).map((s) => ({ heading: s.heading, ...(s.paragraphs.length ? { paragraphs: s.paragraphs } : {}), ...(s.bullets.length ? { bullets: s.bullets } : {}) }))
  return {
    kind,
    client: client ?? '',
    title: title ?? 'Delegated job',
    subtitle: by ? `Prepared by ${by}` : '',
    meta: by ? [['Prepared by', by]] : [],
    sections: clean.length ? clean : [{ heading: 'Draft', paragraphs: [String(text).trim()] }],
  }
}
