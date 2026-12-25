import { ALL_OPEN, OPEN_STAGES, PIPELINES, isClosedStage, isLostStage, isSalesWon, isWonStage, nextDealId, nextStage, pipelineOfStage, stageOf } from './data/crm'
import { PACK, cap } from './pack'
import { addMissingContacts } from './contacts'
import { OUTCOME_LABEL, isOnCall, makeCall } from './calls'
import { fmtMetric, holdersOf } from './lib/stats'
import { applyKpi } from './agentCfg'
import { notify } from './adapters/outbox'
import { deleteBlob, putBlob } from './docs/blobs'
import { bumpKpis } from './kpis'
import { findMember, getState, nextId, pushActivity, setState, toast } from './store'

const HISTORY_MAX = 80
export const addHistory = (deal, entry) => ({ ...deal, history: [...(deal.history ?? []), { at: Date.now(), ...entry }].slice(-HISTORY_MAX) })

// Offices that track attendees (pack flag "attendees") count money when it
// arrives: each recorded payment credits the owner, and winning such a
// proposal credits nothing extra. Other proposals credit their value on a win.
export const paysByAttendees = (deal) => Boolean(PACK.attendees) && (deal.attendees?.length ?? 0) > 0
// What a win credited. Older saved deals have no `winCredit`: they credited their value.
export const winCreditOf = (deal) => (isSalesWon(deal.stage) || deal.winCredit != null ? (deal.winCredit ?? deal.value) : 0)

// Takes back what a win credited to the owner (reopening or deleting a won deal).
// `withPayments` also takes back the attendee payments that were credited (deleting).
const uncredit = (members, deal, withPayments = false) => {
  const amount = winCreditOf(deal) + (withPayments ? creditedPayments(deal) : 0)
  return members.map((m) =>
    m.id === deal.ownerId
      ? applyKpi(applyKpi({ ...m, sales: Math.max(0, m.sales - amount), deals: Math.max(0, m.deals - (isSalesWon(deal.stage) ? 1 : 0)) }, 'won', isSalesWon(deal.stage) ? -1 : 0), 'revenue', -amount)
      : m,
  )
}

// Sum of attendee payments that were credited to the owner's figure.
export const creditedPayments = (deal) =>
  (deal.attendees ?? []).reduce((sum, a) => sum + (a.payments ?? []).reduce((t, p) => (p.credited === false ? t : t + (Number(p.amount) || 0)), 0), 0)

// Moves a credited amount between members (a payment arrives, is removed, or the owner changes).
export function creditOwner(ownerId, delta) {
  if (!delta) return
  setState((st) => ({ members: st.members.map((m) => (m.id === ownerId ? applyKpi({ ...m, sales: Math.max(0, m.sales + delta) }, 'revenue', delta) : m)) }))
  if (delta > 0) bumpKpis(ownerId, 'revenue', delta)
}

// Applies a stage change and its side effects: a win credits the owner's
// sales and makes their 3D character celebrate at the desk. `force` lets the
// details panel reopen a closed deal, which also takes the credit back.
// Why a card was closed is kept on the card (and cleared when it is reopened).
const closeFields = (deal, stage, reason, note) => (isLostStage(stage) ? { closeReason: reason || undefined, closeNote: note || undefined, closedAt: Date.now() } : isLostStage(deal.stage) ? { closeReason: undefined, closeNote: undefined, closedAt: undefined } : {})

