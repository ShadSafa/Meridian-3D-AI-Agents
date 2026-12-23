import { PACK } from '../pack'

// The words and fields of one pipeline: what a card is called, the labels of its form, and which fields and tabs it has.
const DEFAULTS = () => ({ item: PACK.terms.item, items: PACK.terms.items, titleLabel: 'Title', companyLabel: 'Company', valueLabel: 'Value', valueRequired: true, companyRequired: true, course: false, attendees: false, email: true })

export default function PipelineWords({ terms, onChange }) {
  const t = { ...DEFAULTS(), ...terms }
  const set = (patch) => onChange({ ...terms, ...patch })
  const text = (k, label) => (
    <label>
      <span>{label}</span>
      <input value={t[k] ?? ''} onChange={(e) => set({ [k]: e.target.value })} />
    </label>
  )
  const tick = (k, label) => (
    <label className="pe-gate">
      <input type="checkbox" checked={t[k] === true} onChange={(e) => set({ [k]: e.target.checked })} />
      {label}
    </label>
  )
  const asksValue = t.valueLabel !== null && t.valueLabel !== undefined
  return (
    <details className="pe-words">
      <summary>Words and fields on the cards</summary>
      <div className="form-grid">
        {text('item', 'One card is called')}
        {text('items', 'Several cards are called')}
        {text('titleLabel', 'Label of the title field')}
        {text('companyLabel', 'Label of the company field')}
        <label>
          <span>Label of the value field</span>
          <input disabled={!asksValue} value={asksValue ? t.valueLabel : ''} onChange={(e) => set({ valueLabel: e.target.value })} />
        </label>
        <label className="pe-gate">
          <input type="checkbox" checked={asksValue} onChange={(e) => set({ valueLabel: e.target.checked ? DEFAULTS().valueLabel : null })} />
          Ask for a value (an amount) on each card
        </label>
      </div>
      <div className="pe-ticks">
        {tick('companyRequired', 'The company is required')}
        {asksValue && tick('valueRequired', 'The value is required')}
        {tick('course', 'Pick a course from the catalogue')}
        {tick('attendees', 'Has an Attendees tab (registrations and payments)')}
        {tick('email', 'Has an Emails tab')}
        {PACK.pillars && tick('pillar', 'Ask which service it is (training, consultancy, public)')}
        {tick('seatType', 'Ask the seat type (individual or group)')}
        {tick('meddpicc', 'Has the MEDDPICC questions (consultancy discovery)')}
        {tick('rates', 'Has the rates fields (day rate, expenses, tax, commission)')}
      </div>
    </details>
  )
}
