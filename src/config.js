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
  // Head / coach overrides from the Agent Config popup.
  agents: {},
}

// The 3D office has 10 desks; extra reps still appear everywhere else in the dashboard.
export const FLOOR_SEATS = 10

// Per-client storage key so two deployments on one domain never share data.
export let STORAGE_KEY = 'meridian-hq:v1'
export const setStorageKey = (key) => {
  STORAGE_KEY = key
}
