import { useMemo } from 'react'
import { orgTree } from '../lib/orgTree'
import { openConfig, useStore } from '../store'
import { PACK } from '../pack'
import { Avatar, Card } from './bits'

function Person({ node }) {
  const { m, kids } = node
  return (
    <button type="button" className="org-person" onClick={() => openConfig({ kind: 'member', id: m.id })} title={`Configure ${m.name}`}>
      <Avatar name={m.name} color={m.color} size={34} />
      <b>{m.name}</b>
      <small>{m.role}</small>
      {kids.length > 0 && <i className="org-count">{kids.length}</i>}
    </button>
  )
}

// The people under one person: those with a team of their own branch out in a row; four or more with nobody under
// them are laid out as a block, so a flat company does not become one very long line.
function Kids({ kids }) {
  const leaves = kids.filter((k) => k.kids.length === 0)
  const asBlock = leaves.length > 4
  const branches = asBlock ? kids.filter((k) => k.kids.length > 0) : kids
  const cols = Math.min(leaves.length, branches.length ? 3 : 6)
  const block = (
    <div className="org-block" style={{ '--cols': cols }}>
      {leaves.map((k) => (
        <Person key={k.m.id} node={k} />
      ))}
    </div>
  )
  if (!asBlock) return <ul>{branches.map((k) => <Branch key={k.m.id} node={k} />)}</ul>
  if (!branches.length) return block
  // Teams with people under them branch out in a row; the people with nobody under them sit together as one more branch.
  return (
    <ul>
      {branches.map((k) => (
        <Branch key={k.m.id} node={k} />
      ))}
      <li className="org-group">{block}</li>
    </ul>
  )
}

function Branch({ node }) {
  return (
    <li>
      <Person node={node} />
      {node.kids.length > 0 && <Kids kids={node.kids} />}
    </li>
  )
}

// The company chart, full width: the head agent at the top, then every rep under whoever they report to.
export default function OrgChart() {
  const members = useStore((s) => s.members)
  const roots = useMemo(() => orgTree(members), [members])
  return (
    <Card className="org-card">
      <div className="card-head">
        <div>
          <h3>Company organisation chart</h3>
          <p>Who reports to whom. Set it in each rep's Config under "Reports to"; click a person to open their Config.</p>
        </div>
      </div>
      <div className="org-scroll">
        <ul className="org-tree">
          <li>
            <button type="button" className="org-person org-boss" onClick={() => openConfig({ kind: 'head' })} title={`Configure ${PACK.head.name}`}>
              <Avatar name={PACK.head.name} color={PACK.head.look?.color ?? '#202A44'} size={34} />
              <b>{PACK.head.name}</b>
              <small>{PACK.head.role}</small>
              <i className="org-count">{roots.length}</i>
            </button>
            <Kids kids={roots} />
          </li>
        </ul>
      </div>
    </Card>
  )
}
