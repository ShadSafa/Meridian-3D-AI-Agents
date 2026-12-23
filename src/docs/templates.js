import { apiFetch } from '../lib/http'
import { getState } from '../store'
import { fillTemplate } from './fromTemplate'

// Document kinds can be bound to a file in the server's templates folder (Settings → Document templates).
// The choice is saved in settings.templateUse as { "file name": "document kind" }.
export const templateFileFor = (kind, format) => {
  const use = getState().settings.templateUse ?? {}
  return Object.keys(use).find((name) => use[name] === kind && name.toLowerCase().endsWith(`.${format}`))
}

// The finished file as a Blob when a template is bound to this kind, otherwise null (the app's own layout is used).
export async function renderFromTemplate(spec, format, kind, chosen) {
  const name = (chosen && chosen.toLowerCase().endsWith(`.${format}`) && chosen) || (kind && templateFileFor(kind, format))
  if (!name) return null
  try {
    const res = await apiFetch(`/api/templates/${encodeURIComponent(name)}`)
    if (!res.ok) return null
    const bytes = await fillTemplate(await res.arrayBuffer(), format, spec)
    const type = format === 'pptx' ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    return new Blob([bytes], { type })
  } catch {
    return null
  }
}
