import { useEffect, useRef, useState } from 'react'
import { addAttachment, removeAttachment } from '../crm'
import { getBlob } from '../docs/blobs'
import { timeAgo } from '../lib/stats'
import Icon from './Icon'

// Pictures, video and audio attached to a card, shown inline; other files download.
function Preview({ att }) {
  const [url, setUrl] = useState(null)
  useEffect(() => {
    let live = true
    let made
    if (att.kind === 'file') return undefined
    getBlob(att.id, att.name).then((b) => {
      if (live && b) setUrl((made = URL.createObjectURL(b.type ? b : new Blob([b], { type: att.type }))))
    })
    return () => {
      live = false
      if (made) URL.revokeObjectURL(made)
    }
  }, [att])
  if (!url) return null
  if (att.kind === 'image') return <img className="att-media" src={url} alt={att.name} />
  if (att.kind === 'video') return <video className="att-media" src={url} controls preload="metadata" />
  if (att.kind === 'audio') return <audio className="att-audio" src={url} controls preload="metadata" />
  return null
}

export default function Attachments({ deal, now }) {
  const input = useRef()
  const [busy, setBusy] = useState(false)
  const list = deal.attachments ?? []
  const upload = async (files) => {
    setBusy(true)
    for (const f of files) await addAttachment(deal.id, f)
    setBusy(false)
  }
  const save = async (att) => {
    const b = await getBlob(att.id, att.name)
    if (!b) return
    const a = document.createElement('a')
    a.href = URL.createObjectURL(b)
    a.download = att.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 4000)
  }
  return (
    <div className="att">
      <div className="dp-actions">
        <button type="button" className="btn light" disabled={busy} onClick={() => input.current?.click()}>
          <Icon name="plus" size={15} />
          {busy ? 'Uploading…' : 'Attach pictures, video or audio'}
        </button>
        <small className="hint">Up to 25 MB each. The team writes the briefs and scripts; the media itself comes from you or your tools.</small>
        <input ref={input} type="file" multiple hidden accept="image/*,video/*,audio/*,.pdf" onChange={(e) => (upload([...e.target.files]), (e.target.value = ''))} />
      </div>
      {list.length > 0 && (
        <ul className="att-list">
          {list.map((a) => (
            <li key={a.id}>
              <Preview att={a} />
              <div className="att-row">
                <span>
                  <b>{a.name}</b>
                  <small>
                    {a.kind} · {Math.max(1, Math.round(a.size / 1e3))} KB · {timeAgo(a.at, now)}
                  </small>
                </span>
                <button type="button" className="btn light" onClick={() => save(a)}>
                  <Icon name="download" size={15} />
                  Download
                </button>
                <button type="button" className="btn light danger" onClick={() => window.confirm(`Remove ${a.name}?`) && removeAttachment(deal.id, a.id)}>
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
