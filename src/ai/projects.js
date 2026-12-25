// Proposal from a brief, run by the head agent.
//
// The head agent does none of the work itself. It reads the brief, opens a card
// for it, breaks it into tasks, calls in the team member whose skills fit each
// task, and checks what comes back before anything reaches the owner:
//
//   research    (analyst)    the client, on the web when the AI provider allows it
//   topic-N     (designer)   catalogue first; a topic not in it is researched and suggested
//   trainers    (lead)       from the trainer library
//   pricing     (pricing)    waits for the fees if the brief has none
//   deck        (the owner)  writes the document in the order the brief asked for
//   review      (head)       checks the deck against the brief, then hands it to the owner
//
// Everything stays behind the approval gate: the deck is filed in the cabinet and
// nothing is sent to the client. The state lives on the card (deal.project), so it
// is saved and shared like the rest of the workspace.
import { addDeal, addDealNote, countryOwner, leastBusy, moveDeal, teamOf, updateDeal } from '../crm'
import { PIPELINES, SALES_OPEN, SALES_WON, STAGE_LABEL, pipelineOf, stageOf } from '../data/crm'
import { sameSale } from '../ceoWatch'
import { parseOrder, pickTopics, splitFees } from '../orders'
import { createDocument } from '../docs/documents'
import { allCourses } from '../library'
import { limitOf } from '../jobs'
import { DEFAULT_ATTENDEES, checkSpec, feeLines, fallbackTexts, matchTopic, parseBrief, pickTrainers, placeholderDraft, planTasks, readDraft, readyTasks } from '../projects'
import { PACK } from '../pack'
import { findMember, getState, nextId, pushActivity, pushChat, setState, toast, updateMember } from '../store'
import { delegate, say } from './neon'
import { online, sleep } from './nova'
import { llmChat } from './provider'
import { agentStyle } from './skills'

const running = new Set() // cards whose project is being driven by this browser
const executing = new Set() // `${dealId}:${taskId}` that this browser is working on now
const queuedTasks = new Set() // delegated, not yet started: not to be mistaken for stuck work

// ---------------------------------------------------------------- state on the card

const dealOf = (id) => getState().deals.find((d) => d.id === id)
const patchDeal = (id, fn) => setState((s) => ({ deals: s.deals.map((d) => (d.id === id ? fn(d) : d)) }))
const patchProject = (id, fn) => patchDeal(id, (d) => (d.project ? { ...d, project: fn(d.project) } : d))
const setTask = (id, taskId, patch) => patchProject(id, (p) => ({ ...p, tasks: p.tasks.map((t) => (t.id === taskId ? { ...t, ...patch } : t)) }))
const setData = (id, patch) => patchProject(id, (p) => ({ ...p, data: { ...p.data, ...patch } }))
const setStatus = (id, status) => patchProject(id, (p) => ({ ...p, status }))
const note = (id, text) => patchProject(id, (p) => ({ ...p, log: [...p.log, { at: Date.now(), text }].slice(-60) }))
const taskOf = (id, taskId) => dealOf(id)?.project?.tasks.find((t) => t.id === taskId)
const who = (id) => (id === 'head' ? PACK.head.name : (findMember(id)?.name ?? 'Someone'))
const tell = (content) => pushChat({ role: 'assistant', content })

const lean = (rep, job) => `You are ${rep.name}, ${rep.role} at ${getState().settings.brand}. ${agentStyle(rep, job)}`

// Why the last AI call gave nothing, in words for the boss.
let askProblem = ''
const whyNoAi = () => {
  const ai = getState().ai
  if (ai.budget === 'stopped') return 'the monthly AI budget is used up and set to stop (Settings > AI usage)'
  if (ai.status === 'checking') return 'the AI connection was still being checked'
  if (ai.status !== 'online') return 'no AI provider is set up or reachable (Settings > AI provider, and the key in the server .env)'
  return askProblem || 'the AI returned nothing'
}

