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

// The catalogue plus the courses added in the app (kept in the shared settings).
export const customCourses = () => getState().settings.customCourses ?? []
export const allCourses = async () => [...(await loadCourses()), ...customCourses()]

// The course a card is about: the one picked on the card, otherwise the best match by title.
export async function courseFor(deal) {
  const list = await allCourses()
  const picked = deal?.courseId && list.find((c) => c.id === deal.courseId)
  return picked || matchCourse(list, typeof deal === 'string' ? deal : deal?.title)
}

// The outline section of a document, built from a catalogue course.
export const courseSection = (c) => ({
  heading: 'Programme outline',
  course: { title: c.title, category: c.category, days: c.days, hours: c.hours, introduction: c.introduction, objectives: c.objectives, outlines: c.outlines },
})
