import { useEffect, useMemo, useState } from 'react'
import { allCourses } from '../library'
import { useStore } from '../store'

const text = (c) => [c.title, c.category, c.introduction, ...(c.objectives ?? []), ...(c.outlines ?? [])].join(' ').toLowerCase()

// A dropdown of the company's courses (the catalogue plus any added in the app),
// with a search box that looks through titles, categories, objectives and outlines.
// Choosing one sets the card's title and remembers the course, so the proposal
// carries that course's real objectives and outline.
export default function CoursePicker({ value, onPick }) {
  const custom = useStore((s) => s.settings.customCourses)
  const [courses, setCourses] = useState([])
  const [query, setQuery] = useState('')
  useEffect(() => {
    allCourses().then(setCourses)
  }, [custom])
  const index = useMemo(() => courses.map((c) => ({ c, t: text(c) })), [courses])
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const found = useMemo(() => {
    if (!words.length) return null
    return index
      .filter((x) => words.every((w) => x.t.includes(w)))
      .map((x) => ({ c: x.c, rank: words.every((w) => x.c.title.toLowerCase().includes(w)) ? 0 : words.some((w) => (x.c.category ?? '').toLowerCase().includes(w)) ? 1 : 2 }))
      .sort((a, b) => a.rank - b.rank)
      .map((x) => x.c)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, query])
  if (!courses.length) return null
  const list = found ?? courses
  const groups = {}
  for (const c of list) (groups[c.category || 'Other'] ??= []).push(c)
  const picked = courses.find((c) => c.id === value)
  const pick = (id) => {
    onPick(courses.find((x) => x.id === id) ?? null)
    if (id) setQuery('')
  }
  return (
    <div className="span-2 course-picker">
      <label>
        <span>Course from the catalogue</span>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by word: title, topic, objective or outline…" />
      </label>
      {found ? (
        <select className="course-hits" size={Math.min(7, Math.max(2, found.length + 1))} value={value || ''} onChange={(e) => pick(e.target.value)}>
          <option value="">{found.length ? `${found.length} course${found.length === 1 ? '' : 's'} found` : 'No course matches, type a title below'}</option>
          {found.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title} · {c.category}
              {c.days ? ` · ${c.days} day${c.days === 1 ? '' : 's'}` : ''}
            </option>
          ))}
        </select>
      ) : (
        <select value={value || ''} onChange={(e) => pick(e.target.value)}>
          <option value="">Not in the catalogue (type a title below)</option>
          {Object.entries(groups).map(([cat, items]) => (
            <optgroup key={cat} label={cat}>
              {items.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                  {c.days ? ` · ${c.days} day${c.days === 1 ? '' : 's'}` : ''}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      )}
      {picked && !found && <small className="hint">Selected: {picked.title}</small>}
    </div>
  )
}