// One AI call for a team member. Returns { text, sources, searched } or null when there is no AI.
// If a web search is refused or fails, it tries once more without the search so the work still gets done.
async function ask(rep, job, prompt, { tokens = 500, temperature = 0.4, web = 0, dealId, activity = '' } = {}) {
  askProblem = ''
  // Right after the page loads the AI connection is still being checked: wait for the answer instead of giving up.
  for (let i = 0; i < 40 && getState().ai.status === 'checking'; i++) await sleep(250)
  if (!online()) return null
  for (const search of web ? [web, 0] : [0]) {
    try {
      const msg = await llmChat({
        messages: [{ role: 'system', content: lean(rep, job) }, { role: 'user', content: prompt }],
        options: { temperature, num_predict: tokens, ...(search ? { webSearch: search } : {}) },
        priority: 0,
        model: rep.model || undefined,
        meta: { agent: 'rep', who: rep.name, job: 'deal', task: dealTitle(dealId), activity },
      })
      const text = String(msg.content ?? '').replace(/\*\*/g, '').trim()
      if (text) return { text, sources: msg.sources ?? [], searched: Boolean(msg.searched) }
      askProblem = 'the AI returned an empty answer'
    } catch (err) {
      askProblem = `${search ? 'the web search failed: ' : ''}${String(err?.message ?? err).slice(0, 160)}`
    }
  }
  return null
}

const dealTitle = (id) => {
  const d = id ? dealOf(id) : null
  return d ? `${d.company}: ${d.title}` : ''
}

const busy = (rep, label, dealId) => updateMember(rep.id, { working: { label, dealId } })
const free = (rep) => updateMember(rep.id, { working: null })

// ---------------------------------------------------------------- the tasks

async function doResearch(dealId, rep) {
  const { brief } = dealOf(dealId).project
  busy(rep, `Researching ${brief.client}…`, dealId)
  const got = await ask(
    rep,
    `research ${brief.client} client needs analysis`,
    `Research ${brief.client} for a training proposal on: ${brief.topics.join('; ')}.\nIn at most 180 words, as short bullet points: what the company does, its size and regions, its main brands or sectors, and anything that shows what training its people (especially supervisors and operations, supply chain or retail teams) may need. Use only facts you found. If you are not sure of a fact, leave it out. Never invent numbers. End with one line starting "Why it matters:" that says what this means for the proposal.`,
    { tokens: 900, temperature: 0.2, web: 3, dealId, activity: `Proposal: researching ${brief.client}` },
  )
  if (!got) {
    const why = whyNoAi()
    setData(dealId, { research: { mode: 'none', summary: '', sources: [], reason: why, at: Date.now() } })
    return `No research: ${why}.`
  }
  const mode = got.searched ? 'web' : 'model'
  setData(dealId, { research: { mode, summary: got.text, sources: got.sources, at: Date.now() } })
  return mode === 'web' ? `Researched online (${got.sources.length} sources).` : 'Online search was not available, so this is from general knowledge and not verified.'
}

