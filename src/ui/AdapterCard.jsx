import { timeAgo } from '../lib/stats'
import { useNow } from '../lib/useNow'
import { useStore } from '../store'
import { Card } from './bits'

// Shows whether the dashboard is reading from the client's own system.
export default function AdapterCard() {
  const a = useStore((s) => s.adapter)
  const now = useNow(10000)
  if (!a) return null
  return (
    <Card>
      <div className="card-head">
        <div>
          <h3>Connected system</h3>
          <p>The team and tasks come from the client's own system. Changes made here are sent back to it.</p>
        </div>
      </div>
      <dl className="kv">
        <dt>Status</dt>
        <dd>{a.ok === null ? 'Connecting…' : a.ok ? 'Connected' : (a.error ?? 'Not reachable')}</dd>
        <dt>Last update</dt>
        <dd>{a.syncedAt ? timeAgo(a.syncedAt, now) : 'None yet'}</dd>
        <dt>Pushed events</dt>
        <dd>{a.webhook ? 'Accepted at /api/webhook' : 'Off (set WEBHOOK_TOKEN to turn on)'}</dd>
        {a.counts && (
          <>
            <dt>Showing</dt>
            <dd>
              {a.counts.agents} team members · {a.counts.tasks} tasks
            </dd>
          </>
        )}
      </dl>
    </Card>
  )
}
