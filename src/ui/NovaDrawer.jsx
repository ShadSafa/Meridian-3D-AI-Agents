import { createPortal } from 'react-dom'
import { usePortalTarget } from '../lib/usePortalTarget'
import { useEffect, useMemo, useRef, useState } from 'react'
import { askNeon } from '../ai/neon'
import { setState, useStore } from '../store'
import Icon from './Icon'

export default function NovaDrawer() {
  const open = useStore((s) => s.novaOpen)
  const chat = useStore((s) => s.chat)
  const busy = useStore((s) => s.chatBusy)
  const ai = useStore((s) => s.ai)
  const autoCoach = useStore((s) => s.autoCoach)
  const nova = useStore((s) => s.nova)
  const meeting = useStore((s) => s.meeting)
  const members = useStore((s) => s.members)
  const [text, setText] = useState('')
  const list = useRef()
  const portal = usePortalTarget()

  const weakest = useMemo(() => [...members].sort((a, b) => a.sales / a.target - b.sales / b.target)[0], [members])
  const target = members.find((m) => m.id === nova.targetId)
  const quick = [meeting ? 'End the meeting' : 'Run the daily stand-up', 'Summarise the pipeline', weakest ? `${weakest.name}, follow up your biggest deal` : null, weakest ? `Coach ${weakest.name}` : null].filter(Boolean)
  const doing = meeting ? 'Chairing the stand-up' : nova.mode === 'guiding' ? `Nova is coaching ${target?.name ?? '…'}` : 'Running the sales floor'

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' })
  }, [chat.length, busy, open])

  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && setState({ novaOpen: false })
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const send = (q) => {
    askNeon(q)
    setText('')
  }

  return createPortal(
    <>
      <div className={`scrim${open ? ' show' : ''}`} onClick={() => setState({ novaOpen: false })} />
      <aside className={`drawer${open ? ' open' : ''}`} aria-hidden={!open}>
        <header className="drawer-head">
          <span className="nova-avatar">
            <Icon name="sparkle" size={18} />
          </span>
          <div className="grow">
            <b>Neon · AI Head of Sales</b>
            <small>
              <span className={`pulse ${ai.status}`} />
              {doing}
            </small>
          </div>
          <label className="switch" title="Let Nova coach reps on its own">
            <input type="checkbox" checked={autoCoach} onChange={(e) => setState({ autoCoach: e.target.checked })} />
            <span />
            Auto-coach
          </label>
          <button className="icon-btn ghost" onClick={() => setState({ novaOpen: false })} aria-label="Close">
            <Icon name="x" size={18} />
          </button>
        </header>

        <div className="chat" ref={list}>
          {chat.map((m) => (
            <div key={m.id} className={`msg ${m.role}`}>
              <p>{m.content}</p>
              {m.offline && <small>built-in assistant</small>}
            </div>
          ))}
          {busy && (
            <div className="msg assistant typing">
              <span />
              <span />
              <span />
            </div>
          )}
        </div>

        <div className="chips">
          {quick.map((q) => (
            <button key={q} onClick={() => send(q)} disabled={busy}>
              {q}
            </button>
          ))}
        </div>
        <form
          className="composer"
          onSubmit={(e) => {
            e.preventDefault()
            send(text)
          }}
        >
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Command Neon… English or Roman Urdu" />
          <button type="submit" disabled={busy || !text.trim()} aria-label="Send">
            <Icon name="send" size={16} />
          </button>
        </form>
        <footer className="drawer-foot">{ai.status === 'online' ? `Runs locally on Ollama · ${ai.model}` : 'Ollama not detected · using the built-in assistant'}</footer>
      </aside>
    </>,
    portal,
  )
}
