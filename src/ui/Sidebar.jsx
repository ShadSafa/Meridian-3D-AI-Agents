import { setState, setTab, useStore } from '../store'
import Icon from './Icon'
import { TABS } from './tabs'

export default function Sidebar() {
  const tab = useStore((s) => s.tab)

  return (
    <aside className="sidebar">
      <nav className="side-group nav">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => setTab(t.id)} aria-label={t.label} title={t.label}>
            <Icon name={t.icon} />
          </button>
        ))}
      </nav>
      <div className="side-group">
        <button onClick={() => setState({ novaOpen: true })} aria-label="Ask Nova for help" title="Ask Nova">
          <Icon name="help" />
        </button>
      </div>
    </aside>
  )
}
