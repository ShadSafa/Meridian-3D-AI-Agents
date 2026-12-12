import { PACK, cap } from '../pack'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { composeLinks, regenerateEmail, updateEmail } from '../ai/email'
import { usePortalTarget } from '../lib/usePortalTarget'
import { fmtMetric } from '../lib/stats'
import { setState, toast, useStore } from '../store'
import { Avatar, CompanyLogo, StagePill } from './bits'
import Icon from './Icon'

// The email a rep wrote: review it, edit it, then send it from your own mail app.
export default function EmailModal() {
  const email = useStore((s) => s.emails.find((e) => e.id === s.emailOpen))
  const rep = useStore((s) => s.members.find((m) => m.id === email?.repId))
  const deal = useStore((s) => s.deals.find((d) => d.id === email?.dealId))
  const portal = usePortalTarget()
  const [copied, setCopied] = useState(false)
  if (!email) return null

  const close = () => setState({ emailOpen: null })
  const writing = email.status === 'writing'
  const links = composeLinks(email)
  const send = (url) => {
    window.open(url, '_blank', 'noopener')
    updateEmail(email.id, { status: 'sent', sentAt: Date.now() })
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`Subject: ${email.subject}\n\n${email.body}`)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      toast({ tone: 'error', title: 'Could not copy', body: 'Select the text and copy it manually.' })
    }
  }

  return createPortal(
    <div className="modal-layer" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal email-modal">
        <header>
          <div className="email-from">
            {rep && <Avatar name={rep.name} color={rep.color} size={40} />}
            <div>
              <h3>{writing ? `${rep?.name ?? cap(PACK.terms.worker)} is writing…` : 'Email draft'}</h3>
              <p>
                {rep?.name} → {email.contact || email.company} · {email.company}
              </p>
            </div>
          </div>
          <button className="icon-btn ghost" onClick={close} aria-label="Close">
            <Icon name="x" size={18} />
          </button>
        </header>

        {deal && (
          <div className="email-deal">
            <CompanyLogo name={deal.company} size={28} />
            <span className="grow">
              <b>{deal.title}</b>
              <small>
                {deal.id} · {fmtMetric(deal.value)}
              </small>
            </span>
            <StagePill stage={deal.stage} raw />
            {email.status === 'sent' && <span className="pill tone-green">Sent</span>}
          </div>
        )}

        <div className="email-fields">
          <label>
            <span>To</span>
            <input value={email.to} onChange={(e) => updateEmail(email.id, { to: e.target.value })} disabled={writing} />
          </label>
          <label>
            <span>Subject</span>
            <input value={email.subject} onChange={(e) => updateEmail(email.id, { subject: e.target.value })} disabled={writing} placeholder={writing ? 'Writing…' : ''} />
          </label>
          {writing ? (
            <div className="email-writing">
              <span />
              <span />
              <span />
              <p>Writing with the local AI…</p>
            </div>
          ) : (
            <textarea value={email.body} onChange={(e) => updateEmail(email.id, { body: e.target.value })} rows={12} aria-label="Email body" />
          )}
        </div>

        <footer className="email-actions">
          <button className="btn light" onClick={() => regenerateEmail(email.id)} disabled={writing}>
            <Icon name="reset" size={16} />
            Rewrite
          </button>
          <button className="btn light" onClick={copy} disabled={writing}>
            <Icon name="check" size={16} />
            {copied ? 'Copied' : 'Copy'}
          </button>
          <span className="grow" />
          <button className="btn light" onClick={() => send(links.outlook)} disabled={writing}>
            Outlook
          </button>
          <button className="btn light" onClick={() => send(links.mailto)} disabled={writing}>
            Mail app
          </button>
          <button className="btn dark" onClick={() => send(links.gmail)} disabled={writing}>
            <Icon name="send" size={16} />
            Open in Gmail
          </button>
        </footer>
      </div>
    </div>,
    portal,
  )
}
