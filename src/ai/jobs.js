// A job that needs several skills (for example an invitation, an attendee list and a fee statement for one card).
// The head agent splits it by skill, hands each part to the person who can make it, runs them side by side
// up to the parallel limit, and merges the results into one item for your approval, naming who made what.
import { isOpen } from '../data/crm'
import { KINDS } from '../docs/content'
import { createDocument } from '../docs/documents'
import { jobFinished, jobLine, limitOf, nextParts, planJob } from '../jobs'
import { PACK } from '../pack'
import { findMember, getState, nextId, pushActivity, setState, toast } from '../store'
import { delegate } from './neon'
import { sleep } from './nova'

const running = new Set() // cards whose job this browser is driving
const executing = new Set() // `${dealId}:${partId}` being made now
const dealOf = (id) => getState().deals.find((d) => d.id === id)
const patchJob = (id, fn) => setState((s) => ({ deals: s.deals.map((d) => (d.id === id && d.job ? { ...d, job: fn(d.job) } : d)) }))
const setPart = (id, partId, patch) => patchJob(id, (j) => ({ ...j, parts: j.parts.map((p) => (p.id === partId ? { ...p, ...patch } : p)) }))
const name = (id) => findMember(id)?.name ?? 'Someone'

async function make(dealId, part) {
  const key = `${dealId}:${part.id}`
  executing.add(key)
  try {
    const file = await createDocument(dealId, { kind: part.kind, format: part.format, by: part.assigneeId, gate: true })
    if (file) setPart(dealId, part.id, { status: 'done', fileId: file.id, note: '' })
    else setPart(dealId, part.id, { status: 'failed', note: 'The document could not be made.' })
  } catch (err) {
    setPart(dealId, part.id, { status: 'failed', note: err?.message ?? 'Something went wrong.' })
  } finally {
    executing.delete(key)
    void runJob(dealId)
  }
}

// The head agent calls each person in, one at a time so the office stays readable, then they work side by side.
let queue = Promise.resolve()
function brief(dealId, part) {
  const deal = dealOf(dealId)
  queue = queue
    .then(async () => {
      let started = false
      const go = () => {
        started = true
        void make(dealId, part)
      }
      await delegate(part.assigneeId, `${name(part.assigneeId)}, please make the ${part.label.toLowerCase()} for ${deal.company} as a ${part.format.toUpperCase()}.`, go)
      if (!started) go()
    })
    .catch(() => {})
}

function merge(dealId) {
  const deal = dealOf(dealId)
  const job = deal?.job
  if (!job || job.status === 'done') return
  const made = job.parts.filter((p) => p.status === 'done')
  const files = (deal.files ?? []).filter((f) => made.some((p) => p.fileId === f.id))
  const issues = files.filter((f) => f.coachReview && !f.coachReview.ok).map((f) => `${f.title}: ${f.coachReview.issues.join(' ')}`)
  const text = `${jobLine(job.parts, name)}${issues.length ? ` ${PACK.coach.name} flagged: ${issues.join(' | ')}` : ''}`
  patchJob(dealId, (j) => ({ ...j, status: made.length ? 'done' : 'attention', mergedAt: Date.now() }))
  if (!made.length) {
    toast({ tone: 'info', title: `${PACK.head.name}: nothing could be made`, body: `${deal.company}: ${job.parts.map((p) => p.note).filter(Boolean)[0] ?? 'see the card'}.` })
    return
  }
  const last = files[files.length - 1]
  setState((s) => ({ approvals: [{ id: nextId(), at: Date.now(), repId: job.ownerId, dealId, company: deal.company, title: 'Documents ready', text, fileId: last?.id, from: deal.stage, to: null }, ...s.approvals].slice(0, 20) }))
  pushActivity({ type: 'email', dealId, memberId: job.ownerId, color: findMember(job.ownerId)?.color, text: `${PACK.head.name} merged ${made.length} documents for ${deal.company}`, detail: text })
  toast({ tone: 'info', title: 'Documents ready for your approval', body: `${deal.company}: ${made.length} documents, made by ${[...new Set(made.map((p) => name(p.assigneeId)))].join(', ')}.` })
}

// Starts what can start, up to the parallel limit, and merges when every part is finished.
export async function runJob(dealId) {
  if (running.has(dealId)) return
  running.add(dealId)
  try {
    // A reload leaves parts marked as working that nobody is making any more.
    for (const p of dealOf(dealId)?.job?.parts ?? []) if (p.status === 'working' && !executing.has(`${dealId}:${p.id}`)) setPart(dealId, p.id, { status: 'todo' })
    for (;;) {
      const job = dealOf(dealId)?.job
      if (!job || job.status !== 'running') break
      for (const p of nextParts(job.parts, limitOf(getState().settings))) {
        setPart(dealId, p.id, { status: 'working', startedAt: Date.now() })
        brief(dealId, p)
      }
      const now = dealOf(dealId)?.job
      if (now && jobFinished(now.parts)) {
        merge(dealId)
        break
      }
      await sleep(700)
    }
  } finally {
    running.delete(dealId)
  }
}

// Called on a timer: carry on with jobs left running by a reload.
export function resumeJobs() {
  for (const d of getState().deals) if (d.job?.status === 'running' && !running.has(d.id)) void runJob(d.id)
}

// The head agent's answer to a request for several documents on one card. Returns what he says, or null if the card or kinds are unclear.
export function startJob(deal, text) {
  const members = getState().members.filter((m) => m.active !== false)
  const parts = planJob({ text, members, ownerId: deal.ownerId, kinds: KINDS })
  if (parts.length < 1 || !isOpen(deal.stage)) return null
  if (deal.job?.status === 'running') return `${deal.company} already has a job running. Wait for it to finish.`
  const job = { id: `J${nextId()}`, status: 'running', ownerId: deal.ownerId, parts, createdAt: Date.now() }
  setState((s) => ({ deals: s.deals.map((d) => (d.id === deal.id ? { ...d, job } : d)) }))
  void runJob(deal.id)
  const limit = limitOf(getState().settings)
  const lines = parts.map((p) => (p.assigneeId ? `• ${name(p.assigneeId)}: the ${p.label.toLowerCase()} (${p.format.toUpperCase()})` : `• Nobody: the ${p.label.toLowerCase()}. ${p.note}`))
  const ready = parts.filter((p) => p.assigneeId).length
  return `Understood. I split this into ${parts.length} part${parts.length === 1 ? '' : 's'} by skill and gave each to the person who can do it. I will not make any of it myself:\n${lines.join('\n')}\n\n${ready > 1 ? `They work side by side (up to ${limit} at once). ` : ''}When they are done I will merge it into one item for your approval, with who made what.`
}