export function moveDeal(id, stage, by = 'You', { force = false, reason = '', note = '' } = {}) {
  const s = getState()
  const deal = s.deals.find((d) => d.id === id)
  if (!deal || deal.stage === stage || (isClosedStage(deal.stage) && !force)) return
  const now = Date.now()
  const owner = findMember(deal.ownerId)
  const reopening = isSalesWon(deal.stage) && !isSalesWon(stage)
  // A sale card that another sales card opened is the same deal: it credits nothing a second time.
  const counted = isSalesWon(stage) && holdersOf(s.deals.map((d) => (d.id === id ? { ...d, stage } : d))).holders.has(id)
  const credit = counted ? (paysByAttendees(deal) ? 0 : deal.value) : 0
  notify({ type: 'task.move', id, stage, from: deal.stage }, by)

  setState((st) => ({
    deals: st.deals.map((d) => (d.id === id ? addHistory({ ...d, stage, updatedAt: now, ...(isSalesWon(stage) ? { winCredit: credit } : reopening ? { winCredit: undefined } : {}), ...closeFields(deal, stage, reason, note) }, { kind: 'stage', from: deal.stage, to: stage, by, ...(isLostStage(stage) && reason ? { text: `Closed: ${reason}${note ? ` (${note})` : ''}` } : {}) }) : d)),
    members:
      isSalesWon(stage)
        ? st.members.map((m) =>
            m.id === deal.ownerId
              ? { ...m, sales: m.sales + credit, deals: m.deals + (counted ? 1 : 0), celebrateUntil: now + 2800, lastDeal: { amount: paysByAttendees(deal) ? creditedPayments(deal) || deal.value : deal.value, at: now } }
              : m,
          )
        : reopening
          ? uncredit(st.members, deal)
          : st.members,
  }))

  routeCard(id, stage, by)
  followParent(id, stage, by)

  // KPIs that track wins, revenue and forward moves follow the move.
  if (counted) {
    bumpKpis(deal.ownerId, 'won', 1)
    bumpKpis(deal.ownerId, 'revenue', credit)
  }
  const own = pipelineOfStage(deal.stage)
  if (own.open.includes(deal.stage) && (stage === own.won || own.open.indexOf(stage) > own.open.indexOf(deal.stage))) bumpKpis(deal.ownerId, 'advanced', 1)

  if (isSalesWon(stage)) {
    pushActivity({ type: 'won', dealId: id, memberId: owner?.id, color: owner?.color, text: `${owner?.name} won ${deal.company}`, amount: deal.value })
    toast({ tone: 'win', title: `${owner?.name} closed ${deal.company}`, body: `${deal.title} · ${fmtMetric(deal.value)}` })
  } else if (isWonStage(stage)) {
    // A finished card in another pipeline: no sales credit, but the team sees it.
    setState((st) => ({ members: st.members.map((m) => (m.id === deal.ownerId ? { ...m, celebrateUntil: now + 2800 } : m)) }))
    pushActivity({ type: 'won', dealId: id, memberId: owner?.id, color: owner?.color, text: `${owner?.name} finished ${deal.company}: ${deal.title} (${stageOf(stage)?.label ?? stage})` })
  } else if (isLostStage(stage)) {
    pushActivity({ type: 'lost', dealId: id, memberId: owner?.id, color: owner?.color, text: `${deal.company} marked ${(stageOf(stage)?.label ?? stage).toLowerCase()}` })
  } else {
    pushActivity({ type: 'stage', dealId: id, memberId: owner?.id, color: owner?.color, text: `${by === 'You' ? 'You' : owner?.name} moved ${deal.company} to ${stage}` })
  }
}

