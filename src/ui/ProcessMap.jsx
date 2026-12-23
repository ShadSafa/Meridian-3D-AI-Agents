import { KINDS } from '../docs/content'
import { PIPELINES, pipelineOfStage } from '../data/crm'
import { PACK } from '../pack'

// The process of one pipeline, read from the pack: each step in order, who can do it, the documents it
// needs and the documents it produces, and the handoffs into other pipelines. Nothing here is stored:
// change the pack (stages, docs.auto, docTemplates) and the map follows.
const docName = ({ kind, format, gate = true }) => `${KINDS[kind]?.label ?? kind} (${format.toUpperCase()})${gate === false ? ' · internal' : ''}`
const plain = ({ kind }) => KINDS[kind]?.label ?? kind
const rules = (s) => [].concat(s.opens ?? [])
const stageDef = (id) => PIPELINES.flatMap((p) => p.stages).find((s) => s.id === id)
const roleOf = (name) => PACK.roster.find((m) => m.name === name)?.role ?? ''

export default function ProcessMap({ pipeline }) {
  const auto = PACK.docs?.auto ?? {}
  const made = []
  // Where cards come from: any step in another pipeline that opens this pipeline's first stage.
  const first = pipeline.stages[0]
  const from = PIPELINES.flatMap((p) => p.stages.filter((s) => rules(s).some((o) => o.stage === first.id)).map((s) => ({ p, s })))[0]
  const rows = pipeline.stages.map((s, i) => {
    let input = [...made]
    if (i === 0) input = [from ? `Handoff note and card from "${from.s.label}" (${from.p.name})` : 'A new card entered by a person', ...input]
    if (s.kind === 'won') input = ['All the documents above, finished']
    if (s.kind === 'lost') input = ['The card, from any step above, when it does not go ahead']
    const outs = (auto[s.id] ?? []).map(docName)
    ;(auto[s.id] ?? []).forEach((d) => made.push(plain(d)))
    const names = s.by?.length ? s.by : pipeline.team ?? []
    const hands = rules(s).map((o) => {
      const target = stageDef(o.stage)
      const into = pipelineOfStage(o.stage).name
      const who = o.byCountry && !o.by ? 'by country' : (o.by ?? []).join(', ')
      return `Opens a card in ${into} → ${target?.label ?? o.stage}${o.when ? ` (only for ${Object.values(o.when).join(', ')})` : ''}: ${who}${o.byPillar ? ` · public training goes to ${o.byPillar.public?.join(', ')}` : ''}`
    })
    if (s.advancesParent) hands.push('Moves the sales card on to its next step')
    if (s.waits) hands.push(`Waits for the sales card. Won → ${stageDef(s.onParentWon)?.label}; lost → ${stageDef(s.onParentLost)?.label}`)
    return { s, names, input, outs, hands, n: i + 1 }
  })
  return (
    <div className="pmap">
      <p className="pmap-note">
        {pipeline.about} Lead and approver: <b>{pipeline.lead}</b>. Read each step left to right: what it needs, who can do it, what it produces. Documents marked internal go straight to the card; the others wait for your approval. Nothing is sent to a client.
      </p>
      {rows.map(({ s, names, input, outs, hands, n }) => (
        <div key={s.id} className={`pmap-step ${s.kind}`}>
          <div className="pmap-col">
            <h5>Input</h5>
            {input.length ? input.map((x) => <span key={x} className="pmap-chip in">{x}</span>) : <span className="muted">none</span>}
          </div>
          <div className="pmap-arrow">→</div>
          <div className="pmap-col pmap-box">
            <span className="pmap-n">{n}</span>
            <h4>{s.label}</h4>
            {s.job?.title && <div className="pmap-task">{s.job.title}</div>}
            {(s.sla || s.forecast) && <div className="pmap-task">{[s.sla && `Target ${s.sla}`, s.forecast && `Forecast ${s.forecast}%`].filter(Boolean).join(' · ')}</div>}
            <h5>Who</h5>
            {names.length ? (
              names.map((x) => (
                <span key={x} className="pmap-who">
                  {x}
                  <small>{roleOf(x)}</small>
                </span>
              ))
            ) : (
              <span className="muted">anyone</span>
            )}
            {names.length > 1 && <small className="pmap-sub">the least busy takes it</small>}
            {hands.map((h) => (
              <div key={h} className="pmap-hand">
                {h}
              </div>
            ))}
          </div>
          <div className="pmap-arrow">→</div>
          <div className="pmap-col">
            <h5>Output</h5>
            {outs.map((x) => <span key={x} className="pmap-chip out">{x}</span>)}
            {!outs.length && s.kind === 'open' && <span className="muted">none</span>}
            {s.kind === 'won' && <span className="pmap-end">Finished</span>}
            {s.kind === 'lost' && <span className="pmap-end lost">Closed without a result</span>}
          </div>
        </div>
      ))}
    </div>
  )
}
