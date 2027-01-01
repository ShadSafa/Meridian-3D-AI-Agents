import { addHistory, moveDeal } from '../crm'
import { sleep } from '../ai/nova'
import { reviewFile } from '../ai/coachReview'
import { PACK } from '../pack'
import { bestColleague } from '../handoff'
import { DOC_SKILLS, builtinSkill, hasBuiltin } from '../skills'
import { findMember, getState, pushActivity, setState, toast, updateMember } from '../store'
import { deleteBlob, downloadBlob, putBlob } from './blobs'
import { EXT, FORMATS, KINDS, buildSpec, reviseSpec } from './content'
import { renderDocument } from './render'

// Documents live in the filing cabinet and belong to the card (deal) that asked
// for them. A file keeps its details on the deal: { id, kind, format, title,
// name, version, status, byId, stage, createdAt, updatedAt, spec, versions[],
// remarks[] }. status: ready (waiting for you) | changes (sent back to the rep)
// | revising (the rep is on it) | approved. The bytes are stored by blobs.js.

// ---- skills: a rep can make a format if they have its skill ----
// The four document abilities are built-in skills (see src/skills.js), switched on per agent in Config > Skills.
export { DOC_SKILLS }
// Markdown needs no skill: any rep can write it.
export const hasDocSkill = (member, format) => format === 'md' || hasBuiltin(member, format)
export const teachDocSkill = (memberId, format) =>
  updateMember(memberId, (m) => (hasBuiltin(m, format) ? {} : { skills: [...(m.skills ?? []), builtinSkill(format)] }))