// ---- routing between people and pipelines ----
// Members named in a pipeline's team or a stage's "by" list, the least busy first.
const namedMembers = (names = []) => {
  const want = names.map((n) => String(n).toLowerCase())
  // A rep still counts under the pack's name for the role even when you show another name on the office floor.
  return getState().members.filter((m) => m.active !== false && [m.name, PACK.roster.find((r) => r.id === m.id)?.name].some((n) => want.includes(String(n).toLowerCase())))
}
export function leastBusy(candidates, exclude) {
  const s = getState()
  const load = (m) => s.deals.filter((d) => d.ownerId === m.id && ALL_OPEN.includes(d.stage)).length
  const pool = candidates.filter((m) => m.id !== exclude)
  const now = Date.now()
  // Someone at their desk beats someone on a call; then the lighter load.
  return [...(pool.length ? pool : candidates)].sort((a, b) => Number(isOnCall(a, now)) - Number(isOnCall(b, now)) || load(a) - load(b) || a.name.localeCompare(b.name))[0]
}
// The rep who covers a country (pack.countries: country -> name), or undefined when it is empty or not listed.
export const countryOwner = (country) => {
  const map = PACK.countries ?? {}
  const lower = String(country ?? '').trim().toLowerCase()
  if (!lower) return undefined
  const key = Object.keys(map).find((k) => k.toLowerCase() === lower) ?? PACK.countryAliases?.[lower]
  return map[key] ? namedMembers([map[key]])[0] : undefined
}
// The people who work a pipeline (its team, by name; a member can also list the pipeline in `pipelines`).
export const teamOf = (pipelineId) => {
  const p = PIPELINES.find((x) => x.id === pipelineId)
  const named = namedMembers(p?.team)
  const listed = getState().members.filter((m) => m.active !== false && m.pipelines?.includes(pipelineId) && !named.some((n) => n.id === m.id))
  return [...named, ...listed]
}

// When a card enters a stage: a stage with "by" goes to the least busy of those people, and a stage with
// "opens" starts a linked card in another pipeline. A finished linked card reports back to the card that asked.
export function routeCard(id, stage, by = 'You') {
  const deal = getState().deals.find((d) => d.id === id)
  const def = stageOf(stage)
  if (!deal || !def) return
  if (def.by?.length) {
    // A step for the sellers keeps the card with the seller who covers its country; otherwise the least busy takes it.
    const pool = namedMembers(def.by)
    const local = countryOwner(deal.country)
    const who = local && pool.some((m) => m.id === local.id) ? local : leastBusy(pool)
    if (who && who.id !== deal.ownerId) {
      setState((st) => ({ deals: st.deals.map((d) => (d.id === id ? addHistory({ ...d, ownerId: who.id }, { kind: 'edit', text: `Handed to ${who.name} for ${def.label}`, by }) : d)) }))
    }
  }
  // "opens" is one rule or a list. The first rule whose "when" matches the card is used.
  // Who takes the new card: "byPillar" (public training goes to its own seller), then "byCountry", then the "by" people.
  const rules = [].concat(def.opens ?? []).filter((r) => !r.when || Object.entries(r.when).every(([k, v]) => deal[k] === v))
  const rule = rules[0]
  if (rule) {
    const target = stageOf(rule.stage)
    const exists = getState().deals.some((d) => d.linkedFrom === id && d.stage === rule.stage)
    const pillarPeople = rule.byPillar?.[deal.pillar] ? namedMembers(rule.byPillar[deal.pillar]) : []
    const who = (pillarPeople.length && leastBusy(pillarPeople)) || (rule.byCountry && countryOwner(deal.country)) || leastBusy(namedMembers(rule.by))
    if (target && who && !exists) {
      const title = `${rule.titlePrefix ?? ''}${deal.title}`
      const child = addDeal({ title, company: deal.company, value: rule.keepValue === false ? 0 : deal.value, ownerId: who.id, stage: rule.stage, linkedFrom: id, contact: deal.contact, email: deal.email, phone: deal.phone, country: deal.country, pillar: deal.pillar, courseId: deal.courseId, trainers: deal.trainers, ...(deal.meddpicc ? { meddpicc: deal.meddpicc } : {}), ...(deal.rates ? { rates: deal.rates } : {}) }, 'import')
      // The new card starts with a handoff note: who sent it, from where, and what the sender last wrote.
      const sender = findMember(deal.ownerId)
      const last = deal.note || [...(deal.history ?? [])].reverse().find((h) => h.kind === 'agent')?.text || ''
      const from = pipelineOfStage(deal.stage).name
      addDealNote(child.id, `Handoff from ${sender?.name ?? 'the team'} (${from}, ${def.label}, card ${deal.id}).${deal.country ? ` Country: ${deal.country}.` : ''}${last ? ` Last update: ${last}` : ''} Check the brief and ask ${sender?.name ?? 'them'} about anything missing before you start.`)
      setState((st) => ({ deals: st.deals.map((d) => (d.id === id ? addHistory(d, { kind: 'edit', text: `Opened ${child.id} for ${who.name} (${pipelineOfStage(rule.stage).name})`, by }) : d)) }))
      pushActivity({ type: 'new', dealId: child.id, memberId: who.id, color: who.color, text: `${deal.company}: ${title} handed to ${who.name} (${pipelineOfStage(rule.stage).name})` })
    }
  }
  // A step flagged "advancesParent" moves the card that asked for this one on to its next step
  // (the proposal is being drafted, so the sale moves from scoping to the proposal step).
  if (def.advancesParent && deal.linkedFrom) {
    const parent = getState().deals.find((d) => d.id === deal.linkedFrom)
    if (parent && !isClosedStage(parent.stage) && [].concat(stageOf(parent.stage)?.opens ?? []).some((o) => o.stage === pipelineOfStage(stage).ids[0])) advanceDeal(parent.id, by)
  }
  if (deal.linkedFrom && (isWonStage(stage) || def.reports)) {
    const parent = getState().deals.find((d) => d.id === deal.linkedFrom)
    const owner = findMember(deal.ownerId)
    if (parent) setState((st) => ({ deals: st.deals.map((d) => (d.id === parent.id ? addHistory(d, { kind: 'edit', text: `${owner?.name ?? 'The team'} finished ${deal.id}: ${stageOf(stage)?.label ?? stage}`, by }) : d)) }))
  }
}

