import { matchCourse } from './lib/courses'
import { getState } from './store'

export { matchCourse }

// The company library: reference material every rep can use, set in
// client.config.json as { library: { catalogue: '/courses.json', files: [{ title, url, note }] } }.
// `catalogue` is a JSON list of courses with introduction, objectives and
// outlines, so any document a rep writes can quote the real course content.

let cache = { url: null, promise: null }

export const libraryFiles = () => getState().settings.library?.files ?? []

export function loadCourses() {
  const url = getState().settings.library?.catalogue
  if (!url) return Promise.resolve([])
  if (cache.url !== url) {
    cache = {
      url,
      promise: fetch(url)
        .then((r) => (r.ok ? r.json() : []))
        .then((list) => (Array.isArray(list) ? list : []))
        .catch(() => []),
    }
  }
  return cache.promise
}

export const courseFor = async (text) => matchCourse(await loadCourses(), text)

// The outline section of a document, built from a catalogue course.
export const courseSection = (c) => ({
  heading: 'Programme outline',
  course: { title: c.title, category: c.category, days: c.days, hours: c.hours, introduction: c.introduction, objectives: c.objectives, outlines: c.outlines },
})