async function doTopic(dealId, rep, taskId) {
  const p = dealOf(dealId).project
  const i = Number(taskId.split('-')[1])
  const topic = p.brief.topics[i]
  busy(rep, `Writing “${topic}”…`, dealId)
  const found = matchTopic(await allCourses(), topic)
  let entry
  if (found.course) {
    const c = found.course
    entry = { title: topic, source: 'catalogue', courseId: c.id, courseTitle: c.title, introduction: c.introduction ?? '', outline: c.outlines ?? [], objectives: c.objectives ?? [], days: c.days ?? 0, related: [] }
  } else {
    // Not in the catalogue: research and suggest.
    const related = found.related.length ? `Related courses we already teach: ${found.related.map((r) => `${r.title}${r.days ? ` (${r.days} days)` : ''}`).join('; ')}.` : ''
    const got = await ask(
      rep,
      `curriculum content outline objectives course ${topic}`,
      `We have no catalogue course called "${topic}". Suggest one for ${p.brief.client}. ${related}\nWhat we know about the client:\n${p.data.research?.summary || 'nothing yet'}\n\nReply with ONLY JSON: {"introduction": "2-3 sentences", "outline": ["6 to 8 short topics"], "objectives": ["4 to 6 outcomes starting with a verb"], "days": 2}`,
      { tokens: 800, temperature: 0.5, dealId, activity: `Proposal: outline for ${topic}` },
    )
    const draft = got ? readDraft(got.text) : null
    entry = { title: topic, source: draft ? 'drafted' : 'placeholder', courseTitle: '', ...(draft ?? placeholderDraft(topic)), related: found.related }
  }
  // Tailor it to the client with one sentence, using only what the research found.
  if (p.data.research?.summary) {
    const t = await ask(rep, `proposal introduction ${topic}`, `In ONE sentence (at most 30 words) say why "${topic}" matters for ${p.brief.client}. Use only these facts and do not add any:\n${p.data.research.summary}`, { tokens: 120, temperature: 0.3, dealId, activity: `Proposal: introduction for ${topic}` })
    if (t?.text) entry.tailored = t.text.replace(/^["“]|["”]$/g, '')
  }
  patchProject(dealId, (pr) => {
    const topics = [...(pr.data.topics ?? [])]
    topics[i] = entry
    return { ...pr, data: { ...pr.data, topics } }
  })
  await sleep(600)
  return found.course ? `Found in the catalogue: “${found.course.title}”.` : entry.source === 'drafted' ? `Not in the catalogue. Drafted a suggestion${found.related.length ? ` (closest: ${found.related[0].title})` : ''}.` : 'Not in the catalogue and no AI, so this is a placeholder.'
}

async function doTrainers(dealId, rep) {
  const p = dealOf(dealId).project
  busy(rep, 'Choosing the trainers…', dealId)
  const library = getState().settings.trainerLibrary ?? []
  const found = pickTrainers(library, p.brief.topics)
  const matched = found.matched
  const picks = found.picks.map(({ trainer: tr, topic, index }) => ({ libId: tr.id, name: tr.name, role: tr.role, credentials: tr.credentials, context: tr.context, photo: tr.photo, responsibilities: `Topic ${index + 1}: ${topic}` }))
  patchDeal(dealId, (d) => ({ ...d, trainers: picks }))
  setData(dealId, { trainers: picks.map((t) => t.name), trainerNote: !picks.length ? 'The trainer library is empty.' : matched ? '' : 'No trainer in the library lists expertise for these topics, so they are proposed in library order. Add expertise in the trainer library, or confirm them.' })
  await sleep(900)
  return picks.length ? `${picks.map((t) => t.name).join(', ')}${matched ? '.' : ': proposed from the library, please confirm.'}` : 'No trainers in the library.'
}

// Fees come from the brief or from the owner. Without them this task waits for the owner.
async function doPricing(dealId, rep) {
  const p = dealOf(dealId).project
  const f = p.brief.fees
  const amounts = p.brief.topics.map((_, i) => f.perTopic[i] || f.each || 0)
  if (amounts.every((a) => a > 0)) {
    busy(rep, 'Preparing the fee table…', dealId)
    await sleep(1500)
    applyFees(dealId, amounts, p.brief.attendees || DEFAULT_ATTENDEES)
    return 'Fees taken from the brief.'
  }
  setTask(dealId, 'pricing', { status: 'needs-input', note: 'Waiting for you: enter the fee for each training.' })
  return null
}

function applyFees(dealId, amounts, attendees) {
  const fees = feeLines(dealOf(dealId).project.brief.topics, amounts, attendees)
  setData(dealId, { fees })
  patchDeal(dealId, (d) => ({ ...d, value: fees.total }))
}