// Cards that wait on the card that asked for them (a stage with "waits": true) follow it: when it is won
// they continue at "onParentWon", and when it is lost they close at "onParentLost".
function followParent(id, stage, by) {
  const won = isWonStage(stage)
  const lost = isLostStage(stage)
  if (!won && !lost) return
  for (const child of getState().deals.filter((d) => d.linkedFrom === id)) {
    const def = stageOf(child.stage)
    const to = def?.waits && (won ? def.onParentWon : def.onParentLost)
    if (to) moveDeal(child.id, to, by, { force: true })
  }
}

export function advanceDeal(id, by) {
  const deal = getState().deals.find((d) => d.id === id)
  if (!deal) return
  const to = nextStage(deal.stage)
  if (to) moveDeal(id, to, by)
}

// Keeps the contact book in step with the cards: a client company on a card gets a contact entry, and an entry
// with blanks takes the contact, email, phone and country from the card. Only once the book has been opened.
export function syncContacts(deals) {
  const list = getState().settings.contacts
  if (!Array.isArray(list)) return
  const next = addMissingContacts(list, deals)
  if (next !== list) setState((s) => ({ settings: { ...s.settings, contacts: next } }))
}

export function addDeal({ id, title, company, value, ownerId, stage = OPEN_STAGES[0], ...extra }, by = 'You') {
  const now = Date.now()
  const deal = { ...extra, id: id ?? nextDealId(), title, company, value: Number(value) || 0, stage, ownerId, createdAt: now, updatedAt: now, history: [{ at: now, kind: 'created', to: stage, by }] }
  const owner = findMember(ownerId)
  setState((s) => ({ deals: [deal, ...s.deals] }))
  syncContacts([deal])
  notify({ type: 'task.create', task: { id: deal.id, title, company, value: deal.value, stage, ownerId } }, by)
  if (by !== 'import') pushActivity({ type: 'new', dealId: deal.id, memberId: ownerId, color: owner?.color, text: `${by === 'You' ? 'You added' : `${owner?.name} added`} ${company} as a new ${PACK.terms.item}` })
  if (by === 'You') toast({ tone: 'info', title: 'Deal created', body: `${company} · ${title}` })
  return deal
}

