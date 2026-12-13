import { getState } from '../store'

// Colours and fonts every generated document uses, so PDFs, decks, sheets and
// letters all follow the client's guidelines. Set `docTheme` in
// client.config.json to override any of these; by default the office accent is
// used with dark neutral text and Helvetica/Arial.
export const DEFAULT_DOC_THEME = {
  primary: '#1F2430', // title bands, headings, table headers
  accent: '', // defaults to the office accent
  ink: '#2B303B', // body text
  muted: '#5A6173', // captions and footers
  paper: '#F6F7FA', // light backgrounds
  headingFont: 'Arial',
  bodyFont: 'Arial',
  footer: '',
  web: '', // website shown on covers and slide footers, e.g. www.example.com
}

const clean = (c) => String(c).replace('#', '').toUpperCase()

export function docTheme() {
  const { settings } = getState()
  const t = { ...DEFAULT_DOC_THEME, ...(settings.docTheme ?? {}) }
  t.accent = t.accent || settings.accent
  t.brand = settings.brand
  t.web = t.web || ''
  t.footer = t.footer || settings.brand
  // Same colours without '#', as the PPTX/DOCX/XLSX libraries want them.
  t.hex = { primary: clean(t.primary), accent: clean(t.accent), ink: clean(t.ink), muted: clean(t.muted), paper: clean(t.paper) }
  return t
}

// The client's logo, as picture data for documents. `light` is the version for
// light backgrounds (dark lettering), `dark` for dark ones (light lettering).
// Returns {} when no logo is configured or it cannot be loaded.
const logoCache = new Map()
async function loadLogo(url) {
  if (!url) return null
  if (!logoCache.has(url)) {
    logoCache.set(
      url,
      (async () => {
        try {
          const res = await fetch(url)
          if (!res.ok) return null
          const blob = await res.blob()
          const data = await new Promise((resolve, reject) => {
            const fr = new FileReader()
            fr.onload = () => resolve(fr.result)
            fr.onerror = reject
            fr.readAsDataURL(blob)
          })
          const dim = await new Promise((resolve, reject) => {
            const img = new Image()
            img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight })
            img.onerror = reject
            img.src = data
          })
          const type = (blob.type || 'image/png').split('/')[1].replace('jpeg', 'jpg')
          return { data, type, base64: String(data).split(',')[1], ratio: dim.w / dim.h }
        } catch {
          return null
        }
      })(),
    )
  }
  return logoCache.get(url)
}

export async function docLogos() {
  const l = getState().settings.logo ?? {}
  const [light, dark] = await Promise.all([loadLogo(l.light || l.dark), loadLogo(l.dark || l.light)])
  return { light, dark }
}
