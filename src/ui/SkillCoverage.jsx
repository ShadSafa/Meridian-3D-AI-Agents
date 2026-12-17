import { OPEN_STAGES } from '../data/crm'
import { dealJob } from '../ai/skills'
import { coverage, gapReport } from '../handoff'
import { PACK } from '../pack'
import { useStore } from '../store'

// Who has which skill, who can file which document, and where the team is thin.
export default function SkillCoverage() {
  const members = useStore((s) => s.members)
  const deals = useStore((s) => s.deals)
  const cov = coverage({ members, deals: deals.filter((d) => OPEN_STAGES.includes(d.stage)), jobText: dealJob })
  // When every skill has one person (one role each), marking them all would say nothing.
  const allSingle = cov.skills.every((x) => x.holders.length === 1)
  const alone = new Set(allSingle ? [] : cov.alone.map((x) => x.toLowerCase()))
  return (
    <div className="skill-cov">
      <div className="tl-head">
        <div className="grow">
          <h3>Skills coverage</h3>
          <span className="hint">{gapReport(cov)}</span>
        </div>
      </div>
      <div className="sc-grid">
        <div className="sc-block">
          <h4>Documents</h4>
          {cov.docs.map((d) => (
            <div key={d.format} className={`sc-row${!d.holders.length ? ' none' : d.holders.length === 1 ? ' thin' : ''}`}>
              <b>{d.format.toUpperCase()}</b>
              <span>{d.holders.length ? d.holders.map((h) => h.name).join(', ') : 'Nobody'}</span>
            </div>
          ))}
        </div>
        <div className="sc-block">
          <h4>Skills ({cov.skills.length})</h4>
          {cov.skills.slice(0, 30).map((s) => (
            <div key={s.name} className={`sc-row${alone.has(s.name.toLowerCase()) ? ' thin' : ''}`}>
              <b>{s.name}</b>
              <span>{s.holders.map((h) => h.name).join(', ')}</span>
            </div>
          ))}
          {!cov.skills.length && <p className="hint">No {PACK.terms.worker} has a skill file yet. Add them in Configure &gt; Skills.</p>}
        </div>
        {cov.uncovered.length > 0 && (
          <div className="sc-block">
            <h4>Cards nobody's skills match ({cov.uncovered.length})</h4>
            {cov.uncovered.slice(0, 10).map((u) => (
              <div key={u.dealId} className="sc-row none">
                <b>{u.company}</b>
                <span>{u.job}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