// The owner enters the fees in the Project tab.
export function submitFees(dealId, amounts, attendees) {
  const p = dealOf(dealId)?.project
  if (!p) return
  applyFees(dealId, amounts, attendees)
  setStatus(dealId, 'running')
  setTask(dealId, 'pricing', { status: 'done', note: 'Fees entered.', doneAt: Date.now() })
  note(dealId, 'You entered the fees.')
  runProject(dealId)
}

export function skipFees(dealId) {
  const p = dealOf(dealId)?.project
  if (!p) return
  applyFees(dealId, [], p.brief.attendees || DEFAULT_ATTENDEES)
  setStatus(dealId, 'running')
  setTask(dealId, 'pricing', { status: 'done', note: 'Continuing without fees: they show as “To be confirmed”.', doneAt: Date.now() })
  runProject(dealId)
}

async function doDeck(dealId, rep) {
  const p = dealOf(dealId).project
  busy(rep, 'Writing the proposal…', dealId)
  const base = fallbackTexts(p)
  const got = await ask(
    rep,
    'proposal executive summary methodology interactive practical',
    `Write parts of a training proposal for ${p.brief.client}. Topics: ${p.brief.topics.join('; ')}. Attendees per training: ${p.data.fees?.attendees ?? DEFAULT_ATTENDEES}.\nWhat we know about the client:\n${p.data.research?.summary || 'nothing'}\n${p.brief.methodologyNote ? `Methodology must ${p.brief.methodologyNote}.` : ''}\n\nReply with ONLY JSON: {"executive": "a client-facing executive summary, 70 to 100 words", "methodology": "2 sentences on how we teach", "methodologyBullets": ["4 short points"], "summary": "a closing summary of 40 to 60 words"}. Professional, no hype, no facts that are not above. Never mention a fee.`,
    { tokens: 800, temperature: 0.5, dealId, activity: 'Proposal: writing the summary and methodology' },
  )
  let texts
  try {
    const j = JSON.parse(got?.text.match(/\{[\s\S]*\}/)?.[0] ?? '')
    const s = (v) => (typeof v === 'string' && v.trim().length > 30 ? v.replace(/\s+/g, ' ').trim().slice(0, 900) : '')
    texts = { executive: s(j.executive), methodology: s(j.methodology), summary: s(j.summary), methodologyBullets: Array.isArray(j.methodologyBullets) ? j.methodologyBullets.map((x) => String(x).slice(0, 140)).filter(Boolean).slice(0, 5) : [] }
    for (const k of Object.keys(texts)) if (!texts[k] || !texts[k].length) delete texts[k]
  } catch {
    texts = {}
  }
  setData(dealId, { texts: { ...base, ...texts } })
  const file = await createDocument(dealId, { kind: 'briefProposal', format: p.brief.format, by: rep.id, gate: true })
  if (!file) throw new Error('The document could not be made.')
  setData(dealId, { fileId: file.id })
  return `Filed “${file.title}” in the cabinet.`
}

// The head agent's own task: check the deck against the brief, then hand it to the owner.
async function doReview(dealId) {
  const deal = dealOf(dealId)
  const p = deal.project
  const file = (deal.files ?? []).find((f) => f.id === p.data.fileId)
  if (!file) throw new Error('The deck is not in the cabinet.')
  const owner = findMember(p.ownerId)
  const result = checkSpec(file.spec, p)
  setData(dealId, { review: { ...result, at: Date.now() } })
  if (result.problems.length) {
    tell(`I checked ${deal.id} against your brief and found ${result.problems.length === 1 ? 'a problem' : 'problems'}:\n${result.problems.map((x) => `• ${x}`).join('\n')}\nI have not passed it to you yet.`)
    setStatus(dealId, 'attention')
    return `Found ${result.problems.length} problem${result.problems.length === 1 ? '' : 's'}.`
  }
  setState((s) => ({ approvals: [{ id: nextId(), at: Date.now(), repId: p.ownerId, dealId, company: deal.company, title: 'Proposal ready', text: `Filed “${file.title}” in the cabinet for your review.`, fileId: file.id, from: deal.stage, to: null }, ...s.approvals].slice(0, 20) }))
  setStatus(dealId, 'done')
  toast({ tone: 'info', title: `${owner?.name ?? 'The owner'}'s proposal needs your approval`, body: `${deal.company}: review “${file.title}” in the cabinet.` })
  tell(`${deal.company}'s proposal is ready. I checked every section against your brief and it follows your sequence. ${owner?.name ?? 'The owner'} filed it in the cabinet for your approval.${result.notes.length ? `\nPlease look at:\n${result.notes.map((x) => `• ${x}`).join('\n')}` : ''}`)
  return 'The deck follows the brief. Handed to the owner for approval.'
}