const uid = () => `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
const slug = (t) => String(t).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)
const fileName = (deal, kind, version, format) => `${deal.id}_${KINDS[kind].label.replace(/\s+/g, '-')}_${slug(deal.company)}_v${version}.${EXT[format]}`

// The rep carries the document to the cabinet: they walk over, stand at it for
// a moment, and only then does the file appear (the caller files it afterwards).
async function walkToCabinet(repId, dealId, label) {
  updateMember(repId, { filing: true, atCabinet: false, working: { label, dealId } })
  const start = Date.now()
  while (Date.now() - start < 40000 && !findMember(repId)?.atCabinet) await sleep(300)
  await sleep(2400) // long enough to see the drawer slide open and the file go in
}
const leaveCabinet = (repId) => updateMember(repId, { filing: false, atCabinet: false })

const patchFile = (dealId, fileId, fn, history) =>
  setState((s) => ({
    deals: s.deals.map((d) => {
      if (d.id !== dealId) return d
      const next = { ...d, files: (d.files ?? []).map((f) => (f.id === fileId ? fn(f) : f)) }
      return history ? addHistory(next, { kind: 'edit', text: history, by: 'You' }) : next
    }),
  }))

const getFile = (dealId, fileId) => getState().deals.find((d) => d.id === dealId)?.files?.find((f) => f.id === fileId)

// A rep writes a new document for a card and files it in the cabinet.
// An R&D course outline becomes a course in the company catalogue (once per card; the catalogue shows it as a draft to check).
function addCourseFromOutline(deal, spec) {
  if ((getState().settings.customCourses ?? []).some((c) => c.sourceDeal === deal.id)) return
  const items = (heading) => String(spec.sections.find((s) => s.heading === heading)?.paragraphs?.[0] ?? '').split(/;|\n/).map((x) => x.trim().replace(/\.$/, '')).filter((x) => x && !/^to be confirmed/i.test(x))
  const course = { id: `X${Date.now().toString(36)}`, title: deal.title, category: 'R&D', introduction: `Drafted by R&D from request ${deal.id}. Check it before using it in a proposal.`, objectives: items('Objectives'), outlines: items('Module-by-module outline'), sourceDeal: deal.id, draft: true }
  setState((s) => ({ settings: { ...s.settings, customCourses: [...(s.settings.customCourses ?? []), course] } }))
  toast({ tone: 'info', title: 'New course in the catalogue', body: `${course.title} (draft from R&D)` })
}

export async function createDocument(dealId, { kind, format, by, stage, gate = false, template, spec: given } = {}) {
  const deal = getState().deals.find((d) => d.id === dealId)
  if (!deal || !KINDS[kind]) return null
  const rep = findMember(by ?? deal.ownerId)
  if (!rep) return null
  const label = `${KINDS[kind].label} (${FORMATS[format]})`
  updateMember(rep.id, { working: { label: `Writing ${KINDS[kind].label.toLowerCase()}…`, dealId } })
  try {
    const spec = given ?? (await buildSpec(kind, deal, rep))
    const blob = await renderDocument(spec, format, kind, template)
    const id = uid()
    await putBlob(id, blob)
    await walkToCabinet(rep.id, dealId, 'Filing it in the cabinet…')
    const now = Date.now()
    const file = {
      id,
      kind,
      format,
      title: spec.title,
      name: fileName(deal, kind, 1, format),
      version: 1,
      status: 'ready',
      byId: rep.id,
      stage: stage ?? deal.stage,
      template, // the template file this was made from, if the step names one
      gate, // a stage document: the card waits for your approval before the rep carries on
      createdAt: now,
      updatedAt: now,
      size: blob.size,
      spec,
      versions: [{ v: 1, blobId: id, at: now, size: blob.size, name: fileName(deal, kind, 1, format) }],
      remarks: [],
    }
    setState((s) => ({ deals: s.deals.map((d) => (d.id === dealId ? addHistory({ ...d, files: [...(d.files ?? []), file] }, { kind: 'edit', text: `${rep.name} filed ${label} in the cabinet`, by: rep.name }) : d)), cabinetPulse: now }))
    pushActivity({ type: 'email', dealId, memberId: rep.id, color: rep.color, text: `${rep.name} filed a ${label.toLowerCase()} for ${deal.company}`, detail: spec.title })
    toast({ tone: 'info', title: `${rep.name} filed a document`, body: `${deal.company} · ${label}` })
    if (kind === 'course-outline') addCourseFromOutline(deal, spec)
    if (gate) await reviewFile(dealId, id)
    return file
  } catch (err) {
    toast({ tone: 'info', title: 'Could not make the document', body: err?.message ?? 'Something went wrong.' })
    return null
  } finally {
    leaveCabinet(rep.id)
    updateMember(rep.id, { working: null })
  }
}

// Documents the pack wants made automatically at a stage (pack.docs.auto), by
// reps who have the skill, once per card.
// A card whose stage document you have not approved yet: the rep waits.
export const heldFiles = (deal) => (deal.files ?? []).filter((f) => f.gate && f.stage === deal.stage && f.status !== 'approved')

export async function autoDocuments(rep, deal) {
  const wanted = PACK.docs?.auto?.[deal.stage] ?? []
  for (const { kind, format, gate = true, template } of wanted) {
    const fresh = getState().deals.find((d) => d.id === deal.id)
    if (!fresh) continue
    if ((fresh.files ?? []).some((f) => f.kind === kind && f.stage === deal.stage)) continue
    if (kind === 'attendees' && !(fresh.attendees?.length > 0)) continue
    let maker = rep
    if (!hasDocSkill(rep, format)) {
      // The owner cannot file this type: a free colleague who can does it for them (the card stays with the owner).
      const helper = getState().settings.skillHandoffs === false ? null : bestColleague({ members: getState().members.filter((m) => !m.working && !m.visiting), format, exclude: [rep.id] })
      if (!helper) continue
      maker = helper
      setState((s) => ({ deals: s.deals.map((d) => (d.id === deal.id ? addHistory(d, { kind: 'edit', text: `${rep.name} handed the ${format.toUpperCase()} to ${helper.name}, who can file it`, by: rep.name }) : d)) }))
      pushActivity({ type: 'email', dealId: deal.id, memberId: rep.id, color: rep.color, text: `${rep.name} handed a ${format.toUpperCase()} document for ${deal.company} to ${helper.name}` })
    }
    await createDocument(deal.id, { kind, format, by: maker.id, stage: deal.stage, gate, template })
  }
}

export function addRemark(dealId, fileId, text) {
  const body = text.trim()
  if (!body) return
  patchFile(dealId, fileId, (f) => ({ ...f, remarks: [...(f.remarks ?? []), { id: uid(), at: Date.now(), text: body, state: 'open' }] }))
}

export function removeRemark(dealId, fileId, remarkId) {
  patchFile(dealId, fileId, (f) => ({ ...f, remarks: (f.remarks ?? []).filter((r) => r.id !== remarkId) }))
}

export function approveFile(dealId, fileId) {
  patchFile(dealId, fileId, (f) => ({ ...f, status: 'approved', updatedAt: Date.now() }), 'You approved a document')
  releaseHold(dealId)
}

// Once every stage document of a card is approved, the rep carries on: the card
// moves on the way it would have without the review.
function releaseHold(dealId) {
  const deal = getState().deals.find((d) => d.id === dealId)
  const item = getState().approvals.find((a) => a.dealId === dealId && a.fileId)
  if (!deal || !item || heldFiles(deal).length) return
  setState((s) => ({ approvals: s.approvals.filter((a) => a.id !== item.id) }))
  const rep = findMember(item.repId)
  if (item.to) moveDeal(dealId, item.to, rep?.name ?? 'rep')
  if (rep) updateMember(rep.id, { bubble: 'Thanks, carrying on!' })
  setTimeout(() => rep && updateMember(rep.id, { bubble: null }), 4000)
}

// Sends the open remarks back: the rep revises the document into a new version.
export async function sendBack(dealId, fileId) {
  const deal = getState().deals.find((d) => d.id === dealId)
  const file = getFile(dealId, fileId)
  const open = (file?.remarks ?? []).filter((r) => r.state === 'open')
  if (!deal || !file || !open.length || file.status === 'revising') return
  const rep = findMember(file.byId) ?? findMember(deal.ownerId)
  patchFile(dealId, fileId, (f) => ({ ...f, status: 'revising', remarks: f.remarks.map((r) => (r.state === 'open' ? { ...r, state: 'sent' } : r)) }), `You sent a document back to ${rep?.name ?? 'the rep'} with ${open.length} remark${open.length === 1 ? '' : 's'}`)
  if (rep) updateMember(rep.id, { working: { label: 'Revising document…', dealId } })
  try {
    const { spec, handled, reason, detail } = await reviseSpec(file.spec, open.map((r) => r.text), rep, deal)
    const doneIds = new Set(handled.map((i) => open[i]?.id))
    if (!doneIds.size) {
      // Nothing the rep could do without the AI: leave the remarks open instead of pasting them into the document.
      patchFile(dealId, fileId, (f) => ({ ...f, status: 'changes', remarks: f.remarks.map((r) => (r.state === 'sent' ? { ...r, state: 'open' } : r)) }))
      const why = {
        'no-course': 'No catalogue course is chosen for this card. Open the card, pick the course on its Details tab, save, then send the remark again.',
        'no-trainers': 'This card has no trainers yet. Add them in its Details tab (Add from the trainer library), save, then send the remark again.',
        'no-timeline': 'This card has no timeline yet. Add the milestones in its Details tab, save, then send the remark again.',
        'ai-failed': `The AI model did not give a usable answer${detail ? ` (${String(detail).slice(0, 120)})` : ''}. Try again, or word the remark more simply.`,
        'ai-offline': 'This needs the AI model, and none is connected. Set it up in Settings → AI assistant, or edit the downloaded file yourself.',
      }[reason]
      toast({ tone: 'info', title: `${rep?.name ?? 'The rep'} could not apply the remarks`, body: why })
      return
    }
    const blob = await renderDocument(spec, file.format, file.kind, file.template)
    const version = file.version + 1
    const blobId = uid()
    await putBlob(blobId, blob)
    if (rep) await walkToCabinet(rep.id, dealId, 'Filing the new version…')
    const now = Date.now()
    const name = fileName(deal, file.kind, version, file.format)
    patchFile(dealId, fileId, (f) => ({
      ...f,
      spec,
      title: spec.title,
      version,
      name,
      size: blob.size,
      status: doneIds.size < open.length ? 'changes' : 'ready',
      updatedAt: now,
      versions: [...f.versions, { v: version, blobId, at: now, size: blob.size, name }],
      remarks: f.remarks.map((r) => (r.state === 'sent' ? (doneIds.has(r.id) ? { ...r, state: 'done', doneInVersion: version } : { ...r, state: 'open' }) : r)),
    }))
    if (rep) {
      pushActivity({ type: 'email', dealId, memberId: rep.id, color: rep.color, text: `${rep.name} revised the ${KINDS[file.kind].label.toLowerCase()} for ${deal.company} (v${version})` })
      toast({ tone: 'info', title: `${rep.name} sent back version ${version}`, body: `${deal.company} · ${KINDS[file.kind].label}` })
    }
    setState({ cabinetPulse: now })
  } catch (err) {
    patchFile(dealId, fileId, (f) => ({ ...f, status: 'changes', remarks: f.remarks.map((r) => (r.state === 'sent' ? { ...r, state: 'open' } : r)) }))
    toast({ tone: 'info', title: 'Could not revise the document', body: err?.message ?? 'Try again.' })
  } finally {
    if (rep) {
      leaveCabinet(rep.id)
      updateMember(rep.id, { working: null })
    }
  }
}

export async function downloadVersion(dealId, fileId, v) {
  const file = getFile(dealId, fileId)
  const ver = file?.versions.find((x) => x.v === (v ?? file.version))
  if (!ver) return
  const ok = await downloadBlob(ver.blobId, ver.name)
  if (!ok) toast({ tone: 'info', title: 'File not found', body: 'The file is no longer on the server.' })
}

// A Markdown document made into a Word file at the moment it is downloaded (nothing extra is stored).
export async function downloadAs(dealId, fileId, format) {
  const file = getFile(dealId, fileId)
  const deal = getState().deals.find((d) => d.id === dealId)
  if (!file?.spec || !deal) return
  const blob = await renderDocument(file.spec, format, file.kind, file.template)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName(deal, file.kind, file.version, format)
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

export function removeFile(dealId, fileId) {
  const file = getFile(dealId, fileId)
  if (!file) return
  for (const v of file.versions) deleteBlob(v.blobId)
  setState((s) => ({ approvals: s.approvals.filter((a) => a.fileId !== fileId) }))
  setState((s) => ({ deals: s.deals.map((d) => (d.id === dealId ? addHistory({ ...d, files: (d.files ?? []).filter((f) => f.id !== fileId) }, { kind: 'edit', text: `You removed ${file.name}`, by: 'You' }) : d)) }))
}

export const filesOf = (deals) => deals.flatMap((d) => (d.files ?? []).map((f) => ({ ...f, dealId: d.id })))
// The documents made for a card at the step being approved: the held ones and any others filed there.
export const docsAtStage = (deal, from) => (deal?.files ?? []).filter((f) => f.stage === from || heldFiles(deal).some((h) => h.id === f.id))
export const needsReview = (f) => f.status === 'ready'
