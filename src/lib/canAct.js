import { session } from '../session'
import { scopeOf } from './scope'

// True when the signed-in person works on this rep (a manager: their rep and those below; everyone else: all reps).
export const canActOn = (members, repId) => {
  const ids = scopeOf(session.user, members)
  return !ids || ids.has(repId)
}
