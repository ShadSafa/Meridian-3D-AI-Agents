// Edits to a pipeline made in the app (Pipeline tab → Edit). They are kept on the server, in DATA_DIR/pipelines.json,
// and laid over the client's pack when the app starts, so the pack stays the default:
//   { pipelines: { <pipelineId>: { name, lead, team, about, stages: [stage...], docs: { <stageId>: [{ kind, format, gate }] } } }, log: [...] }
// This file is plain data code (no browser or React) so it can be tested.

const clone = (x) => JSON.parse(JSON.stringify(x))

// The pipelines of a pack as { id, def } where def is the editable part.
export function pipelinesOf(pack) {
  const auto = pack.docs?.auto ?? {}
  const make = (p, stages) => ({
    ...(p.created ? { created: true } : {}),
    name: p.name ?? '',
    lead: p.lead ?? '',
    team: [...(p.team ?? [])],
    about: p.about ?? '',
    ...(p.sales ? { sales: true } : {}),
    terms: clone(p.terms ?? {}),
    stages: clone(stages),
    docs: Object.fromEntries(stages.filter((s) => auto[s.id]).map((s) => [s.id, clone(auto[s.id])])),
  })
  return [{ id: pack.pipeline.id, def: make(pack.pipeline, pack.stages) }, ...(pack.pipelines ?? []).map((p) => ({ id: p.id, def: make(p, p.stages) }))]
}

