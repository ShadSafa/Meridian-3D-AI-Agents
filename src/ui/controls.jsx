export function Swatches({ colors, value, onChange, label }) {
  return (
    <div className="swatches" role="radiogroup" aria-label={label}>
      {colors.map((c) => (
        <button key={c} type="button" role="radio" aria-checked={value === c} aria-label={c} className={value === c ? 'on' : ''} style={{ '--c': c }} onClick={() => onChange(c)} />
      ))}
    </div>
  )
}

export function Choice({ options, value, onChange }) {
  return (
    <div className="segmented wrap">
      {options.map(([key, label]) => (
        <button key={key} type="button" className={(value ?? '') === key ? 'active' : ''} onClick={() => onChange(key)}>
          {label}
        </button>
      ))}
    </div>
  )
}
