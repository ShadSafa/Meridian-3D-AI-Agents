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
  badge: '', // small line on the cover, e.g. 15 YEARS OF EXCELLENCE
  tagline: '', // cover, right panel
  motto: '', // cover, right panel
  company: '', // name on the cover, defaults to the brand
  highlights: [], // 'Why us' card on the first slide
  address: [], // contact lines on the closing slide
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

// The client's own fonts for PDFs. `settings.fonts` lists font files in
// public/fonts, e.g. { family: 'Montserrat', weight: 700, url: '/fonts/Montserrat-Bold.ttf' }.
// TrueType files are embedded in the PDF; without them the PDF uses Helvetica.
// (Decks and Word files only name the font, so it shows where the font is installed.)
const fontData = new Map()
async function loadFont(url) {
  if (!fontData.has(url)) {
    fontData.set(
      url,
      fetch(url)
        .then(async (r) => {
          if (!r.ok) return null
          const bytes = new Uint8Array(await r.arrayBuffer())
          let bin = ''
          for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
          return btoa(bin)
        })
        .catch(() => null),
    )
  }
  return fontData.get(url)
}

export async function registerPdfFonts(doc, t) {
  const out = { head: 'helvetica', body: 'helvetica' }
  const files = (getState().settings.fonts ?? []).filter((f) => /\.(ttf|otf)$/i.test(f.url ?? ''))
  const done = new Set()
  for (const f of files) {
    const style = Number(f.weight) >= 600 ? 'bold' : 'normal'
    if (done.has(`${f.family}/${style}`)) continue
    const b64 = await loadFont(f.url)
    if (!b64) continue
    try {
      const file = f.url.split('/').pop()
      doc.addFileToVFS(file, b64)
      doc.addFont(file, f.family, style)
      done.add(`${f.family}/${style}`)
    } catch {
      // an unreadable font file: that family stays on Helvetica
    }
  }
  // a family with only one weight uses it for both
  for (const f of files) {
    for (const style of ['normal', 'bold']) {
      if (done.has(`${f.family}/${style}`)) continue
      const other = style === 'bold' ? 'normal' : 'bold'
      const src = files.find((x) => x.family === f.family && done.has(`${x.family}/${other}`) && (Number(x.weight) >= 600 ? 'bold' : 'normal') === other)
      const b64 = src && (await loadFont(src.url))
      if (!b64) continue
      try {
        const file = `${style}-${src.url.split('/').pop()}`
        doc.addFileToVFS(file, b64)
        doc.addFont(file, f.family, style)
        done.add(`${f.family}/${style}`)
      } catch {
        // leave it
      }
    }
  }
  const has = (fam) => done.has(`${fam}/normal`) || done.has(`${fam}/bold`)
  if (has(t.headingFont)) out.head = t.headingFont
  if (has(t.bodyFont)) out.body = t.bodyFont
  return out
}
