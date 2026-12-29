import { useMemo } from 'react'
import { KINDS } from '../docs/content'
import { pipelineOfStage } from '../data/crm'
import { contributorsOf, relatedJobs } from '../lib/jobTeam'
import { PACK } from '../pack'
import { openDeal, selectMember, useStore } from '../store'
import { Avatar, StagePill } from './bits'

const HEAD = { name: PACK.head.name, color: '#1f2937' }
const COACH = { name: PACK.coach.name, color: '#2f80ed' }

const useTeam = (deal) => {
  const members = useStore((s) => s.members)
  return useMemo(() => contributorsOf(deal, members, { head: HEAD, coach: COACH, docLabel: (k) => KINDS[k]?.label ?? k }), [deal, members])
}

// A few overlapping avatars on a pipeline card: the owner first, then the others who worked on the job.
export function Contributors({ deal, max = 3 }) {
  const team = useTeam(deal)
  const people = team.filter((p) => p.kind === 'rep' || p.owner)
  if (!people.length) return null
  const shown = people.slice(0, max)
  const others = people.filter((p) => !p.owner).map((p) => p.name)
  const owner = people.find((p) => p.owner)
  return (
    <span className="avatar-stack" title={`${owner ? `Owner: ${owner.name}` : ''}${others.length ? `. Also worked on it: ${others.join(', ')}` : ''}`}>
      {shown.map((p) => (
        <Avatar key={p.key} name={p.name} color={p.color} size={24} />
      ))}
      {people.length > max && <i className="avatar-more">+{people.length - max}</i>}
    </span>
  )
}

// A short line for a pipeline card: where the job came from and what it led to.
export function Relations({ deal }) {
  const deals = useStore((s) => s.deals)
  const { ancestors, children } = useMemo(() => relatedJobs(deals, deal), [deals, deal])
  if (!ancestors.length && !children.length) return null
  const parent = ancestors.at(-1)
  return (
    <p className="deal-rel">
      {parent && (
        <span title={`Opened from ${parent.id} (${pipelineOfStage(parent.stage).name})`}>
          ↳ from <b>{parent.id}</b> · {pipelineOfStage(parent.stage).name}
        </span>
      )}
      {children.length > 0 && (
        <span title={children.map((c) => `${c.deal.id} (${pipelineOfStage(c.deal.stage).name})`).join(', ')}>
          ⇢ {children.length} linked {children.length === 1 ? 'job' : 'jobs'}
        </span>
      )}
    </p>
  )
}

function JobRow({ job, here, tag, depth = 0 }) {
  const members = useStore((s) => s.members)
  const owner = members.find((m) => m.id === job.ownerId)
  const line = pipelineOfStage(job.stage)
  return (
    <li className={`rel-row${here ? ' here' : ''}`} style={{ marginLeft: depth * 18 }}>
      <button type="button" disabled={here} onClick={() => openDeal(job.id)} title={here ? 'This job' : `Open ${job.id}`}>
        <span className="rel-tag">{tag}</span>
        <b className="job-no">{job.id}</b>
        <span className="rel-main">
          <b>{job.title}</b>
          <small>
            {line.name} · {job.company}
          </small>
        </span>
        <StagePill stage={job.stage} />
        {owner && (
          <span className="rel-owner">
            <Avatar name={owner.name} color={owner.color} size={22} />
            {owner.name}
          </span>
        )}
      </button>
    </li>
  )
}

// On the card itself: the people who worked on this job and what each did, and the jobs in other pipelines it is tied to.
export default function JobTeam({ deal }) {
  const deals = useStore((s) => s.deals)
  const team = useTeam(deal)
  const { ancestors, children } = useMemo(() => relatedJobs(deals, deal), [deals, deal])
  return (
    <>
      <section className="dp-team" aria-label="Who worked on this job">
        <h4>Who worked on this job</h4>
        <ul>
          {team.map((p) => (
            <li key={p.key}>
              {p.kind === 'rep' ? (
                <button type="button" className="team-who" onClick={() => selectMember(p.id)} title={`Show ${p.name} on the floor`}>
                  <Avatar name={p.name} color={p.color} size={30} />
                </button>
              ) : (
                <span className="team-who">
                  <Avatar name={p.name} color={p.color} size={30} />
                </span>
              )}
              <span className="team-text">
                <b>
                  {p.name} {p.owner && <em className="owner-tag">Owner</em>}
                </b>
                <small>{p.role}</small>
                <span>{p.did.join(' · ') || 'No work recorded yet'}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section className="dp-rel" aria-label="Related jobs">
        <h4>Related jobs</h4>
        {!ancestors.length && !children.length ? (
          <p className="muted">This job stands on its own: no job in another pipeline was opened from it, and it was not opened from one.</p>
        ) : (
          <ul>
            {ancestors.map((a, i) => (
              <JobRow key={a.id} job={a} tag={i === ancestors.length - 1 ? 'Opened from' : 'Earlier'} depth={i} />
            ))}
            <JobRow job={deal} here tag="This job" depth={ancestors.length} />
            {children.map((c) => (
              <JobRow key={c.deal.id} job={c.deal} tag="Opened" depth={ancestors.length + c.depth} />
            ))}
          </ul>
        )}
      </section>
    </>
  )
}
