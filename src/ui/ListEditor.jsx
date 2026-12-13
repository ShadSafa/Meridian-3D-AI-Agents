import Icon from './Icon'

// A small editable list of rows (trainers, milestones…). `fields` is
// [{ key, label, wide? }]; rows are plain objects kept in `value`.
export default function ListEditor({ title, hint, fields, value, onChange, addLabel, max = 12, extra }) {
  const rows = value ?? []
  const set = (i, key, v) => onChange(rows.map((r, j) => (j === i ? { ...r, [key]: v } : r)))
  return (
    <div className="span-2 list-editor">
      <span className="le-title">{title}</span>
      {hint && <small className="hint">{hint}</small>}
      {rows.map((r, i) => (
        <div className="le-row" key={i}>
          {fields.map((f) => (
            <input key={f.key} className={f.wide ? 'wide' : ''} value={r[f.key] ?? ''} onChange={(e) => set(i, f.key, e.target.value)} placeholder={f.label} aria-label={f.label} />
          ))}
          <button type="button" className="icon-btn ghost" onClick={() => onChange(rows.filter((_, j) => j !== i))} aria-label="Remove row">
            <Icon name="x" size={14} />
          </button>
        </div>
      ))}
      {rows.length < max && extra}
      {rows.length < max && (
        <button type="button" className="btn light sm" onClick={() => onChange([...rows, {}])}>
          <Icon name="plus" size={14} />
          {addLabel}
        </button>
      )}
    </div>
  )
}
