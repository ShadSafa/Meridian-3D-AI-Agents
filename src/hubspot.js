// Planning an import from HubSpot. Pure: the card passes in what it has read and what the office already holds.

const key = (v) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')

// HubSpot's open stages mapped to the office's open stages: a stage with the same name goes there, every other
// one starts at the first office stage. Guessing further along (a "Contract sent" landing on "Payment") could
// start the wrong work, so the person importing picks those in the drop-downs.
export function defaultStageMap(hsStages, packStages) {
  const open = hsStages.filter((s) => s.kind === 'open')
  const mine = packStages.filter((s) => s.kind === 'open')
  const map = {}
  for (const s of open) map[s.id] = (mine.find((p) => key(p.label) === key(s.label) || key(p.id) === key(s.label)) ?? mine[0])?.id
  return map
}

// What an import would do. Closed deals are never imported (they would change the sales totals), and a deal
// that was imported before is skipped, so importing twice never makes copies.
export function planImport({ deals, existing, stageMap, ownerId }) {
  const have = new Set(existing.map((d) => String(d.hubspotId ?? '')).filter(Boolean))
  const out = { add: [], already: 0, closed: 0, unmapped: 0 }
  for (const d of deals) {
    if (d.kind !== 'open') out.closed++
    else if (have.has(d.hubspotId)) out.already++
    else if (!stageMap[d.stageId]) out.unmapped++
    else out.add.push({ id: undefined, title: d.title, company: d.company || 'No company', value: d.value, ownerId, stage: stageMap[d.stageId], contact: d.contact || undefined, email: d.email || undefined, phone: d.phone || undefined, expectedClose: d.expectedClose || undefined, hubspotId: d.hubspotId, hubspotUrl: d.url || undefined, source: 'hubspot' })
  }
  return out
}
