import { useEffect, useState } from 'react'
import { allCourses } from '../library'
import { useStore } from '../store'

// A dropdown of the company's courses (the catalogue plus any added in the app).
// Choosing one sets the card's title and remembers which course it is, so the
// proposal carries that course's real objectives and outline.
export default function CoursePicker({ value, onPick }) {
  const custom = useStore((s) => s.settings.customCourses)
  const [courses, setCourses] = useState([])
  useEffect(() => {
    allCourses().then(setCourses)
  }, [custom])
  if (!courses.length) return null
  const groups = {}
  for (const c of courses) (groups[c.category || 'Other'] ??= []).push(c)
  return (
    <label className="span-2">
      <span>Course from the catalogue</span>
      <select
        value={value || ''}
        onChange={(e) => {
          const c = courses.find((x) => x.id === e.target.value)
          onPick(c ?? null)
        }}
      >
        <option value="">Not in the catalogue (type a title below)</option>
        {Object.entries(groups).map(([cat, list]) => (
          <optgroup key={cat} label={cat}>
            {list.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
                {c.days ? ` · ${c.days} day${c.days === 1 ? '' : 's'}` : ''}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  )
}