const EDITABLE = { seatType: 'seat type', pillar: 'service', country: 'country', title: 'title', company: 'company', value: 'value', ownerId: 'owner', contact: 'contact', courseId: 'course', trainers: 'trainers', milestones: 'timeline', email: 'email', phone: 'phone', expectedClose: 'expected close', meddpicc: 'MEDDPICC answers', rates: 'rates', partner: 'partner', commissionRate: 'commission rate' }

// Saves edits from the details panel and records which fields changed.
export function updateDeal(id, patch, by = 'You') {
  const deal = getState().deals.find((d) => d.id === id)
  if (!deal) return
  const next = { ...patch }
  if ('value' in next) next.value = Math.max(0, Number(next.value) || 0)
  const changed = Object.keys(EDITABLE).filter((k) => k in next && JSON.stringify(next[k] ?? '') !== JSON.stringify(deal[k] ?? ''))
  if (!changed.length) return
  notify({ type: 'task.update', id, patch: Object.fromEntries(changed.map((k) => [k, next[k]])) }, by)
  if (next.ownerId && next.ownerId !== deal.ownerId) transferCredit(deal, next.ownerId)
  const text = `${by} edited ${changed.map((k) => EDITABLE[k]).join(', ')}`
  queueMicrotask(() => syncContacts(getState().deals.filter((d) => d.id === id)))
  setState((s) => ({
    deals: s.deals.map((d) => (d.id === id ? addHistory({ ...d, ...next, updatedAt: Date.now() }, { kind: 'edit', text, by }) : d)),
  }))
}

// A new owner takes over the money already credited for this deal.
function transferCredit(deal, toId) {
  const amount = winCreditOf(deal) + creditedPayments(deal)
  if (!amount) return
  setState((st) => ({
    members: st.members.map((m) =>
      m.id === deal.ownerId ? { ...m, sales: Math.max(0, m.sales - amount) } : m.id === toId ? { ...m, sales: m.sales + amount } : m,
    ),
  }))
}

// Records that the partner's commission was paid (a note on the card; nothing is sent anywhere).
export function markCommissionPaid(id, by = 'You') {
  setState((s) => ({ deals: s.deals.map((d) => (d.id === id ? addHistory({ ...d, commissionPaidAt: Date.now() }, { kind: 'edit', text: 'Partner commission marked as paid', by }) : d)) }))
}

// Logs a call on a card: a line in its history, the rep's call count (and any "calls" KPI) goes up, and with
// `live` the rep shows as on the call, and so busy, for that many minutes. A call is movement, so the stall
// watch counts it. Nothing is dialled.
export function logCall(id, { by, minutes, outcome, note, live = false }, who = 'You') {
  const deal = getState().deals.find((d) => d.id === id)
  if (!deal) return undefined
  const call = makeCall({ id: nextId(), at: Date.now(), by: by || deal.ownerId, minutes, outcome, note })
  const rep = findMember(call.by)
  const text = `Call ${call.minutes} min${rep ? ` by ${rep.name}` : ''}: ${OUTCOME_LABEL[call.outcome]}${call.note ? ` (${call.note.slice(0, 80)})` : ''}`
  setState((s) => ({
    deals: s.deals.map((d) => (d.id === id ? addHistory({ ...d, calls: [call, ...(d.calls ?? [])], updatedAt: call.at }, { kind: 'edit', text, by: who }) : d)),
    members: s.members.map((m) => (m.id === call.by ? { ...m, calls: (m.calls ?? 0) + 1, ...(live ? { task: 'calling', callUntil: call.at + call.minutes * 60_000 } : {}) } : m)),
  }))
  bumpKpis(call.by, 'calls', 1)
  pushActivity({ type: 'new', dealId: id, memberId: call.by, color: rep?.color, text: `${rep?.name ?? who} ${live ? 'is on a call with' : 'called'} ${deal.company}: ${OUTCOME_LABEL[call.outcome]}` })
  return call
}

