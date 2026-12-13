import { LEVELS, fmtKpi } from '../agentCfg'
import { PACK } from '../pack'
import { Suspense, useEffect, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { NeutralToneMapping } from 'three'
import { runAgentTask } from '../ai/agents'
import { draftEmail } from '../ai/email'
import { CLOSED, OPEN_STAGES } from '../data/crm'
import { delegate } from '../ai/neon'
import { coach } from '../ai/nova'
import { fmtMetric, fmtMoney, greeting, pctOf, statusOf } from '../lib/stats'
import { useNow } from '../lib/useNow'
import { cameraApi } from '../scene/cameraApi'
import Scene from '../scene/Scene'
import { openConfig, openDeal, openModal, selectMember, setState, toast, useStore } from '../store'
import { Avatar } from './bits'
import Icon from './Icon'
import { metric } from '../metrics'

function MemberPopup() {
  const member = useStore((s) => s.members.find((m) => m.id === s.selectedId))
  const nova = useStore((s) => s.nova)
  const openDeals = useStore((s) => s.deals)
  const lastWork = useStore((s) => s.agentLog.find((e) => e.repId === s.selectedId))
  const now = useNow(1000)
  if (!member) return null
  const status = member.working ? { label: member.working.label, tone: 'ai' } : statusOf(member, { nova }, now)
  const coaching = nova.mode === 'guiding' && nova.targetId === member.id
  const busy = Boolean(member.working || member.visiting)
  const mine = openDeals.filter((d) => d.ownerId === member.id && !CLOSED.includes(d.stage))
  const open = mine.length
  const top = [...mine].sort((a, b) => b.value - a.value)[0]
  // The deal being worked right now, or the one worked on last.
  const current = member.working?.dealId ? openDeals.find((d) => d.id === member.working.dealId) : null
  const recent = current ? null : openDeals.find((d) => d.id === lastWork?.dealId)
  const focus = current ?? recent
  return (
    <div className="member-pop">
      <button className="close" onClick={() => selectMember(null)} aria-label="Close">
        <Icon name="x" size={14} />
      </button>
      <div className="mp-head">
        <Avatar name={member.name} color={member.color} size={40} />
        <div>
          <b>{member.name}</b>
          <small>{member.role} · AI agent</small>
        </div>
      </div>
      <span className={`status-chip tone-${status.tone}`}>{status.label}</span>
      {focus && (
        <button className="mp-deal" onClick={() => openDeal(focus.id)} title={`Open ${focus.company}`}>
          <small>{current ? `Working on · ${member.working.label.replace(/…$/, '')}` : `Last worked on · ${lastWork.title}`}</small>
          <b>{focus.company}</b>
          <span>
            {focus.title} · {fmtMetric(focus.value)} · {focus.stage}
          </span>
        </button>
      )}
      <dl>
        <div>
          <dt>{metric().short}</dt>
          <dd>{fmtMetric(member.sales)}</dd>
        </div>
        <div>
          <dt>Target</dt>
          <dd>{pctOf(member.sales, member.target)}%</dd>
        </div>
        <div>
          <dt>Open deals</dt>
          <dd>{open}</dd>
        </div>
        <div>
          <dt>{metric().callsLabel}</dt>
          <dd>{member.calls}</dd>
        </div>
      </dl>
      {member.kpis?.length > 0 && (
        <ul className="mp-kpis">
          {member.kpis.map((k) => (
            <li key={k.id}>
              <span>
                {k.label || 'KPI'}
                {k.source && <em className="auto-tag" title="Updates automatically">auto</em>}
              </span>
              <b>
                {fmtKpi(k, fmtMoney)}
                {k.target > 0 && <small> / {fmtKpi({ ...k, value: k.target }, fmtMoney)}</small>}
              </b>
              {k.target > 0 && <i style={{ '--p': `${Math.min(100, Math.round((k.value / k.target) * 100))}%` }} />}
            </li>
          ))}
        </ul>
      )}
      {member.skills?.length > 0 && (
        <div className="mp-skills">
          {member.skills.map((s) => (
            <span key={s.name} title={LEVELS[s.level - 1]}>
              {s.name} {'●'.repeat(s.level)}
            </span>
          ))}
        </div>
      )}
      {member.lastTip && <p className="tip">{PACK.coach.name}: “{member.lastTip}”</p>}
      <div className="mp-actions">
        <button className="btn dark full" onClick={() => runAgentTask(member.id)} disabled={busy || !open}>
          <Icon name="activity" size={16} />
          Work next {PACK.terms.item}
        </button>
        <div className="row">
          <button className="btn light grow" onClick={() => delegate(member.id, `${member.name}, let's review your pipeline.`, () => runAgentTask(member.id))} disabled={busy}>
            Call to {PACK.head.name}
          </button>
          <button className="btn light grow" onClick={() => coach(member.id)} disabled={coaching}>
            Coach
          </button>
        </div>
        <button className="btn light full" onClick={() => openConfig({ kind: 'member', id: member.id })}>
          <Icon name="settings" size={16} />
          Config
        </button>
        <button className="btn soft full" onClick={() => top && draftEmail(top.id)} disabled={!top || Boolean(member.working)}>
          <Icon name="mail" size={16} />
          <span title={top ? `Write email to ${top.company}` : undefined}>{top ? `Write email to ${top.company}` : 'No open deal to email'}</span>
        </button>
      </div>
    </div>
  )
}

export default function OfficeCard({ panel }) {
  const expanded = useStore((s) => s.expanded)
  const working = useStore((s) => s.members.filter((m) => m.working).length)
  const count = useStore((s) => s.members.length)
  const name = useStore((s) => s.settings.adminName)
  const [canvasKey, setCanvasKey] = useState(0)
  const section = useRef()
  // Fixed resolution: switching it on the fly causes visible hitches.
  const dpr = Math.min(2, window.devicePixelRatio || 1)

  // Real browser fullscreen: only the office stays on screen.
  useEffect(() => {
    const sync = () => setState({ expanded: document.fullscreenElement === section.current })
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])
  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen()
    else if (section.current.requestFullscreen) section.current.requestFullscreen().catch(() => setState({ expanded: !expanded }))
    else setState({ expanded: !expanded })
  }

  return (
    <section ref={section} className={`office-card${expanded ? ' expanded' : ''}`}>
      <Canvas
        key={canvasKey}
        shadows
        dpr={dpr}
        resize={{ debounce: 0 }}
        gl={{ powerPreference: 'high-performance' }}
        camera={{ position: [5.8, 10.4, 13.6], fov: 38, near: 0.1, far: 140 }}
        onCreated={({ gl }) => {
          gl.toneMapping = NeutralToneMapping
          // If the GPU drops the context (sleep, driver reset), rebuild the scene.
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault()
            setTimeout(() => setCanvasKey((k) => k + 1), 300)
          })
        }}
      >
        <Suspense fallback={null}>
          <Scene />
        </Suspense>
      </Canvas>

      <header className="floor-head">
        <div className="floor-title">
          <h1>
            {greeting()}, {name}
          </h1>
          <p>
            <span className="live-dot" />
            {count} AI {PACK.terms.workers} · {working ? `${working} working on ${PACK.terms.items}` : `${PACK.head.name} is running the floor`}
          </p>
        </div>
        <div className="head-actions">
          <button className="btn light" onClick={() => setState({ novaOpen: true })}>
            <span className="neon-dot" />
            Ask {PACK.head.name}
          </button>
          <button
            className="icon-btn"
            onClick={(e) => {
              if (e.shiftKey) {
                cameraApi.clearHome()
                toast({ tone: 'success', title: 'Default view cleared', body: 'The office opens on the standard centred view again.' })
              } else if (cameraApi.saveHome()) {
                toast({ tone: 'success', title: 'View saved', body: 'The office now opens on this view, and Reset returns to it.' })
              }
            }}
            aria-label="Save this view as the default"
            title="Save this view as the default (Shift-click to go back to the standard view)"
          >
            <Icon name="home" size={16} />
          </button>
          <button className="btn dark" onClick={() => openModal({ stage: OPEN_STAGES[0] })}>
            <Icon name="plus" size={16} />
            New {PACK.terms.item}
          </button>
          <button
            className="icon-btn"
            onClick={() => {
              selectMember(null)
              cameraApi.home()
            }}
            aria-label="Reset view"
            title="Reset view"
          >
            <Icon name="reset" size={16} />
          </button>
          <button className="icon-btn" onClick={toggleFullscreen} aria-label={expanded ? 'Exit full screen' : 'Full screen'} title={expanded ? 'Exit full screen' : 'Full screen'}>
            <Icon name={expanded ? 'shrink' : 'expand'} size={16} />
          </button>
        </div>
      </header>

      <MemberPopup />
      {panel}
      <div className="zoom-controls">
        <button onClick={() => cameraApi.zoom(1)} aria-label="Zoom in" title="Zoom in">
          <Icon name="plus" size={18} />
        </button>
        <button onClick={() => cameraApi.zoom(-1)} aria-label="Zoom out" title="Zoom out">
          <Icon name="minus" size={18} />
        </button>
      </div>
      <div className="controls-hint">
        <span>
          <kbd>W</kbd>
          <kbd>A</kbd>
          <kbd>S</kbd>
          <kbd>D</kbd> move
        </span>
        <span>
          <kbd>Q</kbd>
          <kbd>E</kbd> rotate
        </span>
        <span>Drag to rotate · Right-drag to pan · Scroll to zoom · Click {PACK.head.name} to give orders</span>
      </div>
    </section>
  )
}
