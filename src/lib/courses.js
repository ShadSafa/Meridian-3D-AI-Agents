// Finding the catalogue course a card is about (pure, no app state).

const STOP = new Set(['the', 'and', 'for', 'of', 'in', 'to', 'a', 'an', 'with', 'on', 'at', 'program', 'programme', 'training', 'course', 'workshop', 'days', 'day', 'level', 'cohort', 'house', 'teams', 'team', 'staff', 'event', 'public'])
const words = (t) => String(t ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter((w) => w && !STOP.has(w))

// The catalogue course a card is about: the one whose title is best covered by the card's title.
export function matchCourse(courses, text) {
  const have = new Set(words(text))
  let best = null
  let bestScore = 0
  for (const c of courses) {
    const w = words(c.title)
    if (!w.length) continue
    const hit = w.filter((x) => have.has(x)).length
    const cover = hit / w.length
    const score = cover + w.length * 0.01
    if (cover >= 0.8 && score > bestScore) {
      best = c
      bestScore = score
    }
  }
  return best
}

