import { PACK, cap } from '../pack'
import { useScope } from '../lib/useScope'
import { useCallback, useMemo, useRef, useState } from 'react'
import { COMPANIES } from '../data/crm'
import { fmtMetric, timeAgo } from '../lib/stats'
import { useClickOutside } from '../lib/useClickOutside'
import { playSfx, setSound } from '../audio/sfx'
import { useSound } from '../audio/useSound'
import { useNow } from '../lib/useNow'
import { selectMember, setState, setTab, togglePanel, useStore } from '../store'
import { Avatar } from './bits'
import Icon from './Icon'
import { PANELS } from './panels'

function SearchPopover({ onClose }) {
  const [q, setQ] = useState('')
  const members = useStore((s) => s.members)
  const deals = useStore((s) => s.deals)
  const query = q.trim().toLowerCase()

  const results = useMemo(() => {
    if (!query) return []
    const hit = (text) => text.toLowerCase().includes(query)
    return [
      ...members.filter((m) => hit(m.name) || hit(m.role)).map((m) => ({ key: m.id, kind: 'Rep', title: m.name, sub: m.role, color: m.color, go: () => (setTab('overview'), selectMember(m.id)) })),
      ...deals
        .filter((d) => hit(d.id) || hit(d.title) || hit(d.company))
        .slice(0, 6)
        .map((d) => ({ key: d.id, kind: 'Deal', title: `${d.company} · ${d.title}`, sub: `${d.id} · ${fmtMetric(d.value)} · ${d.stage}`, go: () => (setTab('pipeline'), setState({ focusDeal: d.id })) })),
      ...COMPANIES.filter((c) => hit(c.name) || hit(c.contact)).map((c) => ({ key: c.name, kind: 'Contact', title: c.contact, sub: c.name, color: c.color, go: () => (setTab('contacts'), setState({ contactQuery: c.name })) })),
    ].slice(0, 9)
  }, [query, members, deals])

  return (
    <div className="popover search-pop">
      <label className="search-field">
        <Icon name="search" size={16} />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search reps, deals, contacts…" />
      </label>
      {query && (
        <ul className="pop-list">
          {results.length === 0 && <li className="muted-row">No results for “{q}”</li>}
          {results.map((r) => (
            <li key={r.key}>
              <button
                onClick={() => {
                  r.go()
                  onClose()
                }}
              >
                <span className="kind">{r.kind}</span>
                <span className="grow">
                  <b>{r.title}</b>
                  <small>{r.sub}</small>
                </span>
                <Icon name="arrow" size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// Compass's coaching visits are not news: his tips are in the Remarks window, so the bell leaves them out.
const newsOnly = (list) => list.filter((a) => a.type !== 'coach')

function NotificationsPopover() {
  const activity = newsOnly(useStore((s) => s.activity))
  const now = useNow(5000)
  return (
    <div className="popover notif-pop">
      <header>
        <b>Notifications</b>
        <small>{activity.length} updates this session</small>
      </header>
      <ul className="pop-list">
        {activity.length === 0 && <li className="muted-row">Nothing yet. {cap(PACK.terms.items)} will show up here.</li>}
        {activity.slice(0, 8).map((a) => (
          <li key={a.id} className="notif">
            <span className={`notif-dot ${a.type}`} />
            <span className="grow">
              <b>{a.text}</b>
              <small>
                {a.amount ? `${fmtMetric(a.amount)} · ` : ''}
                {timeAgo(a.at, now)}
              </small>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function Header() {
  const sound = useSound()
  const tab = useStore((s) => s.tab)
  const panel = useStore((s) => s.panel)
  const scope = useScope()
  const allApprovals = useStore((s) => s.approvals)
  const approvals = allApprovals.filter((a) => scope.has(a.repId)).length
  const settings = useStore((s) => s.settings)
  const activity = newsOnly(useStore((s) => s.activity))
  const [open, setOpen] = useState(null)
  const [seen, setSeen] = useState(0)
  const ref = useRef()
  const close = useCallback(() => setOpen(null), [])
  useClickOutside(ref, close, open !== null)
  const unread = Math.max(0, activity.length - seen)

  const toggle = (name) => {
    if (name === 'notif') setSeen(activity.length)
    setOpen((o) => (o === name ? null : name))
  }

  return (
    <header className="header">
      <div className="brand">
        {settings.logo?.light ? (
          <img className="brand-logo" src={settings.logo.light} alt={settings.brand} />
        ) : (
          <>
            <span className="brand-mark">
              <Icon name="layers" size={18} stroke={2.2} />
            </span>
            <b>{settings.brand}</b>
          </>
        )}
      </div>

      <nav className="widget-bar" aria-label="Dashboard widgets">
        {PANELS.map((p) => (
          <button
            key={p.id}
            className={tab === 'overview' && panel === p.id ? 'active' : ''}
            onClick={() => {
              if (tab !== 'overview') {
                setTab('overview')
                setState({ panel: p.id })
              } else togglePanel(p.id)
            }}
            aria-label={p.label}
          >
            <Icon name={p.icon} size={18} />
            <span className="dock-tip">{p.label}</span>
            {p.id === 'workforce' && approvals > 0 && <i className="badge-dot">{approvals}</i>}
          </button>
        ))}
      </nav>

      <div className="header-right" ref={ref}>
        <div className="icon-group">
          <button className={sound.on ? 'on' : ''} onClick={() => { setSound({ on: !sound.on }); if (!sound.on) setTimeout(() => playSfx('pop'), 60) }} aria-label={sound.on ? 'Turn office sounds off' : 'Turn office sounds on'} title={sound.on ? 'Sounds on' : 'Sounds off'}>
            <Icon name={sound.on ? 'volume' : 'volumeOff'} />
          </button>
          <button className={open === 'search' ? 'on' : ''} onClick={() => toggle('search')} aria-label="Search">
            <Icon name="search" />
          </button>
          <button className={open === 'notif' ? 'on' : ''} onClick={() => toggle('notif')} aria-label="Notifications">
            <Icon name="bell" />
            {unread > 0 && <i className="badge-dot">{Math.min(9, unread)}</i>}
          </button>
          <button onClick={() => setState({ novaOpen: true })} aria-label={`Ask ${PACK.head.name}`}>
            <Icon name="sparkle" />
          </button>
        </div>
        <div className="profile">
          <Avatar name={settings.adminName || 'Admin'} color="#2A2A2E" size={36} />
          <div>
            <b>{settings.adminName}</b>
            <small>{settings.adminRole}</small>
          </div>
        </div>
        {open === 'search' && <SearchPopover onClose={close} />}
        {open === 'notif' && <NotificationsPopover />}
      </div>
    </header>
  )
}
