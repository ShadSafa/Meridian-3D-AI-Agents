// A document spec as Markdown text: plain, small, and easy for agents to read. No browser or React code here, so it can be tested.
const cell = (c) => String(c ?? '').replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ')

export function toMarkdown(spec, money = (x) => String(x)) {
  const out = [`# ${spec.title ?? 'Document'}`]
  if (spec.subtitle) out.push(`_${spec.subtitle}_`)
  if (spec.meta?.length) out.push(spec.meta.map(([k, v]) => `- **${k}:** ${String(v)}`).join('\n'))
  for (const s of spec.sections ?? []) {
    if (s.heading) out.push(`## ${s.heading}`)
    for (const p of s.paragraphs ?? []) out.push(String(p))
    if (s.bullets?.length) out.push(s.bullets.map((b) => `- ${b}`).join('\n'))
    if (s.table?.head?.length) {
      const rows = (s.table.rows ?? []).map((r) => r.map((c, i) => (s.table.money?.includes(i) && typeof c === 'number' ? money(c) : c)))
      out.push([`| ${s.table.head.map(cell).join(' | ')} |`, `| ${s.table.head.map(() => '---').join(' | ')} |`, ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`)].join('\n'))
    }
  }
  return `${out.join('\n\n')}\n`
}
