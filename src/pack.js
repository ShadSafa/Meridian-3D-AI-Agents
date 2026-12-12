// An "office pack" describes one kind of 3D office: who works there, what the
// pipeline stages are called, what the AI agents do at each stage, and the
// words used in the UI. Packs are plain JSON (see src/packs/*.json), so a new
// vertical is a new file, not a code change.
//
// The pack is chosen in client.config.json ("pack": "sales", or "packUrl" for a
// custom file) and loaded once at startup, before any other module reads it.
const builtIn = import.meta.glob('./packs/*.json', { eager: false })

export let PACK = null

export async function loadPack({ pack = 'sales', packUrl } = {}) {
  let data
  if (packUrl) {
    try {
      const res = await fetch(packUrl, { cache: 'no-store' })
      if (res.ok) data = await res.json()
    } catch {
      // fall through to the built-in pack
    }
  }
  if (!data) {
    const load = builtIn[`./packs/${pack}.json`] ?? builtIn['./packs/sales.json']
    data = (await load()).default
  }
  PACK = data
  return PACK
}

// Fills {placeholders} in a template. Unknown placeholders are left as-is.
export const fill = (template = '', vars = {}) => String(template).replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m))

// Terms plus persona names, ready for fill().
export const packVars = (extra = {}) => ({
  head: PACK.head.name,
  headRole: PACK.head.role,
  coach: PACK.coach.name,
  worker: PACK.terms.worker,
  workers: PACK.terms.workers,
  office: PACK.terms.office,
  item: PACK.terms.item,
  items: PACK.terms.items,
  client: PACK.terms.client,
  ...extra,
})

export const cap = (s = '') => s.charAt(0).toUpperCase() + s.slice(1)
