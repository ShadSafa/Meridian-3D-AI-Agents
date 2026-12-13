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
}

const clean = (c) => String(c).replace('#', '').toUpperCase()

export function docTheme() {
  const { settings } = getState()
  const t = { ...DEFAULT_DOC_THEME, ...(settings.docTheme ?? {}) }
  t.accent = t.accent || settings.accent
  t.brand = settings.brand
  t.footer = t.footer || settings.brand
  // Same colours without '#', as the PPTX/DOCX/XLSX libraries want them.
  t.hex = { primary: clean(t.primary), accent: clean(t.accent), ink: clean(t.ink), muted: clean(t.muted), paper: clean(t.paper) }
  return t
}
