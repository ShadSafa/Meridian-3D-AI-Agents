import { CURRENT_MONTH } from '../data/team'
import { fmtMetric, fmtMoney, pctOf, pipelineStats, ranked, teamTotals } from '../lib/stats'
import { walking } from '../scene/nav'
import { findMember, getState, pushActivity, setNova, updateMember } from '../store'
import { PACK, fill, packVars } from '../pack'
import { agentExtra, kpiBrief } from '../agentCfg'
import { agentStyle, dealJob } from './skills'
import { llmChat } from './provider'
import { LOST, OPEN_STAGES, WON } from '../data/crm'
import { addLog, coachCandidates, findGaps, pairingLine } from '../coach'

// The shared persona prompt, from the office pack.
export const persona = () => fill(PACK.persona, packVars({ brand: getState().settings.brand }))

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
// Strips quotes, whitespace and a leading "Name:" speaker label from model output.
export const tidy = (text = '') =>
  text
    .replace(/^\s*[A-Z][a-z]{1,11}:\s*/, '')
    .replace(/^["'“\s]+|["'”\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
export const online = () => getState().ai.status === 'online'
export const readTime = (text = '') => Math.min(9000, Math.max(3500, text.length * 55))

export async function everyoneSeated(timeout = 20000) {
  const start = Date.now()
  await sleep(600)
  while (walking.size && Date.now() - start < timeout) await sleep(300)
}

export function pipelineLine(deals) {
  const p = pipelineStats(deals)
  const stages = OPEN_STAGES.map((st) => `${st} ${p.get(st).count} (${fmtMetric(p.get(st).value)})`)
  const biggest = deals
    .filter((d) => OPEN_STAGES.includes(d.stage))
    .sort((a, b) => b.value - a.value)
    .slice(0, 3)
    .map((d) => `${d.id} ${d.company} ${fmtMetric(d.value)} at ${d.stage}`)
  return `Pipeline: ${stages.join(', ')}. ${WON} ${p.won.count}, ${LOST} ${p.lost.count}, win rate ${p.winRate}%. Biggest open ${PACK.terms.items}: ${biggest.join('; ') || 'none'}.`
}

export function teamSnapshot(state = getState()) {
  const t = teamTotals(state.members)
  const rows = ranked(state.members).map(
    (m, i) => `${i + 1}. ${m.name} (${m.role}): ${fmtMetric(m.sales)} of ${fmtMetric(m.target)} target (${pctOf(m.sales, m.target)}%), ${m.deals} ${PACK.terms.items}, ${m.calls} calls`,
  )
  const behind = [...state.members]
    .sort((a, b) => a.sales / a.target - b.sales / b.target)
    .slice(0, 2)
    .map((m) => `${m.name} (${pctOf(m.sales, m.target)}% of target)`)
  return [
    `${CURRENT_MONTH} so far: team revenue ${fmtMetric(t.sales)} of ${fmtMetric(t.target)} (${t.progress}%), ${t.deals} ${PACK.terms.items}, average ${PACK.terms.item} ${fmtMetric(t.avgDeal)}.`,
    'Everyone is working at their desks.',
    'Leaderboard:',
    ...rows,
    `Furthest from target: ${behind.join(' and ')}.`,
    pipelineLine(state.deals),
  ].join('\n')
}

// One-shot generation. Leave `context` on to include the live team numbers;
// small focused jobs (a rep's email) skip it so they answer much faster.
export async function llm(prompt, options, system = persona(), { context = true, priority = 1, model, meta } = {}) {
  const msg = await llmChat({
    model,
    meta,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: context ? `${teamSnapshot()}\n\n${prompt}` : prompt },
    ],
    options,
    priority,
  })
  return tidy(msg.content)
}

// Used when no AI model is reachable. A pack can replace any line with
// "coachTips": { done, close, lowConversion, behind, steady }; placeholders are
// {name} {pct} {gap} {items}.
const TIPS = {
  done: '{name}, target smashed! Ask your happiest client for two referrals and help a teammate close one today.',
  close: '{name}, only {gap} to go. Follow up your two warmest {items} before lunch and ask for the signature.',
  lowConversion: '{name}, great call volume. Open with one sharp question about their pain to turn more calls into next steps.',
  behind: '{name}, pick your five hottest {items}, block 90 focused minutes and push each one to a clear next step.',
  steady: "{name}, you're at {pct}%. Bundle an add-on into your next offer to lift the average size.",
}

