import { useState } from 'react'
import { closeReasons } from '../closeFlow'
import { moveDeal } from '../crm'
import { stageOf } from '../data/crm'
import { setState, useStore } from '../store'
import EditModal from './EditModal'

// Asks why a card is being closed (declined, cancelled...) before it moves.
export default function CloseReason() {
  const closing = useStore((s) => s.closing)
  const deal = useStore((s) => s.deals.find((d) => d.id === s.closing?.id))
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  if (!closing || !deal) return null
  const label = stageOf(closing.stage)?.label ?? closing.stage
  const done = () => {
    setReason('')
    setNote('')
    setState({ closing: null })
  }
  const submit = (e) => {
    e.preventDefault()
    if (!reason) return
    moveDeal(closing.id, closing.stage, 'You', { ...closing.opts, reason, note: note.trim() })
    done()
  }
  return (
    <EditModal title={`Why is this ${label.toLowerCase()}?`} subtitle={`${deal.company ? `${deal.company} · ` : ''}${deal.title}`} onClose={done}>
      <form className="cr-form" onSubmit={submit}>
        <div className="cr-chips" role="radiogroup" aria-label="Reason">
          {closeReasons().map((r) => (
            <button key={r} type="button" role="radio" aria-checked={reason === r} className={`cr-chip${reason === r ? ' on' : ''}`} onClick={() => setReason(r)}>
              {r}
            </button>
          ))}
        </div>
        <label>
          <span>Anything to add (optional)</span>
          <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="For example: chose a cheaper local provider" />
        </label>
        <div className="form-actions">
          <button type="button" className="btn light" onClick={done}>
            Cancel
          </button>
          <button type="submit" className="btn dark" disabled={!reason}>
            {`Mark ${label.toLowerCase()}`}
          </button>
        </div>
      </form>
    </EditModal>
  )
}
