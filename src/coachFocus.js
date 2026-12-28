// What the coach should tell a rep: the one thing on their own cards that is worth doing next.
// Plain data code (no browser or React) so it can be tested. `info(deal)` gives what the pack knows about the card:
// { open, label (step name), pos (0 to 1 along its pipeline), missing: [needed fields still empty], waits, nextLabel }.

const DAY = 24 * 60 * 60 * 1000
const lastTouch = (d) => Math.max(d.updatedAt ?? 0, ...(d.history ?? []).map((h) => h.at ?? 0), d.createdAt ?? 0)
// A pipeline can word its own advice (`words`: stalled, closing, contact, with {who} {label} {days} {value} {next}); a card whose
// pipeline gives no words gets the general sales wording.
const say = (tpl, vars) => tpl.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '')
const list = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}` : xs[0])

// All the useful next actions on this rep's open cards, best first. Each: { score, dealId, kind, text }.
export function coachFocus({ member, deals, now = Date.now(), info, money = (n) => String(n) }) {
  const out = []
  for (const d of deals) {
    if (d.ownerId !== member.id || d.project) continue
    const i = info(d)
    if (!i?.open) continue
    const co = d.company || d.title
    const w = i.words
    const vars = { who: co, label: i.label, value: d.value ? ` (${money(d.value)})` : '', next: i.nextLabel ? ` and move it to "${i.nextLabel}"` : '' }
    if (i.missing?.length) out.push({ score: 90, dealId: d.id, kind: 'missing', text: `${co} is at "${i.label}" but ${list(i.missing)} ${i.missing.length > 1 ? 'are' : 'is'} still empty. Fill ${i.missing.length > 1 ? 'them' : 'it'} in before it moves on.` })
    const back = (d.files ?? []).find((f) => f.status === 'changes' || (f.remarks ?? []).some((r) => r.state === 'sent'))
    if (back) out.push({ score: 85, dealId: d.id, kind: 'sent-back', text: `The ${back.title.split(':')[0].toLowerCase()} for ${co} came back with remarks. Update it first, then move the card.` })
    if (!i.waits) {
      const days = Math.floor((now - lastTouch(d)) / DAY)
      const text = w ? w.stalled && say(w.stalled, { ...vars, days }) : `${co} has sat at "${i.label}" for ${days} days. Ask the client for a decision date today and write it on the card.`
      if (days >= 4 && text) out.push({ score: 55 + Math.min(days, 25), dealId: d.id, kind: 'stalled', text })
    }
    const contact = w ? w.contact && say(w.contact, vars) : `${co} has no contact on the card. Find the decision maker's name and email so the next step can be booked.`
    if (contact && !d.contact && !d.email && i.pos <= 0.35) out.push({ score: 50, dealId: d.id, kind: 'contact', text: contact })
    const closing = w ? w.closing && say(w.closing, vars) : `${co}${vars.value} is at "${i.label}", close to signature. Confirm the next date with the client${vars.next} this week.`
    if (closing && i.pos >= 0.6 && !i.waits) out.push({ score: 40 + Math.round(i.pos * 40), dealId: d.id, kind: 'closing', text: closing })
  }
  return out.sort((a, b) => b.score - a.score)
}
