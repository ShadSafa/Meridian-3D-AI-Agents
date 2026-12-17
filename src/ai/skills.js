// Puts skills into an agent's prompt. The pure work (choosing, trimming,
// building the text) is in src/skills.js; this file only looks up who the agent
// is and what the company's skills are.
import { agentExtra, styleOf } from '../agentCfg'
import { buildBrief } from '../skills'
import { stageOf } from '../data/crm'
import { getState } from '../store'

// who: a team member, or 'head' / 'coach'. job: a few words about what is being done now
// (stage, document, the owner's question ...), which picks the skills that fit.
export function skillBrief(who, job = '') {
  const own = typeof who === 'string' ? (agentExtra(who).skills ?? []) : (who?.skills ?? [])
  return buildBrief({ company: getState().settings.skills ?? [], own, job })
}

// The agent's tone, custom instructions, KPIs and skills as one block for its system prompt.
export function agentStyle(who, job = '') {
  const cfg = typeof who === 'string' ? agentExtra(who) : who
  return [styleOf(cfg), skillBrief(who, job)].filter(Boolean).join('\n\n')
}

// Words describing the work on a card now (its stage job, stage and title): what skills are matched against.
export const dealJob = (d) => `${stageOf(d.stage)?.job?.title ?? ''} ${d.stage} ${d.title}`
