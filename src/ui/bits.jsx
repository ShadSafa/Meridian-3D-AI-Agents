import { STAGE_TONE, companyOf } from '../data/crm'
import { initials } from '../lib/stats'
import Icon from './Icon'

export function Avatar({ name, color, size = 32 }) {
  return (
    <span className="avatar" style={{ '--c': color, width: size, height: size, fontSize: size * 0.4 }}>
      {initials(name)}
    </span>
  )
}

export function CompanyLogo({ name, size = 30 }) {
  const c = companyOf(name)
  return (
    <span className="logo-mark" style={{ '--c': c.color, width: size, height: size, fontSize: size * 0.38 }}>
      {initials(c.name)}
    </span>
  )
}

const STAGE_LABEL = { Won: 'Completed', Lost: 'Lost', Negotiation: 'In progress', Proposal: 'In progress', Qualified: 'Qualified', Lead: 'New lead' }

export function StagePill({ stage, raw }) {
  return <span className={`pill tone-${STAGE_TONE[stage]}`}>{raw ? stage : STAGE_LABEL[stage]}</span>
}

export function Delta({ value, suffix }) {
  const up = value >= 0
  return (
    <span className={`delta ${up ? 'up' : 'down'}`}>
      <Icon name={up ? 'up' : 'down'} size={12} stroke={2.4} />
      {Math.abs(value).toFixed(1)}%{suffix ? <em>{suffix}</em> : null}
    </span>
  )
}

export function Card({ className = '', children, ...props }) {
  return (
    <section className={`card ${className}`} {...props}>
      {children}
    </section>
  )
}