// One-off tidy: a won sale card that another sales card opened credited its amount a second time. Take that back
// (the owner's sales and deal count), leave the card as it is, and say so in its history. Safe to run again.
export function fixChildCredits() {
  const s = getState()
  const { holders } = holdersOf(s.deals)
  const bad = s.deals.filter((d) => isSalesWon(d.stage) && !holders.has(d.id) && winCreditOf(d) > 0)
  if (!bad.length) return 0
  setState((st) => ({
    deals: st.deals.map((d) => (bad.some((b) => b.id === d.id) ? addHistory({ ...d, winCredit: 0 }, { kind: 'edit', text: `Amount not counted again: this card belongs to a deal already counted`, by: 'System' }) : d)),
    members: bad.reduce((ms, d) => ms.map((m) => (m.id === d.ownerId ? applyKpi(applyKpi({ ...m, sales: Math.max(0, m.sales - winCreditOf(d)), deals: Math.max(0, m.deals - 1) }, 'won', -1), 'revenue', -winCreditOf(d)) : m)), st.members),
  }))
  return bad.length
}

// Sets every rep's sales and deal count from the cards that stand today: the won amounts of the cards that hold
// them plus the attendee payments credited to them. Clears figures left behind by cards that were deleted or
// moved around. A figure typed by hand in a rep's config is replaced too. Returns what each total was and is now.
export function recountSales() {
  const s = getState()
  const { holders } = holdersOf(s.deals)
  const sales = {}
  const wins = {}
  for (const d of s.deals) {
    if (isSalesWon(d.stage) && holders.has(d.id)) {
      sales[d.ownerId] = (sales[d.ownerId] ?? 0) + winCreditOf(d)
      wins[d.ownerId] = (wins[d.ownerId] ?? 0) + 1
    }
    sales[d.ownerId] = (sales[d.ownerId] ?? 0) + creditedPayments(d)
  }
  const was = s.members.reduce((n, m) => n + m.sales, 0)
  setState((st) => ({
    members: st.members.map((m) => {
      const to = sales[m.id] ?? 0
      const count = wins[m.id] ?? 0
      const next = applyKpi(applyKpi({ ...m, sales: to, deals: count }, 'revenue', to - m.sales), 'won', count - m.deals)
      return count ? next : { ...next, lastDeal: null }
    }),
    settings: { ...st.settings, salesRecounted: true },
  }))
  return { was, now: Object.values(sales).reduce((n, v) => n + v, 0) }
}

// Removes a logged call (a mistake): the rep's call count and any "calls" KPI go back down.
export function deleteCall(id, callId, who = 'You') {
  const deal = getState().deals.find((d) => d.id === id)
  const call = deal?.calls?.find((c) => c.id === callId)
  if (!call) return
  setState((s) => ({
    deals: s.deals.map((d) => (d.id === id ? addHistory({ ...d, calls: d.calls.filter((c) => c.id !== callId) }, { kind: 'edit', text: `Call log removed (${OUTCOME_LABEL[call.outcome]}, ${call.minutes} min)`, by: who }) : d)),
    members: s.members.map((m) => (m.id === call.by ? { ...m, calls: Math.max(0, (m.calls ?? 0) - 1) } : m)),
  }))
  bumpKpis(call.by, 'calls', -1)
}

// Ends a live call early.
export function endCall(memberId) {
  setState((s) => ({ members: s.members.map((m) => (m.id === memberId ? { ...m, task: 'typing', callUntil: 0 } : m)) }))
}