// What The head agent looks at when a member hands work in. A problem sends it back, once.
function verify(dealId, taskId) {
  const p = dealOf(dealId).project
  if (taskId.startsWith('topic-')) {
    const t = p.data.topics?.[Number(taskId.split('-')[1])]
    if (!t || t.outline.length < 3 || t.objectives.length < 3 || !t.introduction) return 'the outline, objectives and introduction are not all there'
  }
  if (taskId === 'research' && p.data.research?.mode === 'web' && !p.data.research.summary) return 'the research came back empty'
  return ''
}

const RUN = { research: doResearch, trainers: doTrainers, pricing: doPricing, deck: doDeck }

async function execute(dealId, task) {
  const key = `${dealId}:${task.id}`
  queuedTasks.delete(key)
  executing.add(key)
  const rep = task.assigneeId === 'head' ? null : findMember(task.assigneeId)
  try {
    const out = task.id === 'review' ? await doReview(dealId) : await (task.id.startsWith('topic-') ? doTopic(dealId, rep, task.id) : RUN[task.id](dealId, rep))
    if (out === null) return // the task is waiting for the owner
    const problem = task.id === 'review' ? '' : verify(dealId, task.id)
    const t = taskOf(dealId, task.id)
    if (problem && (t.tries ?? 0) < 1) {
      say(`${rep?.name ?? 'Team'}, ${problem}. Please do it again.`)
      setTask(dealId, task.id, { status: 'todo', tries: (t.tries ?? 0) + 1, note: `Sent back: ${problem}.` })
      return
    }
    setTask(dealId, task.id, { status: 'done', note: out, doneAt: Date.now() })
    if (rep) pushActivity({ type: 'email', dealId, memberId: rep.id, color: rep.color, text: `${rep.name} finished “${task.title}” for ${dealOf(dealId)?.company}`, detail: out })
    note(dealId, `${who(task.assigneeId)} finished: ${task.title}.`)
  } catch (err) {
    const t = taskOf(dealId, task.id)
    if ((t?.tries ?? 0) < 1) setTask(dealId, task.id, { status: 'todo', tries: (t?.tries ?? 0) + 1, note: `Trying again after: ${err?.message ?? 'an error'}` })
    else {
      setTask(dealId, task.id, { status: 'failed', note: err?.message ?? 'Something went wrong.' })
      setStatus(dealId, 'attention')
      tell(`${who(task.assigneeId)} could not finish “${task.title}”: ${err?.message ?? 'something went wrong'}. You can retry it in the card's Project tab.`)
    }
  } finally {
    if (rep) free(rep)
    executing.delete(key)
    runProject(dealId)
  }
}

// The head agent calls the person in and gives them the task, one at a time so the office stays readable.
let queue = Promise.resolve()
function brief(dealId, task) {
  const deal = dealOf(dealId)
  const rep = findMember(task.assigneeId)
  const line = { research: `${rep?.name}, research ${deal.project.brief.client} for me.`, trainers: `${rep?.name}, pick the trainers for ${deal.company}.`, pricing: `${rep?.name}, prepare the fees for ${deal.company}.`, deck: `${rep?.name}, you own the ${deal.company} proposal. Build it from what the team hands in.` }
  const text = line[task.id] ?? `${rep?.name}, ${task.title.toLowerCase()} for ${deal.company}.`
  queue = queue
    .then(async () => {
      let started = false
      const work = () => {
        started = true
        void execute(dealId, task)
      }
      await delegate(rep.id, text, work)
      if (!started) work() // the person was busy walking, so the visit was skipped: start anyway
    })
    .catch(() => {})
}

