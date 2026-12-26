import { apiFetch } from '../lib/http'
import { fmtMetric } from '../lib/stats'
import { getState } from '../store'
import { fillMarkdown, fillTemplate } from './fromTemplate'

// Document kinds can be bound to a file in the server's templates folder (Settings → Document templates).
// The choice is saved in settings.templateUse as { "file name": "document kind" }.
export const templateFileFor = (kind, format) => {
  const use = getState().settings.templateUse ?? {}
  return Object.keys(use).find((name) => use[name] === kind && name.toLowerCase().endsWith(`.${format}`))
}

// Amounts in the money columns are written the way the app writes them (the template only sees text).
const withMoney = (spec) => ({
  ...spec,
  sections: (spec.sections ?? []).map((sec) =>
    sec.table?.money ? { ...sec, table: { ...sec.table, rows: sec.table.rows.map((r) => r.map((c, i) => (sec.table.money.includes(i) && typeof c === 'number' ? fmtMetric(c) : c))) } } : sec,
  ),
})

// The finished file as a Blob when a template is bound to this kind, otherwise null (the app's own layout is used).
export async function renderFromTemplate(spec, format, kind, chosen) {
  const name = (chosen && chosen.toLowerCase().endsWith(`.${format}`) && chosen) || (kind && templateFileFor(kind, format))
  if (!name) return null
  try {
    const res = await apiFetch(`/api/templates/${encodeURIComponent(name)}`)
    if (!res.ok) return null
    if (format === 'md') return new Blob([fillMarkdown(await res.text(), withMoney(spec))], { type: 'text/markdown' })
    const bytes = await fillTemplate(await res.arrayBuffer(), format, withMoney(spec))
    const type = { pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }[format] ?? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    return new Blob([bytes], { type })
  } catch {
    return null
  }
}
