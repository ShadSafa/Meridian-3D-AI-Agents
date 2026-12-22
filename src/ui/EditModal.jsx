import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { usePortalTarget } from '../lib/usePortalTarget'
import Icon from './Icon'

// One dialog for editing or adding an item (a trainer, a course, a user, a payment...), so the
// form opens over the page instead of expanding inside the list. Close with the X, Esc or a click outside.
export default function EditModal({ title, subtitle, onClose, children, wide }) {
  const portal = usePortalTarget()
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return createPortal(
    <div className="modal-layer sk-layer" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal edit-modal${wide ? ' wide' : ''}`} role="dialog" aria-label={title}>
        <header>
          <div>
            <h3>{title}</h3>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="icon-btn ghost" onClick={onClose} aria-label="Close">
            <Icon name="x" size={18} />
          </button>
        </header>
        {children}
      </div>
    </div>,
    portal,
  )
}
