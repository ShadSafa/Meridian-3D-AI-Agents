// Product defaults. Everything here can also be changed at runtime from the
// Settings page; those changes are saved in the browser (localStorage).
export const DEFAULT_SETTINGS = {
  brand: 'Meridian HQ',
  wordmark: 'meridian',
  // Optional logo images (URLs, e.g. '/logo-light.png'): `light` has dark lettering for light
  // backgrounds, `dark` has light lettering for dark ones. Transparent PNGs work best.
  logo: null,
  // Company library: { catalogue: '/courses.json', files: [{ title, url, note }] } (see src/library.js).
  library: null,
  accent: '#F26B3A',
  // Optional brand font: a CSS font-family and a stylesheet URL (e.g. Google Fonts).
  font: '',
  fontUrl: '',
  // The client's own font files: [{ family, url, weight, style }] pointing into public/fonts.
  fonts: [],
  // Courses added in the app, next to the catalogue (see src/library.js).
  customCourses: [],
  // The company's trainers, added in the cabinet's Company library and shared by every rep.
  trainerLibrary: [],
  // Document colours, fonts and footer (see src/docs/theme.js). Empty = neutral defaults with the office accent.
  docTheme: null,
  currency: 'USD',
  locale: 'en-US',
  adminName: 'Admin',
  adminRole: 'Sales Manager',
  // When true, a simulated CRM feed moves deals and adds leads so the floor is alive.
  // Turn it off when you connect real data.
  demo: true,
  // What the AI rep agents may do: 'auto' applies their work to the CRM,
  // 'approve' queues it for you to approve, 'off' disables them.
  agentMode: 'auto',
  // Minutes before the same card gets another AI turn (1 to 60). A shorter gap moves cards faster and uses more AI.
  aiPaceMinutes: 60,
  // The coach checks documents against the company rules and pairs people with a skills gap with a colleague. Per-client off switch.
  coachChecks: true,
  // A rep who cannot file a stage document hands it to a colleague who can, instead of skipping it.
  skillHandoffs: true,
  // The most tasks the head agent's team runs side by side on a project or a multi-skill job (1 to 8).
  parallelLimit: 4,
  // Head / coach overrides from the Agent Config popup.
  agents: {},
}

// The 3D office has 19 desks (16 reps and 3 empty ones for growth); extra reps still appear everywhere else in the dashboard.
export const FLOOR_SEATS = 19

// Per-client storage key so two deployments on one domain never share data.
export let STORAGE_KEY = 'meridian-hq:v1'
export const setStorageKey = (key) => {
  STORAGE_KEY = key
}

// Settings that belong to the client's design, not to the shared workspace: they always
// follow client.config.json, so a workspace saved earlier cannot hide a new logo or theme.
const CLIENT_OWNED = ['logo', 'docTheme', 'library', 'fonts', 'font', 'fontUrl']
export const withClientDesign = (settings) => {
  const out = { ...DEFAULT_SETTINGS, ...settings }
  for (const k of CLIENT_OWNED) if (DEFAULT_SETTINGS[k] != null && !(Array.isArray(DEFAULT_SETTINGS[k]) && !DEFAULT_SETTINGS[k].length)) out[k] = DEFAULT_SETTINGS[k]
  // Trainers named in client.config.json start the shared library; edits and removals made in the app win.
  const saved = settings?.trainerLibrary ?? []
  const removed = settings?.trainersRemoved ?? []
  const seeds = (DEFAULT_SETTINGS.trainerLibrary ?? []).filter((t) => !saved.some((x) => x.id === t.id) && !removed.includes(t.id))
  // A trainer saved before expertise existed gets the seeded bio and expertise, if they have none of their own.
  const fresh = (DEFAULT_SETTINGS.trainerLibrary ?? []).reduce((m, t) => m.set(t.id, t), new Map())
  const filled = saved.map((t) => {
    const seed = fresh.get(t.id)
    if (!seed) return t
    return { ...t, bio: t.bio ?? seed.bio ?? '', expertise: t.expertise ?? seed.expertise ?? [] }
  })
  out.trainerLibrary = [...filled, ...seeds]
  return out
}