// Pictures, videos, audio and PDFs a person attaches to a card (a campaign's artwork, a recording...). They are
// stored like documents, next to them, and shown inline. The reps write briefs, scripts and shot lists; they do
// not make pictures, video or audio themselves.
export const MAX_ATTACHMENT = 25_000_000
export const attachmentKind = (type, name = '') => (/^image\//.test(type) ? 'image' : /^video\//.test(type) ? 'video' : /^audio\//.test(type) ? 'audio' : /pdf/.test(type) || /\.pdf$/i.test(name) ? 'pdf' : 'file')
export async function addAttachment(id, file, by = 'You') {
  if (file.size > MAX_ATTACHMENT) {
    toast({ tone: 'info', title: 'File too large', body: `${file.name} is over ${Math.round(MAX_ATTACHMENT / 1e6)} MB.` })
    return null
  }
  const blobId = `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
  await putBlob(blobId, file)
  const att = { id: blobId, name: file.name, type: file.type, kind: attachmentKind(file.type, file.name), size: file.size, at: Date.now(), by }
  setState((s) => ({ deals: s.deals.map((d) => (d.id === id ? addHistory({ ...d, attachments: [...(d.attachments ?? []), att] }, { kind: 'edit', text: `Attached ${file.name}`, by }) : d)) }))
  return att
}
export function removeAttachment(id, attId) {
  deleteBlob(attId)
  setState((s) => ({ deals: s.deals.map((d) => (d.id === id ? { ...d, attachments: (d.attachments ?? []).filter((a) => a.id !== attId) } : d)) }))
}

export function addDealNote(id, text) {
  const body = text.trim()
  if (!body) return
  const note = { id: nextId(), at: Date.now(), text: body }
  setState((s) => ({ deals: s.deals.map((d) => (d.id === id ? { ...d, notes: [note, ...(d.notes ?? [])] } : d)) }))
}

export function deleteDealNote(id, noteId) {
  setState((s) => ({ deals: s.deals.map((d) => (d.id === id ? { ...d, notes: (d.notes ?? []).filter((n) => n.id !== noteId) } : d)) }))
}

// Every card that was opened from this one, and the ones those opened, so a wrong sale can go with its proposal and invoice.
export function linkedCards(id, deals = getState().deals) {
  const out = []
  const walk = (parent) => deals.filter((d) => d.linkedFrom === parent).forEach((d) => !out.some((x) => x.id === d.id) && (out.push(d), walk(d.id)))
  walk(id)
  return out
}

export function deleteDeal(id, by = 'You', { withLinked = false } = {}) {
  const deal = getState().deals.find((d) => d.id === id)
  if (!deal) return
  const gone = [deal, ...(withLinked ? linkedCards(id) : [])]
  for (const d of gone) {
    notify({ type: 'task.delete', id: d.id }, by)
    for (const f of d.files ?? []) for (const v of f.versions) deleteBlob(v.blobId)
    for (const a of d.attachments ?? []) deleteBlob(a.id)
  }
  const ids = new Set(gone.map((d) => d.id))
  setState((s) => ({
    deals: s.deals.filter((d) => !ids.has(d.id)),
    approvals: s.approvals.filter((a) => !ids.has(a.dealId)),
    emails: s.emails.filter((e) => !ids.has(e.dealId)),
    dealOpen: ids.has(s.dealOpen) ? null : s.dealOpen,
    members: gone.reduce((ms, d) => uncredit(ms, d, true), s.members),
  }))
  toast({ tone: 'info', title: gone.length > 1 ? `${gone.length} cards deleted` : 'Deal deleted', body: `${deal.company} · ${deal.title}` })
}

export function exportDealsCsv(deals, members) {
  const name = (id) => members.find((m) => m.id === id)?.name ?? ''
  const rows = [
    [`${cap(PACK.terms.item)} ID`, 'Title', 'Company', 'Value', 'Stage', 'Owner', 'Created', 'Updated'],
    ...deals.map((d) => [d.id, d.title, d.company, d.value, d.stage, name(d.ownerId), new Date(d.createdAt).toISOString(), new Date(d.updatedAt).toISOString()]),
  ]
  const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `${PACK.terms.items}-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}