function fallbackTip(m) {
  const pct = pctOf(m.sales, m.target)
  const gap = fmtMetric(Math.max(0, m.target - m.sales))
  const conversion = m.calls ? m.deals / m.calls : 0
  const key = pct >= 100 ? 'done' : pct >= 85 ? 'close' : conversion < 0.06 ? 'lowConversion' : pct < 55 ? 'behind' : 'steady'
  return fill(PACK.coachTips?.[key] ?? TIPS[key], { name: m.name, pct, gap, items: PACK.terms.items })
}

// Where this person's open cards need a skill they lack and a colleague has.
function gapsFor(member) {
  const s = getState()
  if (s.settings.coachChecks === false) return []
  return findGaps({
    member,
    members: s.members,
    deals: s.deals.filter((d) => d.ownerId === member.id && OPEN_STAGES.includes(d.stage)),
    jobText: dealJob,
    wantedDocs: (d) => PACK.docs?.auto?.[d.stage] ?? [],
  })
}

// `useAi` is false for the coach's own rounds: the built-in tip costs nothing. Only a coaching someone asked for uses the AI.
async function coachingTip(member, gap, useAi) {
  if (useAi && online()) {
    try {
      const coachCfg = agentExtra('coach')
      const tip = await llm(
        `You are ${PACK.coach.name}, the coach robot. ${agentStyle('coach', `coaching ${member.role} ${member.name}`)} You just flew over to ${member.name}'s desk. ${kpiBrief(member, fmtMoney)} ${member.skills?.some((x) => !x.builtin) ? `${member.name}'s skills: ${member.skills.filter((x) => !x.builtin).map((x) => x.name).join(', ')}. ` : ''}${gap ? `Skills gap: ${pairingLine(gap)} Mention that. ` : ''}Say ONE short, specific, motivating coaching tip directly to ${member.name} (max ${gap ? 34 : 22} words, English). No preamble, no quotes.`,
        { temperature: coachCfg.temperature ?? 0.9, num_predict: gap ? 100 : 70 },
        persona(),
        { model: coachCfg.model || undefined, meta: { agent: 'coach', who: PACK.coach.name, job: 'coach', task: `Coaching ${member.name}`, activity: gap ? 'Coaching tip with a skills pairing' : 'Coaching tip' } },
      )
      if (tip) return tip
    } catch {
      // Gateway hiccup: fall back to the built-in coach below.
    }
  }
  return `${fallbackTip(member)}${gap ? ` ${pairingLine(gap)}` : ''}`
}

// Every Nova flight bumps the session, so a stale coaching run never
// overrides a newer one (for example a new coaching request).
let session = 0
export const cancelCoaching = () => session++

export async function coach(memberId, { auto = false } = {}) {
  const member = findMember(memberId)
  if (!member) return
  const mine = ++session
  setNova({ mode: 'guiding', targetId: memberId, bubble: null })
  const gap = gapsFor(member)[0]
  const [tip] = await Promise.all([coachingTip(member, gap, !auto), sleep(2000)])
  if (mine !== session) return
  setNova({ bubble: tip })
  const at = Date.now()
  let coachLog = addLog(findMember(memberId)?.coachLog, { at, kind: 'tip', text: tip })
  if (gap) coachLog = addLog(coachLog, { at, kind: 'pairing', text: pairingLine(gap), mentorId: gap.mentorId, skill: gap.skill })
  updateMember(memberId, { guidedUntil: at + 45000, lastTip: tip, coachLog })
  pushActivity({ type: 'coach', memberId, color: member.color, text: `${PACK.coach.name} coached ${member.name}`, detail: tip })
  await sleep(readTime(tip) + 1500)
  if (mine !== session) return
  setNova({ mode: 'patrol', targetId: null, bubble: null })
}

// The coach's own rounds. Only when there is business: someone with an open card, not visited in the last hour.
// The tip is the free built-in one; asking for coaching by hand (or through Hady) still uses the AI.
export function coachSomeone() {
  const pool = coachCandidates({ members: getState().members, deals: getState().deals, openStages: OPEN_STAGES, now: Date.now() })
    .sort((a, b) => a.sales / a.target - b.sales / b.target)
    .slice(0, 3)
  if (pool.length) coach(pool[Math.floor(Math.random() * pool.length)].id, { auto: true })
}
