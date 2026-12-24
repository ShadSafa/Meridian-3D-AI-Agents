import { PIPELINES } from '../data/crm'
import { PACK } from '../pack'

// Handoffs of one step: "when a card reaches this step, open a card in another pipeline for someone".
// Also two flags: this step moves the card that asked for it on, and this step waits for the sales card.
const CONDITIONS = () => [
  { key: '', label: 'Always', when: undefined },
  ...Object.entries(PACK.pillars ?? {}).map(([k, label]) => ({ key: `pillar:${k}`, label: `Only when the service is ${label.toLowerCase()}`, when: { pillar: k } })),
  { key: 'seatType:group', label: 'Only for group or company-sponsored seats', when: { seatType: 'group' } },
]
const whenKey = (when) => (when ? Object.entries(when).map(([k, v]) => `${k}:${v}`).join(',') : '')

export default function StepRules({ step, ownPipelineId, ownStages, names, patch }) {
  const rules = [].concat(step.opens ?? [])
  const save = (next) => patch({ opens: next.length ? next : undefined })
  const set = (i, change) => save(rules.map((r, k) => (k === i ? { ...r, ...change } : r)))
  const conds = CONDITIONS()
  const targets = [
    ...PIPELINES.filter((p) => p.id !== ownPipelineId).map((p) => ({ group: p.name, stages: p.stages })),
    { group: 'This pipeline', stages: ownStages.filter((s) => s.id !== step.id) },
  ]
  const first = targets.find((t) => t.stages.length)?.stages[0]?.id
  return (
    <>
      <h5>Hands work to another pipeline</h5>
      {rules.length === 0 && <small className="muted">Nothing is handed over from this step.</small>}
      {rules.map((o, i) => {
        const key = whenKey(o.when)
        const known = conds.some((c) => c.key === key)
        return (
          <div key={i} className="pe-rule">
            <div className="pe-rule-row">
              <select aria-label="Condition" value={key} onChange={(e) => set(i, { when: conds.find((c) => c.key === e.target.value)?.when })}>
                {conds.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
                {!known && <option value={key}>Custom condition (kept as it is)</option>}
              </select>
              <select aria-label="Opens a card at" value={o.stage} onChange={(e) => set(i, { stage: e.target.value })}>
                {targets.map((t) => (
                  <optgroup key={t.group} label={t.group}>
                    {t.stages.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <button type="button" className="btn ghost" onClick={() => save(rules.filter((_, k) => k !== i))}>
                Remove handoff
              </button>
            </div>
            <div className="pe-who">
              {names.map((n) => (
                <label key={n} className={`pe-chip${(o.by ?? []).includes(n) ? ' on' : ''}`}>
                  <input type="checkbox" checked={(o.by ?? []).includes(n)} onChange={() => set(i, { by: (o.by ?? []).includes(n) ? o.by.filter((x) => x !== n) : [...(o.by ?? []), n] })} />
                  {n}
                </label>
              ))}
            </div>
            <div className="pe-rule-row">
              <label className="pe-gate">
                <input type="checkbox" checked={o.byCountry === true} onChange={(e) => set(i, { byCountry: e.target.checked || undefined })} />
                The key-account rep for the card's country takes it first
              </label>
              <label className="pe-gate">
                <input type="checkbox" checked={o.keepValue !== false} onChange={(e) => set(i, { keepValue: e.target.checked ? undefined : false })} />
                Carry the value across
              </label>
              <input aria-label="Title prefix" placeholder="Title prefix (optional), e.g. Group proposal: " value={o.titlePrefix ?? ''} onChange={(e) => set(i, { titlePrefix: e.target.value || undefined })} />
            </div>
          </div>
        )
      })}
      <button type="button" className="btn ghost" disabled={!first} onClick={() => save([...rules, { stage: first, by: [] }])}>
        Add a handoff
      </button>
      {step.kind === 'open' && (
        <>
          <label className="pe-gate">
            <input type="checkbox" checked={step.advancesParent === true} onChange={(e) => patch({ advancesParent: e.target.checked || undefined })} />
            When a card reaches this step, move the card that asked for it on to its next step
          </label>
          <label className="pe-gate">
            <input type="checkbox" checked={step.holdsForChild === true} onChange={(e) => patch({ holdsForChild: e.target.checked || undefined })} />
            AI reps wait here until the cards this one opened are finished (a person can still move it)
          </label>
          <label className="pe-gate">
            <input
              type="checkbox"
              checked={step.waits === true}
              onChange={(e) => patch(e.target.checked ? { waits: true, reports: true, onParentWon: ownStages.find((s) => s.kind === 'open' && s.id !== step.id)?.id, onParentLost: ownStages.find((s) => s.kind === 'lost')?.id } : { waits: undefined, reports: undefined, onParentWon: undefined, onParentLost: undefined })}
            />
            This step waits for the card that asked for it
          </label>
          {step.waits && (
            <div className="pe-rule-row">
              <label>
                <span>When that card is won, go to</span>
                <select value={step.onParentWon ?? ''} onChange={(e) => patch({ onParentWon: e.target.value })}>
                  {ownStages.filter((s) => s.id !== step.id).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>When it is closed, go to</span>
                <select value={step.onParentLost ?? ''} onChange={(e) => patch({ onParentLost: e.target.value })}>
                  {ownStages.filter((s) => s.id !== step.id).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
        </>
      )}
    </>
  )
}
