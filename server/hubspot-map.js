// Turns HubSpot's records into the plain shape the office uses. No network here, so it can be tested.

const str = (v) => (v === undefined || v === null ? '' : String(v).trim())
const num = (v) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

// HubSpot says whether a stage is closed in its metadata (as text): probability 1 = won, 0 = lost.
export function stageKind(stage) {
  const closed = String(stage?.metadata?.isClosed ?? '').toLowerCase() === 'true'
  if (!closed) return 'open'
  return num(stage?.metadata?.probability) >= 1 ? 'won' : 'lost'
}

// All deal stages of all pipelines, in pipeline and stage order.
export function flattenStages(pipelines = []) {
  const out = []
  for (const p of [...pipelines].sort((a, b) => num(a.displayOrder) - num(b.displayOrder))) {
    for (const s of [...(p.stages ?? [])].sort((a, b) => num(a.displayOrder) - num(b.displayOrder))) {
      out.push({ id: s.id, label: str(s.label), pipeline: p.id, pipelineLabel: str(p.label), kind: stageKind(s) })
    }
  }
  return out
}

const nameOf = (c) => [str(c.properties?.firstname), str(c.properties?.lastname)].filter(Boolean).join(' ')

// One deal with its company, contact and owner filled in.
//   companies / contacts / owners are Maps of id -> the HubSpot record
export function normalizeDeal(raw, { companies = new Map(), contacts = new Map(), owners = new Map(), stages = new Map(), link = () => '' } = {}) {
  const p = raw.properties ?? {}
  const companyId = raw.associations?.companies?.results?.[0]?.id
  const contactId = raw.associations?.contacts?.results?.[0]?.id
  const company = companies.get(String(companyId))
  const contact = contacts.get(String(contactId))
  const owner = owners.get(str(p.hubspot_owner_id))
  const stage = stages.get(str(p.dealstage))
  return {
    hubspotId: String(raw.id),
    title: str(p.dealname) || 'Untitled deal',
    company: str(company?.properties?.name) || (contact ? nameOf(contact) : ''),
    value: num(p.amount),
    stageId: str(p.dealstage),
    stageLabel: stage?.label ?? str(p.dealstage),
    kind: stage?.kind ?? 'open',
    owner: owner ? [str(owner.firstName), str(owner.lastName)].filter(Boolean).join(' ') || str(owner.email) : '',
    contact: contact ? nameOf(contact) : '',
    email: str(contact?.properties?.email),
    phone: str(contact?.properties?.phone),
    expectedClose: str(p.closedate).slice(0, 10),
    url: link(raw.id),
  }
}
