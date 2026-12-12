import { createPortal } from 'react-dom'
import { usePortalTarget } from '../lib/usePortalTarget'
import { setState, useStore } from '../store'
import Icon from './Icon'

export default function Toasts() {
  const toasts = useStore((s) => s.toasts)
  const target = usePortalTarget()
  return createPortal(
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.tone}`}>
          <span className="toast-icon">
            <Icon name={t.tone === 'win' ? 'trophy' : t.tone === 'error' ? 'x' : 'check'} size={16} />
          </span>
          <div className="grow">
            <b>{t.title}</b>
            {t.body && <small>{t.body}</small>}
          </div>
          <button className="icon-btn ghost sm" onClick={() => setState((s) => ({ toasts: s.toasts.filter((x) => x.id !== t.id) }))} aria-label="Dismiss">
            <Icon name="x" size={14} />
          </button>
        </div>
      ))}
    </div>,
    target,
  )
}
