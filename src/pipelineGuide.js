// What each pipeline is for, as short lines the AI agents read, so a rep working a campaign card thinks like a
// marketer and not like a seller. Pure: pipelines (and the cards of one person) are passed in.
export const workLine = (p) => (p?.about ? `${p.name}: ${p.about}` : '')

// Every pipeline, one line each, with who works it (for the head agent).
export const guideOf = (pipelines) =>
  pipelines
    .filter((p) => p.about)
    .map((p) => `- ${workLine(p)}${p.team?.length ? ` Team: ${p.team.join(', ')}.` : ''}${p.intake ? ` Takes in: ${p.intake.label} requests.` : ''}`)
    .join('\n')

// The pipelines one person's open cards are in, as lines (for the coach).
export function workOf(deals, memberId, pipelineOfDeal, isOpen) {
  const seen = new Map()
  for (const d of deals) if (d.ownerId === memberId && isOpen(d.stage)) seen.set(pipelineOfDeal(d).id, pipelineOfDeal(d))
  return [...seen.values()].map(workLine).filter(Boolean)
}
