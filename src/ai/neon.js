import { addDeal, moveDeal } from '../crm'
import { metric } from '../metrics'
import { DEAL_TITLES, OPEN_STAGES, STAGES } from '../data/crm'
import { fmtMetric, ranked } from '../lib/stats'
import { walking } from '../scene/nav'
import { findMember, getState, pushChat, setHead, setState, updateMember } from '../store'
import { runAgentTask } from './agents'
import { startBriefProject } from './projects'
import { draftEmail } from './email'
import { coach, online, persona, pipelineLine, readTime, sleep, teamSnapshot, tidy } from './nova'
import { agentExtra } from '../agentCfg'
import { agentStyle } from './skills'
import { PACK, cap, fill, packVars } from '../pack'
import { llmChat } from './provider'
import { PANELS, PANEL_WORDS } from '../ui/panels'

// The head agent's name and role come from the office pack (and the Agent Config popup).
const { item, items, worker } = PACK.terms
const headSystem = (job = '') => `${persona()}\n${fill(PACK.headPrompt, packVars())}\n${agentStyle('head', job)}`

const TOOLS = [
  ['coach_member', `Send ${PACK.coach.name} to coach one ${worker}.`, { name: `First name of the ${worker}` }],
  ['follow_up', `Call a ${worker} into your office and have them work on a ${PACK.terms.client} ${item} right away.`, { name: `First name of the ${worker}`, company: `${cap(PACK.terms.client)} company (optional)` }],
  ['assign_lead', `Create a new ${item} and assign it to a ${worker}.`, { name: `First name of the ${worker}`, company: `${cap(PACK.terms.client)} company`, value: `${cap(item)} value as a number` }],
  ['move_deal', `Move a ${item} to another pipeline stage.`, { deal_id: `${cap(item)} id like ${PACK.terms.idPrefix}1042`, stage: STAGES.join(' | ') }],
  ['show_panel', 'Open a dashboard panel over the office so the user can see it.', { panel: PANELS.map((p) => p.id).join(' | ') }],
  ['run_brief', 'The user gave you a brief for a deliverable such as a proposal deck with several parts. You plan it and hand the tasks to your team: you never do the work yourself. Pass the whole brief exactly as the user wrote it.', { brief: 'The full brief, word for word' }],
  ['write_email', `Have a ${worker} write a full email to a ${PACK.terms.client} about one of their ${items}.`, { name: `First name of the ${worker}`, company: `${cap(PACK.terms.client)} company (optional)` }],
].map(([name, description, props]) => ({
  type: 'function',
  function: {
    name,
    description,
    parameters: {
      type: 'object',
      properties: Object.fromEntries(Object.entries(props).map(([k, d]) => [k, { type: 'string', description: d }])),
      required: Object.keys(props).filter((k) => !/optional/.test(props[k])),
    },
  },
}))

export async function say(text, ms = readTime(text)) {
  setHead({ bubble: text })
  await sleep(ms)
  if (getState().head.bubble === text) setHead({ bubble: null })
}

const findRep = (name = '') => {
  const q = String(name).toLowerCase().trim()
  if (!q) return undefined
  return getState().members.find((m) => q.includes(m.name.toLowerCase()) || m.name.toLowerCase().startsWith(q))
}

async function waitUntil(check, timeout = 15000) {
  const start = Date.now()
  while (!check() && Date.now() - start < timeout) await sleep(250)
}

// The rep walks into the head agent's office, gets the brief, walks back and does the work.
export async function delegate(repId, brief, work) {
  const rep = findMember(repId)
  if (!rep || rep.visiting) return
  updateMember(repId, { visiting: true })
  await sleep(400)
  await waitUntil(() => !walking.has(repId))
  await say(brief, 3500)
  updateMember(repId, { bubble: 'On it!' })
  await sleep(1400)
  updateMember(repId, { bubble: null, visiting: false })
  await sleep(400)
  await waitUntil(() => !walking.has(repId))
  await work?.()
}

// ---------- commands ----------

function runTool(name, args) {
  const rep = findRep(args.name)
  switch (name) {
    case 'coach_member':
      if (!rep) return null
      coach(rep.id)
      return `Sending ${PACK.coach.name} to coach ${rep.name}.`
    case 'follow_up': {
      if (!rep) return null
      const deal = getState()
        .deals.filter((d) => d.ownerId === rep.id && OPEN_STAGES.includes(d.stage))
        .find((d) => !args.company || d.company.toLowerCase().includes(String(args.company).toLowerCase()))
      if (!deal) return `${rep.name} has no open ${item}${args.company ? ` with ${args.company}` : ''}.`
      delegate(rep.id, `${rep.name}, please push ${deal.company} forward today.`, () => runAgentTask(rep.id, deal.id))
      return `Calling ${rep.name} in to work on ${deal.company}.`
    }
    case 'assign_lead': {
      if (!rep || !args.company) return null
      const deal = addDeal({ title: DEAL_TITLES[Math.floor(Math.random() * DEAL_TITLES.length)], company: String(args.company), value: Number(args.value) || metric().defaultValue, ownerId: rep.id }, PACK.head.name)
      delegate(rep.id, `${rep.name}, new ${item} for you: ${deal.company}. Qualify it.`, () => runAgentTask(rep.id, deal.id))
      return `New ${item} ${deal.company} assigned to ${rep.name}.`
    }
    case 'write_email': {
      if (!rep) return null
      const mine = getState().deals.filter((d) => d.ownerId === rep.id)
      const deal =
        mine.find((d) => args.company && d.company.toLowerCase().includes(String(args.company).toLowerCase())) ??
        [...mine].filter((d) => OPEN_STAGES.includes(d.stage)).sort((a, b) => b.value - a.value)[0] ??
        mine[0]
      if (!deal) return `${rep.name} has no ${items} to email about yet.`
      draftEmail(deal.id)
      return `${rep.name} is writing an email to ${deal.company}.`
    }
    case 'run_brief': {
      const last = [...getState().chat].reverse().find((m) => m.role === 'user')?.content ?? ''
      return startBriefProject(String(args.brief ?? '').length > 60 ? String(args.brief) : last)
    }
    case 'show_panel': {
      const panel = PANELS.find((p) => p.id === String(args.panel).toLowerCase())
      if (!panel) return null
      setState({ panel: panel.id })
      return `Here's the ${panel.label.toLowerCase()}.`
    }
    case 'move_deal': {
      const deal = getState().deals.find((d) => d.id.toLowerCase() === String(args.deal_id).toLowerCase())
      const stage = STAGES.find((st) => st.toLowerCase() === String(args.stage).toLowerCase())
      if (!deal || !stage) return null
      moveDeal(deal.id, stage, PACK.head.name)
      return `${deal.id} moved to ${stage}.`
    }
    default:
      return null
  }
}