// ---------------------------------------------------------------- the loop

// Starts what can start, up to the parallel limit (Settings) at once and one task per person.
export async function runProject(dealId) {
  if (running.has(dealId)) return
  running.add(dealId)
  try {
    // A reload leaves tasks marked as working that nobody is doing any more.
    for (const t of dealOf(dealId)?.project?.tasks ?? []) if (t.status === 'working' && !executing.has(`${dealId}:${t.id}`) && !queuedTasks.has(`${dealId}:${t.id}`)) setTask(dealId, t.id, { status: 'todo' })
    for (;;) {
      const p = dealOf(dealId)?.project
      if (!p || ['done', 'attention', 'stopped'].includes(p.status)) break
      const active = p.tasks.filter((t) => t.status === 'working')
      const people = new Set(active.map((t) => t.assigneeId))
      let started = 0
      for (const t of readyTasks(p.tasks)) {
        if (active.length + started >= limitOf(getState().settings)) break
        if (people.has(t.assigneeId)) continue
        if (t.assigneeId === 'head') {
          setTask(dealId, t.id, { status: 'working', startedAt: Date.now() })
          void execute(dealId, t)
        } else {
          setTask(dealId, t.id, { status: 'working', startedAt: Date.now() })
          queuedTasks.add(`${dealId}:${t.id}`)
          brief(dealId, t)
        }
        people.add(t.assigneeId)
        started++
      }
      const after = dealOf(dealId)?.project
      if (!after) break
      const open = after.tasks.some((t) => t.status === 'todo' || t.status === 'working')
      const waiting = after.tasks.some((t) => t.status === 'needs-input')
      if (!open) {
        if (waiting) setStatus(dealId, 'waiting')
        break
      }
      await sleep(700)
    }
  } finally {
    running.delete(dealId)
  }
}
// Called on a timer: carry on with projects that were left running (a reload, or the owner entered fees).
export function resumeProjects() {
  for (const d of getState().deals) if (d.project && ['running', 'waiting'].includes(d.project.status) && !running.has(d.id)) runProject(d.id)
}

export function retryTask(dealId, taskId) {
  setTask(dealId, taskId, { status: 'todo', tries: 0, note: 'Trying again.' })
  setStatus(dealId, 'running')
  runProject(dealId)
}

// ---------------------------------------------------------------- starting

