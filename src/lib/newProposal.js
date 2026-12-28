// "Create a new proposal for Gulf Logistics, "HR for Managers", assign it to Nour, value 9500, training date 2027-01-14,
// expected close 2027-01-07." read without the AI. null when the message is not that kind of order.
const clean = (s) => String(s ?? '').replace(/[.,;)]+$/, '').trim()

export function parseNewProposal(text) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (!/\b(create|add|open|make|start)\b.*\bproposal\b/i.test(t)) return null
  const name = t.match(/\bassign(?:ed)?\s+(?:it\s+)?to\s+([A-Za-z]+)/i)?.[1]
  const company = clean(t.match(/\bproposal\s+for\s+(.+?)\s*(?:,|;|\bassign|\bvalue\b|\btraining\b|\bevent\b|\bexpected\b|$)/i)?.[1])
  if (!name || !company) return null
  const title = t.match(/["“”']([^"“”']{3,80})["“”']/)?.[1]
  const value = t.match(/\bvalue\s+(?:of\s+)?\$?\s*([\d][\d,.]*)/i)?.[1]?.replace(/,/g, '')
  const event = t.match(/\b(?:training|event|workshop|course)\s+date\s+(?:is\s+|of\s+)?([^,;]+?)(?=\s*(?:,|;|\bexpected\b|\bvalue\b|$))/i)?.[1]
  const close = t.match(/\bexpected\s+close(?:\s+date)?\s+(?:is\s+|of\s+)?([^,;]+?)(?=\s*(?:,|;|\btraining\b|\bvalue\b|$))/i)?.[1]
  return { name, company, title, value, event_date: clean(event), expected_close: clean(close) }
}
