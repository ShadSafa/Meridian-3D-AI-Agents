// The head agent takes a request that is not a sale or a proposal (a campaign, an R&D request, a trainer to
// recruit): reads what it is, opens a card in the pipeline that does that work, gives it to the person who
// owns its first step and says who does what after. Nothing is sent or posted anywhere; documents wait for
// your approval as usual.
import { addDeal, addDealNote, leastBusy, teamOf } from '../crm'
import { KINDS } from '../docs/content'
import { PIPELINES, stageOf } from '../data/crm'
import { classify, readRequest } from '../intake'
import { PACK } from '../pack'
import { getState } from '../store'
import { runAgentTask } from './agents'
import { delegate } from './neon'

const norm = (s) => String(s ?? '').trim().toLowerCase()
// A member by name, the pack's name for them, or role.
const memberByLabel = (label) => getState().members.find((m) => m.active !== false && [m.name, PACK.roster.find((r) => r.id === m.id)?.name, m.role].some((n) => norm(n) === norm(label)))

export const intakeFor = (text) => classify(text, PIPELINES)

// Who does each step and what it files, from the pipeline itself.
export function planLines(line) {
  return line.open.map((id) => {
    const st = stageOf(id)
    const who = (st.by ?? line.team ?? []).slice(0, 2).join(' or ') || 'the team'
    const docs = (PACK.docs?.auto?.[id] ?? []).map((d) => `${KINDS[d.kind]?.label ?? d.kind}${d.gate === false ? '' : ' (waits for your approval)'}`)
    return `• ${st.label ?? id}: ${who}${docs.length ? `, files ${docs.join(' and ')}` : ''}.`
  })
}

export function startIntake(text, hit = intakeFor(text)) {
  if (!hit) return null
  const line = hit.pipeline
  const req = readRequest(text, line)
  // An invoice (or any work for an outside client) needs the client and, for money, the amount.
  const external = line.intake.client === 'external'
  if (external && !req.client) return `Who is the client for this ${line.intake.label}? Give me its name (in quotes if you like) and I will open it.`
  if (line.id === 'finance' && !req.amount) return `What is the amount for ${req.client}'s ${line.intake.label}? Give me the figure and I will open it.`
  const first = stageOf(line.open[0])
  const pool = (first.by ?? line.team ?? []).map(memberByLabel).filter(Boolean)
  const owner = leastBusy(pool.length ? pool : teamOf(line.id).length ? teamOf(line.id) : getState().members.filter((m) => m.active !== false))
  if (!owner) return 'There is nobody on the team to give this to.'
  // Work for the company itself: the company is the client, and the person who owns that area acts as the client contact.
  const company = external ? req.client : line.id === 'events' && req.city ? req.city : getState().settings.brand || PACK.name
  const contact = memberByLabel(line.intake.contact)
  const card = addDeal({ title: req.title, company, value: line.id === 'finance' ? req.amount : 0, ownerId: owner.id, stage: line.open[0], contact: external ? undefined : contact?.name }, PACK.head.name)
  addDealNote(card.id, `Request from the boss: ${text.trim().slice(0, 900)}${req.channels.length ? `\nChannels: ${req.channels.join(', ')}.` : ''}${req.period ? `\nPeriod: ${req.period}.` : ''}`)
  delegate(owner.id, `${owner.name}, new ${line.intake.label} for you in ${line.name}: ${req.title}.`, () => runAgentTask(owner.id, card.id))
  const intro = `I read this as ${/^([aeiou]|r&d)/i.test(line.intake.label) ? 'an' : 'a'} ${line.intake.label} for ${line.name}. ${line.id === 'events' ? `${req.city ? `The city is ${req.city}. ` : ''}${contact ? `${contact.name} (${contact.role}) runs it and approves it.` : ''}` : external ? `The client is ${company}${req.amount ? `, ${req.amount.toLocaleString('en-US')} USD` : ''}.` : `${company} is the client${contact ? `, with ${contact.name} (${contact.role}) as the contact who approves it` : ''}.`}`
  return `${intro}\n${card.id} is open and ${owner.name} has it. The steps:\n${planLines(line).join('\n')}\nNothing is posted or sent; each document waits for your approval before the next step.`
}