// A saved edit may still use an old name of the head agent (pack.head.aka, for example "Hady" or "Dr. Hady") or of a rep (roster aka).
// Every text in it is brought up to date, so renaming the head agent does not leave stale names in saved pipelines.
const esc = (n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
function renameKnown(value, pack) {
  const head = pack.head
  const people = (pack.roster ?? []).filter((m) => m.aka?.length)
  if (!(head?.aka?.length || people.length)) return value
  const heads = (head?.aka ?? []).filter(Boolean).map(esc).join('|')
  const doctor = heads ? new RegExp(`\\bDr\\.? (?:${heads})(?: Safa)?\\b`, 'g') : null
  const plain = heads ? new RegExp(`\\b(?:${heads})\\b`, 'g') : null
  const alias = people.flatMap((m) => m.aka.map((a) => [a, m.name, new RegExp(`\\b${esc(a)}\\b`, 'g')]))
  const text = (v) => {
    for (const [a, name] of alias) if (v === a) return name // a whole value is a person's name (lead, team, by)
    let out = v
    if (doctor) out = out.replace(doctor, `the ${head.name}`).replace(plain, head.name)
    for (const [, name, re] of alias) out = out.replace(re, `the ${name}`)
    return out
  }
  const walk = (v) => (typeof v === 'string' ? text(v) : Array.isArray(v) ? v.map(walk) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v)
  return walk(value)
}

// Lays saved edits over a pack (changes and returns it).
export function applyEdits(pack, edits) {
  const all = Object.fromEntries(Object.entries(edits?.pipelines ?? {}).map(([id, def]) => [id, renameKnown(def, pack)]))
  pack.docs = pack.docs ?? {}
  pack.docs.auto = pack.docs.auto ?? {}
  for (const [id, def] of Object.entries(all)) {
    const isMain = id === pack.pipeline.id
    let target = isMain ? pack.pipeline : (pack.pipelines ?? []).find((p) => p.id === id)
    // a pipeline made in the app is added after the shipped ones
    // (an edit for a pipeline the pack does not have is one made in the app, even if an earlier save lost its flag)
    if (!target && def?.name && Array.isArray(def.stages) && def.stages.length) {
      pack.pipelines = pack.pipelines ?? []
      target = { id, name: def.name, created: true, stages: [] }
      pack.pipelines.push(target)
    }
    if (!target || !Array.isArray(def?.stages) || !def.stages.length) continue
    const oldStages = isMain ? pack.stages : target.stages
    for (const s of oldStages) delete pack.docs.auto[s.id]
    for (const [sid, list] of Object.entries(def.docs ?? {})) if (list?.length) pack.docs.auto[sid] = list
    for (const k of ['name', 'lead', 'team', 'about', 'terms', 'sales']) if (def[k] !== undefined) target[k] = def[k]
    if (isMain) pack.stages = def.stages
    else target.stages = def.stages
  }
  return pack
}

// An id for a new pipeline from its name: simple characters, not used by any pipeline in `taken`.
export function newPipelineId(name, taken) {
  const base = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'pipeline'
  let id = base
  for (let i = 2; taken.has(id); i++) id = `${base}-${i}`
  return id
}

// The editable part of a new pipeline. `from` is the def of a pipeline to copy, or null for a blank one.
// `taken` holds every step id in use; the copy's steps get new ids and their own handoffs follow them.
export function startPipeline(name, from, taken, head = '') {
  const label = String(name).trim()
  taken = new Set(taken)
  if (!from) {
    const first = newStep('First step', taken)
    taken.add(first.id)
    const done = newStageId(`${label} done`, taken)
    taken.add(done)
    const closed = newStageId(`${label} closed`, taken)
    return {
      created: true,
      name: label,
      lead: head,
      team: [],
      about: '',
      terms: { item: 'card', items: 'cards', titleLabel: 'Title', companyLabel: 'Company', valueLabel: null, valueRequired: false, companyRequired: false },
      stages: [first, { id: done, label: 'Done', tone: 'green', kind: 'won', weight: 1 }, { id: closed, label: 'Closed', tone: 'red', kind: 'lost', weight: 1 }],
      docs: {},
    }
  }
  const src = clone(from)
  const map = {}
  for (const s of src.stages) {
    map[s.id] = newStageId(`${s.label} (${label})`, taken)
    taken.add(map[s.id])
  }
  const re = (id) => map[id] ?? id
  const stages = src.stages.map((s) => {
    const n = { ...s, id: map[s.id] }
    if (n.opens) n.opens = [].concat(n.opens).map((o) => ({ ...o, stage: re(o.stage) }))
    if (n.onParentWon) n.onParentWon = re(n.onParentWon)
    if (n.onParentLost) n.onParentLost = re(n.onParentLost)
    return n
  })
  const docs = Object.fromEntries(Object.entries(src.docs ?? {}).map(([k, v]) => [re(k), v]))
  return { ...src, created: true, name: label, stages, docs }
}

// A stage id from its label: readable, and unique among `taken`.
export function newStageId(label, taken) {
  const base = String(label).trim().replace(/\s+/g, ' ').slice(0, 40) || 'New step'
  let id = base
  for (let i = 2; taken.has(id); i++) id = `${base} ${i}`
  return id
}

export function newStep(label, taken) {
  const id = newStageId(label, taken)
  return {
    id,
    label: label || 'New step',
    tone: 'blue',
    kind: 'open',
    weight: 1,
    job: { title: 'Working on it', prompt: 'Step "' + (label || 'New step') + '" for {company}: "{title}". In ONE short sentence (max 24 words) say what is being done and what comes next.', fallback: 'Working on "' + (label || 'this step') + '" for {company}.' },
  }
}

// Checks one edited pipeline. ctx: { names: roster names, otherIds: Set of stage ids in the other pipelines,
// kinds: document kinds {kind: {formats}}, cards: { stageId: count }, before: ids of the steps before the edit }.
// Returns a list of plain-language problems (empty when it can be saved).
export function validate(def, ctx) {
  const out = []
  const ids = def.stages.map((s) => s.id)
  if (new Set(ids).size !== ids.length) out.push('Two steps have the same id.')
  for (const id of ids) if (ctx.otherIds.has(id)) out.push(`The step id "${id}" is already used by another pipeline.`)
  if (!String(def.name ?? '').trim()) out.push('The pipeline needs a name.')
  if ((ctx.otherNames ?? []).some((n) => String(n).trim().toLowerCase() === String(def.name ?? '').trim().toLowerCase())) out.push('Another pipeline already has this name.')
  const count = (k) => def.stages.filter((s) => s.kind === k).length
  if (count('open') < 1) out.push('Keep at least one step in progress.')
  if (count('won') !== 1) out.push('There must be exactly one finished step.')
  if (count('lost') < 1) out.push('Keep at least one closed step (for example Declined).')
  for (const s of def.stages) {
    if (!String(s.label ?? '').trim()) out.push('Every step needs a name.')
    for (const n of s.by ?? []) if (!ctx.names.has(n)) out.push(`${s.label}: ${n} is not on the team.`)
    if (s.kind === 'open' && !s.waits && !(s.job?.prompt?.trim() && s.job?.fallback?.trim())) out.push(`${s.label}: the AI task needs an instruction and a fallback sentence.`)
    for (const d of def.docs?.[s.id] ?? []) {
      if (!ctx.kinds[d.kind]) out.push(`${s.label}: unknown document type ${d.kind}.`)
      else if (!ctx.kinds[d.kind].formats.includes(d.format)) out.push(`${s.label}: ${d.kind} cannot be made as ${d.format}.`)
    }
  }
  const own = new Set(ids)
  const t = def.terms ?? {}
  if ('item' in t && !String(t.item).trim()) out.push('Say what one card is called (for example "lead").')
  if ('items' in t && !String(t.items).trim()) out.push('Say what several cards are called (for example "leads").')
  if ('titleLabel' in t && !String(t.titleLabel).trim()) out.push('The title field needs a label.')
  for (const s of def.stages) {
    for (const o of [].concat(s.opens ?? [])) {
      if (!ctx.otherIds.has(o.stage) && !own.has(o.stage)) out.push(`${s.label}: the handoff points at a step that does not exist (${o.stage}).`)
      if (!(o.by?.length || o.byCountry || o.byPillar)) out.push(`${s.label}: choose who takes the card it hands over.`)
      for (const n of o.by ?? []) if (!ctx.names.has(n)) out.push(`${s.label}: ${n} is not on the team.`)
    }
    if (s.waits) for (const k of ['onParentWon', 'onParentLost']) if (!own.has(s[k])) out.push(`${s.label}: choose which step to go to when the sales card is ${k === 'onParentWon' ? 'won' : 'closed'}.`)
  }
  for (const id of ctx.before ?? []) if (!ids.includes(id) && (ctx.cards?.[id] ?? 0) > 0) out.push(`Step "${id}" still has ${ctx.cards[id]} card(s). Move them first.`)
  return out
}
