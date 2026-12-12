import { FLOOR_SEATS } from '../config'
import { addDeal, moveDeal } from '../crm'
import { metric } from '../metrics'
import { DEAL_TITLES, OPEN_STAGES, STAGES } from '../data/crm'
import { fmtMetric, pctOf, ranked } from '../lib/stats'
import { walking } from '../scene/nav'
import { findMember, getState, nextId, pushActivity, pushChat, setHead, setNova, setState, updateMember } from '../store'
import { runAgentTask } from './agents'
import { draftEmail } from './email'
import { cancelCoaching, coach, everyoneSeated, llm, online, persona, pipelineLine, readTime, sleep, teamSnapshot, tidy } from './nova'
import { agentExtra, styleOf } from '../agentCfg'
import { PACK, cap, fill, packVars } from '../pack'
import { llmChat } from './provider'
import { PANELS, PANEL_WORDS } from '../ui/panels'

// The head agent's name and role come from the office pack (and the Agent Config popup).
const { item, items, worker } = PACK.terms
const headSystem = () => `${persona()}\n${fill(PACK.headPrompt, packVars())}\n${styleOf(agentExtra('head'))}`

const TOOLS = [
  ['call_meeting', 'Gather the whole team at the meeting table for a stand-up meeting.', {}],
  ['end_meeting', 'End the meeting and send everyone back to their desks.', {}],
  ['coach_member', `Send ${PACK.coach.name} to coach one ${worker}.`, { name: `First name of the ${worker}` }],
  ['follow_up', `Call a ${worker} into your office and have them work on a ${PACK.terms.client} ${item} right away.`, { name: `First name of the ${worker}`, company: `${cap(PACK.terms.client)} company (optional)` }],
  ['assign_lead', `Create a new ${item} and assign it to a ${worker}.`, { name: `First name of the ${worker}`, company: `${cap(PACK.terms.client)} company`, value: `${cap(item)} value as a number` }],
  ['move_deal', `Move a ${item} to another pipeline stage.`, { deal_id: `${cap(item)} id like ${PACK.terms.idPrefix}1042`, stage: STAGES.join(' | ') }],
  ['show_panel', 'Open a dashboard panel over the office so the user can see it.', { panel: PANELS.map((p) => p.id).join(' | ') }],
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

async function say(text, ms = readTime(text)) {
  setHead({ bubble: text })
  await sleep(ms)
  if (getState().head.bubble === text) setHead({ bubble: null })
}

async function gen(prompt, fallback, system = headSystem()) {
  if (!online()) return fallback
  try {
    return (await llm(prompt, { temperature: 0.7, num_predict: 90 }, system, { priority: 2 })) || fallback
  } catch {
    return fallback
  }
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

// ---------- meetings ----------

let meetingRun = 0

export function endMeeting() {
  if (!getState().meeting) return
  meetingRun++
  setState((s) => ({ meeting: false, members: s.members.map((m) => (m.bubble ? { ...m, bubble: null } : m)) }))
  setHead({ bubble: null })
  setNova({ mode: 'patrol', targetId: null, bubble: null })
  pushActivity({ type: 'meeting', color: '#6e56cf', text: 'Meeting over, everyone back to their desks' })
}

// A real stand-up: Neon opens, four reps give AI-written updates on their
// own numbers, Neon assigns action items, minutes are saved and the reps
// go back to their desks and work the assigned deals.
export async function callMeeting() {
  if (getState().meeting) return
  const mine = ++meetingRun
  const live = () => mine === meetingRun && getState().meeting
  cancelCoaching()
  setState({ meeting: true, selectedId: null })
  setNova({ mode: 'meeting', targetId: null, bubble: null })
  pushActivity({ type: 'meeting', color: '#6e56cf', text: `${PACK.head.name} called a team stand-up` })
  const lines = []
  const speak = async (who, text) => {
    if (!live()) return
    lines.push({ speaker: who === 'neon' ? PACK.head.name : findMember(who)?.name, text })
    if (who === 'neon') await say(text)
    else {
      updateMember(who, { bubble: text })
      await sleep(readTime(text))
      updateMember(who, { bubble: null })
    }
  }

  await everyoneSeated()
  if (!live()) return
  const s = getState()
  const list = ranked(s.members.slice(0, FLOOR_SEATS))
  const total = s.members.reduce((a, m) => a + m.sales, 0)
  const target = s.members.reduce((a, m) => a + m.target, 0)
  await speak('neon', await gen('Open the daily stand-up in ONE sentence (max 25 words) with the team key number.', `Morning team! We're at ${fmtMetric(total)}, ${pctOf(total, target)}% of target. Quick updates, then actions.`))

  const speakers = [...list.slice(0, 2), ...list.slice(-2)]
  for (const rep of speakers) {
    if (!live()) return
    const top = getState()
      .deals.filter((d) => d.ownerId === rep.id && OPEN_STAGES.includes(d.stage))
      .sort((a, b) => b.value - a.value)[0]
    const focus = top ? `${top.company} (${top.stage}, ${fmtMetric(top.value)})` : 'finding new leads'
    const update = await gen(
      `You are ${rep.name}. Give your stand-up update in ONE first-person sentence (max 25 words): you're at ${pctOf(rep.sales, rep.target)}% of target and your focus is ${focus}.`,
      `I'm at ${pctOf(rep.sales, rep.target)}% of target. Today I'm focused on ${focus}.`,
      `${persona()}\nYou are ${rep.name}, ${rep.role}. Reply with just the sentence.`,
    )
    await speak(rep.id, update)
  }
  if (!live()) return

  const actions = getState()
    .deals.filter((d) => OPEN_STAGES.includes(d.stage) && getState().members.findIndex((m) => m.id === d.ownerId) < FLOOR_SEATS)
    .sort((a, b) => b.value - a.value)
    .slice(0, 3)
    .map((d) => ({ repId: d.ownerId, dealId: d.id, text: `${findMember(d.ownerId)?.name} → ${d.company} (${fmtMetric(d.value)}, ${d.stage})` }))
  await speak('neon', `Action items: ${actions.map((a) => a.text).join('; ')}. Let's go!`)
  if (!live()) return

  setState((st) => ({ meetings: [{ id: nextId(), at: Date.now(), lines, actions }, ...st.meetings].slice(0, 10) }))
  pushChat({ role: 'assistant', content: `Stand-up done. Minutes saved.\nAction items:\n${actions.map((a) => `• ${a.text}`).join('\n')}` })
  endMeeting()
  await sleep(1200)
  await waitUntil(() => !walking.size, 20000)
  for (const a of actions) await runAgentTask(a.repId, a.dealId)
}

// ---------- commands ----------

function runTool(name, args) {
  const rep = findRep(args.name)
  switch (name) {
    case 'call_meeting':
      callMeeting()
      return 'Calling everyone to the meeting table.'
    case 'end_meeting':
      endMeeting()
      return 'Meeting over, back to work.'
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
  if (/\b(end|khatam|over|back to desk|wapas)\b/.test(q) && getState().meeting) return runTool('end_meeting', {})
  if (/(meeting|stand-?up|huddle|bulao|jama)/.test(q)) return runTool('call_meeting', {})
  if (rep && /(e-?mail|mail likh|email likh)/.test(q)) return runTool('write_email', { name: rep.name, company })
  if (deal && stage) return runTool('move_deal', { deal_id: deal.id, stage })
  if (rep && /(lead|assign|naya|new)/.test(q) && company) return runTool('assign_lead', { name: rep.name, company })
  if (rep && /(follow|push|work|kaam|call)/.test(q)) return runTool('follow_up', { name: rep.name, company })
  if (rep && /(coach|help|madad|tip|guide)/.test(q)) return runTool('coach_member', { name: rep.name })
  if (/(pipeline|deals|summar|report)/.test(q)) return pipelineLine(getState().deals)
  const list = ranked(getState().members)
  return `${list[0].name} leads with ${fmtMetric(list[0].sales)}. ${pipelineLine(getState().deals)} (The AI service is offline, so I'm using my built-in brain.)`
}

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
    if (isOffline) reply = offline(text)
    else {
      const s = getState()
      const msg = await llmChat({
        messages: [{ role: 'system', content: `${headSystem()}\n\nLive data:\n${teamSnapshot(s)}` }, ...s.chat.slice(-8).map(({ role, content }) => ({ role, content }))],
        tools: TOOLS,
        options: { temperature: agentExtra('head').temperature ?? 0.5, num_predict: 220 },
        priority: 2,
        model: agentExtra('head').model || undefined,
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
