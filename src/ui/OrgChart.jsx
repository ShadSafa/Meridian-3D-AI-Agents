import { useMemo } from 'react'
import { orgTree } from '../lib/orgTree'
import { openConfig, useStore } from '../store'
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

// The company chart, full width: the boss at the top, then every rep under whoever they report to.
export default function OrgChart() {
  const members = useStore((s) => s.members)
  const settings = useStore((s) => s.settings)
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
            <div className="org-person org-boss">
              <Avatar name={settings.adminName || 'Admin'} color="#2A2A2E" size={34} />
              <b>{settings.adminName || 'Admin'}</b>
              <small>{settings.adminRole || 'Owner'}</small>
            </div>
            <Kids kids={roots} />
          </li>
        </ul>
      </div>
    </Card>
  )
}
