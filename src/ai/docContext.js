import { toMarkdown } from '../docs/markdown'
import { getState } from '../store'

// The Markdown documents already on a card (and on the card that handed it over), as short text for the next rep's task.
// Only the newest few, trimmed, so a handoff costs a few hundred tokens.
export function docContext(deal, { docs = 2, chars = 700 } = {}) {
  const all = getState().deals
  const parent = deal.linkedFrom ? all.find((d) => d.id === deal.linkedFrom) : null
  const files = [deal, parent]
    .filter(Boolean)
    .flatMap((d) => (d.files ?? []).filter((f) => f.format === 'md' && f.spec).map((f) => ({ ...f, card: d.id })))
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, docs)
  if (!files.length) return ''
  return files
    .map((f) => {
      const text = toMarkdown(f.spec).replace(/\n{2,}/g, '\n').trim()
      return `--- ${f.title} (card ${f.card}) ---\n${text.length > chars ? `${text.slice(0, chars)}…` : text}`
    })
    .join('\n')
}
