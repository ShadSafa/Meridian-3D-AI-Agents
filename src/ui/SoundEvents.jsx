// Plays the office sounds when things happen in the store. Draws nothing.
import { useEffect } from 'react'
import { playSfx, setBusyCounter } from '../audio/sfx'
import { getState, subscribe } from '../store'

export default function SoundEvents() {
  useEffect(() => {
    setBusyCounter(() => getState().members.filter((m) => m.working).length)
    let s = getState()
    const unsub = subscribe(() => {
      const n = getState()
      if (n.approvals.length > s.approvals.length) playSfx('approval')
      if (n.activity[0]?.id !== s.activity[0]?.id && n.activity[0]?.type === 'won') playSfx('win')
      if (n.cabinetPulse !== s.cabinetPulse && n.cabinetPulse) playSfx('file')
      if (n.chat.length > s.chat.length && n.chat.at(-1)?.role === 'assistant') playSfx('pop')
      if (n.nova.mode === 'guiding' && s.nova.mode !== 'guiding') playSfx('blip')
      s = n
    })
    const click = (e) => e.target.closest?.('button') && playSfx('click')
    document.addEventListener('click', click)
    return () => {
      unsub()
      document.removeEventListener('click', click)
    }
  }, [])
  return null
}