// The head agent's answer to a brief. Opens the card, plans the tasks, and gets the team going. Returns what he says.
export function startBriefProject(text, { parsed: given, deal: onDeal } = {}) {
  const parsed = given ?? parseBrief(text)
  if (!parsed.client || !parsed.topics.length) {
    return `I need two things from the brief to plan it: who the proposal is for and the training topics. ${!parsed.client ? 'I could not find the client. ' : ''}${!parsed.topics.length ? 'I could not find the topics: list them under "Required training topics:". ' : ''}Send it again with those and I will hand it out.`
  }
  const members = getState().members.filter((m) => m.active !== false)
  if (!members.length) return 'There is nobody on the team to give the work to.'
  const plan = planTasks(parsed, members)
  const owner = findMember(plan.ownerId)
  const f = parsed.fees
  const known = parsed.topics.every((_, i) => f.perTopic[i] || f.each)
  const project = {
    id: `P${nextId()}`,
    status: 'running',
    brief: { ...parsed, attendees: parsed.attendees || DEFAULT_ATTENDEES, text: text.slice(0, 6000) },
    ownerId: plan.ownerId,
    tasks: plan.tasks,
    data: { topics: [], research: null },
    log: [{ at: Date.now(), text: `${PACK.head.name} planned ${plan.tasks.length} tasks.` }],
    createdAt: Date.now(),
  }
  // An order already has its cards; the plan is then attached to the proposal card.
  const deal = onDeal ? { ...onDeal } : addDeal({ title: `${parsed.client}: ${parsed.topics.length} training${parsed.topics.length === 1 ? '' : 's'}`, company: parsed.client, value: 0, ownerId: plan.ownerId, project }, PACK.head.name)
  if (onDeal) patchDeal(onDeal.id, (d) => ({ ...d, project }))
  runProject(deal.id)
  const by = (id) => who(plan.tasks.find((t) => t.id === id)?.assigneeId)
  const lines = [
    `• ${by('research')}: research ${parsed.client}${online() ? '' : ' (the AI is offline, so this will be skipped)'}`,
    `• ${by('topic-0')}: the content of ${parsed.topics.length} topic${parsed.topics.length === 1 ? '' : 's'}, catalogue first, and suggest what is not in it`,
    `• ${by('trainers')}: choose the trainers`,
    `• ${by('pricing')}: the fees${known ? '' : ' (waiting for you)'}`,
    `• ${owner.name}: build the ${parsed.format.toUpperCase()} proposal`,
    `• Me: check it against your brief before it reaches you`,
  ]
  return `${onDeal ? `I put the plan on ${deal.id}, owned by ${owner.name}, as ${plan.tasks.length} tasks.` : `Understood. I opened ${deal.id} for ${parsed.client}, owned by ${owner.name}, and split the brief into ${plan.tasks.length} tasks.`} I will not do any of it myself:\n${lines.join('\n')}${known ? '' : `\n\nI need the fee for each training (${parsed.attendees || DEFAULT_ATTENDEES} attendees each). Enter them in the card's Project tab and I will carry on.`}`
}

// ---------------------------------------------------------------- orders

// The trainings for a theme: the AI chooses from the catalogue, or the catalogue is searched by keyword.
async function chooseTopics(order) {
  const courses = await allCourses()
  const titles = courses.map((c) => c.title).filter(Boolean)
  if (online() && titles.length) {
    const head = { id: 'head', name: PACK.head.name, role: PACK.head.role }
    const got = await ask(
      head,
      'choose trainings from the catalogue',
      `${order.client} needs ${order.count} trainings on: ${order.theme || 'what the order says'}.\nChoose exactly ${order.count} different courses from this catalogue that cover the need, a mix of the themes asked for. Use the titles exactly as written.\n${titles.join('\n')}\n\nReply with ONLY JSON: {"topics": ["title", "title"]}`,
      { tokens: 300, temperature: 0.2, activity: `Order: choosing trainings for ${order.client}` },
    )
    try {
      const json = got?.text.match(/\{[\s\S]*\}/)?.[0]
      const list = (JSON.parse(json).topics ?? []).map((x) => titles.find((t) => t.toLowerCase() === String(x).toLowerCase().trim())).filter(Boolean)
      const unique = [...new Set(list)]
      if (unique.length >= order.count) return unique.slice(0, order.count)
      return [...unique, ...pickTopics(courses, order.theme, order.count).filter((t) => !unique.includes(t))].slice(0, order.count)
    } catch {
      /* fall through to the keyword search */
    }
  }
  return pickTopics(courses, order.theme, order.count)
}