function offline(text) {
  const q = text.toLowerCase()
  const rep = getState().members.find((m) => q.includes(m.name.toLowerCase()))
  const company = getState().deals.find((d) => q.includes(d.company.toLowerCase()))?.company
  const deal = getState().deals.find((d) => q.includes(d.id.toLowerCase()))
  const stage = STAGES.find((st) => q.includes(st.toLowerCase()))
  if (/(show|open|display|see|dikha|dekh|khol)/.test(q)) {
    const hit = PANEL_WORDS.find(([, re]) => re.test(q))
    if (hit) return runTool('show_panel', { panel: hit[0] })
  }
  if (rep && /(e-?mail|mail likh|email likh)/.test(q)) return runTool('write_email', { name: rep.name, company })
  if (deal && stage) return runTool('move_deal', { deal_id: deal.id, stage })
  if (rep && /(lead|assign|naya|new)/.test(q) && company) return runTool('assign_lead', { name: rep.name, company })
  if (rep && /(follow|push|work|kaam|call)/.test(q)) return runTool('follow_up', { name: rep.name, company })
  if (rep && /(coach|help|madad|tip|guide)/.test(q)) return runTool('coach_member', { name: rep.name })
  if (/(pipeline|deals|summar|report)/.test(q)) return pipelineLine(getState().deals)
  const list = ranked(getState().members)
  return `${list[0].name} leads with ${fmtMetric(list[0].sales)}. ${pipelineLine(getState().deals)} (The AI service is offline, so I'm using my built-in brain.)`
}

// A long message asking for a deliverable (a proposal, a deck) and spelling out topics, a sequence or requirements.
export const looksLikeBrief = (t) => t.length > 160 && /\b(proposal|deck|pptx|presentation|document)\b/i.test(t) && /\b(topics?|sequence|requirements?|outline|sections?)\b/i.test(t)

export async function askNeon(text) {
  if (getState().chatBusy || !text.trim()) return
  pushChat({ role: 'user', content: text.trim() })
  // Requests to see a widget open it straight away, whatever the model says.
  const q = text.toLowerCase()
  const asked = /(show|open|display|see|dikha|dekh|khol)/.test(q) && PANEL_WORDS.find(([, re]) => re.test(q))
  if (asked) setState({ panel: asked[0] })
  setState({ chatBusy: true })
  setHead({ busy: true })
  let reply
  let isOffline = !online()
  try {
    if (looksLikeBrief(text)) {
      // A brief is planned and handed out, whether or not the AI is on: parsing it needs no model.
      reply = startBriefProject(text)
      isOffline = false
    } else if (isOffline) reply = offline(text)
    else {
      const s = getState()
      const msg = await llmChat({
        messages: [{ role: 'system', content: `${headSystem(text)}\n\nLive data:\n${teamSnapshot(s)}` }, ...s.chat.slice(-8).map(({ role, content }) => ({ role, content }))],
        tools: TOOLS,
        options: { temperature: agentExtra('head').temperature ?? 0.5, num_predict: 220 },
        priority: 2,
        model: agentExtra('head').model || undefined,
        meta: { agent: 'hady', who: PACK.head.name, job: 'chat' },
      })
      const notes = (msg.tool_calls ?? []).map((call) => {
        let args = call.function?.arguments ?? {}
        if (typeof args === 'string') {
          try {
            args = JSON.parse(args)
          } catch {
            args = {}
          }
        }
        return runTool(call.function?.name, args)
      })
      reply = tidy(msg.content) || notes.filter(Boolean).join(' ') || `I couldn't work out who you meant. Try a ${worker}'s name.`
    }
  } catch {
    isOffline = true
    reply = offline(text)
  }
  // The words the user typed decide which panel shows, not the model's guess.
  if (asked) setState({ panel: asked[0] })
  pushChat({ role: 'assistant', content: reply, offline: isOffline })
  setState({ chatBusy: false })
  setHead({ busy: false })
  say(reply.length > 180 ? `${reply.slice(0, 177)}…` : reply)
}
