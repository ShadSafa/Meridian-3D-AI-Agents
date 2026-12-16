// A small, safe Markdown preview for skill files: headings, bullets, numbered
// lists, paragraphs, **bold**, *italic* and `code`. It builds React elements
// (never raw HTML), so pasted text cannot inject anything.
function inline(text, key) {
  const out = []
  const re = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`)/g
  let last = 0
  let m
  let i = 0
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index))
    const t = m[0]
    if (t.startsWith('**')) out.push(<strong key={`${key}-${i++}`}>{t.slice(2, -2)}</strong>)
    else if (t.startsWith('`')) out.push(<code key={`${key}-${i++}`}>{t.slice(1, -1)}</code>)
    else out.push(<em key={`${key}-${i++}`}>{t.slice(1, -1)}</em>)
    last = m.index + t.length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

export default function Markdown({ text }) {
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n')
  const blocks = []
  let list = null
  let para = []
  const flush = () => {
    if (para.length) blocks.push({ type: 'p', text: para.join(' ') })
    para = []
  }
  const close = () => {
    if (list) blocks.push(list)
    list = null
  }
  for (const raw of lines) {
    const line = raw.trimEnd()
    const h = line.match(/^(#{1,6})\s+(.*)$/)
    const li = line.match(/^\s*(?:[-*]|\d+[.)])\s+(.*)$/)
    if (h) {
      flush()
      close()
      blocks.push({ type: 'h', level: Math.min(h[1].length, 4), text: h[2] })
    } else if (li) {
      flush()
      const ordered = /^\s*\d/.test(line)
      if (!list || list.ordered !== ordered) {
        close()
        list = { type: 'list', ordered, items: [] }
      }
      list.items.push(li[1])
    } else if (!line.trim()) {
      flush()
      close()
    } else {
      close()
      para.push(line.trim())
    }
  }
  flush()
  close()
  return (
    <div className="md">
      {blocks.map((b, i) => {
        if (b.type === 'h') {
          const Tag = `h${b.level + 1}`
          return <Tag key={i}>{inline(b.text, i)}</Tag>
        }
        if (b.type === 'list') {
          const Tag = b.ordered ? 'ol' : 'ul'
          return (
            <Tag key={i}>
              {b.items.map((t, j) => (
                <li key={j}>{inline(t, `${i}-${j}`)}</li>
              ))}
            </Tag>
          )
        }
        return <p key={i}>{inline(b.text, i)}</p>
      })}
    </div>
  )
}
