// The order trainers are shown in the library: pinned ones first, then the CEO (who is also a trainer, so the
// trainer whose name carries the head agent's name or alias comes first), then the rest in library order. Display only:
// the saved list keeps its order, so the default trainer for a proposal does not change.
const word = (text, w) => new RegExp(`(^|[^a-z])${String(w).replace(/[^a-z0-9]/gi, '.')}([^a-z]|$)`, 'i').test(text)

export function trainersInOrder(list, headNames = []) {
  const names = headNames.filter((n) => n && n.length > 2 && !/^(ceo|head)$/i.test(n))
  const rank = (t) => (t.pinned ? 0 : names.some((n) => word(t.name ?? '', n)) ? 1 : 2)
  return list.map((t, i) => ({ t, i })).sort((a, b) => rank(a.t) - rank(b.t) || a.i - b.i).map((x) => x.t)
}
