import { closeReasons } from '../closeFlow'
import { agentStyle } from './skills'
import { llm, online, persona } from './nova'

// When an AI rep closes a card without a win, it says why: one reason from the same list people use, plus a
// short note, based only on what is on the card. Offline, or when the card does not say, nothing is invented.
export async function reasonForClosing(deal, rep, said = '') {
  if (!online()) return { reason: '', note: '' }
  const list = closeReasons()
  const facts = [`Company: ${deal.company}`, `Subject: ${deal.title}`, `Stage when closed: ${deal.stage}`, said && `Latest update: ${said}`, deal.note && `Earlier update: ${deal.note}`, ...(deal.notes ?? []).slice(0, 3).map((n) => `Note: ${n.text}`)].filter(Boolean).join('\n')
  try {
    const raw = await llm(
      `A card is being closed without a win.\n${facts}\n\nChoose the single best reason from this list: ${list.join('; ')}.\nReply with ONLY JSON: {"reason":"<one item from the list>","note":"<one short sentence>"}.\nUse only the facts above. If they do not show why, use "Other" and the note "No reason was recorded." Never invent prices, competitors or names.`,
      { temperature: 0.2, num_predict: 80 },
      `${persona()}\nYou are ${rep.name}, ${rep.role}. ${agentStyle(rep, 'closing a card')}`,
      { context: false, priority: 1, model: rep.model || undefined, meta: { agent: 'rep', who: rep.name, job: 'close', task: `${deal.company}: ${deal.title}`, activity: 'Giving the reason for closing' } },
    )
    const out = JSON.parse(String(raw).match(/\{[\s\S]*\}/)?.[0] ?? '')
    const reason = list.find((r) => r.toLowerCase() === String(out.reason ?? '').toLowerCase()) ?? 'Other'
    return { reason, note: String(out.note ?? '').replace(/\s+/g, ' ').trim().slice(0, 160) }
  } catch {
    return { reason: '', note: '' }
  }
}