// An order in the user's own words. The head agent opens the sale for the country's seller, hands the
// brief to the proposals team in the right pipeline, picks the trainings and splits the budget.
export async function startOrder(text) {
  const order = parseOrder(text, { countries: PACK.countries, aliases: PACK.countryAliases })
  if (!order.client) return 'Who is the client? Give me its name (in quotes if you like) and I will plan it.'
  const members = getState().members.filter((m) => m.active !== false)
  if (!members.length) return 'There is nobody on the team to give the work to.'
  const consultancy = order.kind === 'consultancy'
  // The same order twice must not make a second sale: the totals would count it again.
  const dup = sameSale(getState().deals, { client: order.client, budget: order.budget, stages: [...SALES_OPEN, ...SALES_WON] })
  if (dup) return `I already have this one: ${dup.id}, ${dup.company}${dup.value ? ` for $${dup.value.toLocaleString('en-US')}` : ''}, at "${STAGE_LABEL[dup.stage] ?? dup.stage}" with ${findMember(dup.ownerId)?.name ?? 'its owner'}. I did not open a second card, so nothing is counted twice. If it is a different deal for the same client, change the budget or the name in your order and I will start it.`
  const line = PIPELINES.find((p) => p.id === (consultancy ? 'consultancy-sales' : PIPELINES[0].id)) ?? PIPELINES[0]
  const team = teamOf(line.id)
  const covered = countryOwner(order.country)
  const seller = covered ?? leastBusy(team.length ? team : members)
  const opener = line.open.find((st) => [].concat(stageOf(st)?.opens ?? []).some((o) => o.stage)) ?? line.open[0]
  const sale = addDeal({ title: `${order.client}: ${order.count ? `${order.count} trainings` : consultancy ? 'consultancy' : 'training'}`, company: order.client, value: order.budget, ownerId: seller.id, stage: line.open[0], contact: order.contact || undefined, country: order.country || undefined, pillar: consultancy ? 'consultancy' : 'training' }, PACK.head.name)
  addDealNote(sale.id, `Order from the boss: ${text.trim().slice(0, 900)}`)
  moveDeal(sale.id, opener, PACK.head.name)
  // The step hands a card to the least busy seller; an order keeps the seller who covers the country.
  if (getState().deals.find((d) => d.id === sale.id)?.ownerId !== seller.id) updateDeal(sale.id, { ownerId: seller.id }, PACK.head.name)
  const child = getState().deals.find((d) => d.linkedFrom === sale.id)
  const handedTo = child ? findMember(child.ownerId) : null
  const where = `${line.name}${order.country ? `, ${order.country}` : ''}`
  const lines = [
    `I read the order: ${order.client}${order.contact ? ` (contact ${order.contact})` : ''}${order.country ? `, ${order.country}` : ''}${order.budget ? `, budget $${order.budget.toLocaleString('en-US')}` : ''}.`,
    `• ${seller.name} owns the sale ${sale.id} in ${where}${order.country && !covered ? ' (nobody is set for that country, so the least busy took it)' : ''}.`,
  ]
  if (child) lines.push(`• ${handedTo?.name ?? 'The next team'} got ${child.id} in ${pipelineOf(child).name} for the proposal.`)
  if (consultancy || !order.count) return `${lines.join('\n')}\n${consultancy ? 'The brief check and the scoping follow in that pipeline, and I will chase them if they stall.' : 'Tell me how many trainings and on what, and I will plan the proposal.'}`
  const topics = await chooseTopics(order)
  if (!topics.length) return `${lines.join('\n')}\nI could not find ${order.count} courses for "${order.theme || 'that need'}" in the catalogue. Name the topics and I will plan the proposal.`
  const fees = splitFees(order.budget, topics.length)
  lines.push(`• Trainings I chose: ${topics.map((t, i) => `${t}${fees[i] ? ` ($${fees[i].toLocaleString('en-US')})` : ''}`).join('; ')}.`)
  if (!fees.length) lines.push(`• The order has no budget, so the fees wait for ${handedTo?.name ?? seller.name}.`)
  const parsed = { ...parseBrief(`Proposal for ${order.client}`), client: order.client, topics, fees: { each: 0, perTopic: fees }, ownerName: handedTo?.name ?? seller.name, research: true }
  return `${lines.join('\n')}\n\n${startBriefProject(text, { parsed, deal: child ?? sale })}`
}
