import JSZip from 'jszip'

// Fills a PowerPoint or Word template with a document spec, keeping the template's own design.
//
// Put tokens in the template, in double curly brackets:
//   {{company}} {{title}} {{subtitle}} {{date}} {{reference}} {{prepared_by}} {{stage}}   facts (every "meta" line of the document becomes a token)
//   {{section:objectives}}                                                              the text of the section whose heading is "Objectives"
//   {{sections}}                                                                        (Word) every section, heading then text
//   {{section_title}} {{section_text}}                                                  (PowerPoint) a slide holding these is repeated once per section
//   {{year}}                                                                            the current year
//   {{brand}} {{value}} {{contact}} {{country}}                                         more facts about the card (documents made from the app's own templates)
// Excel files use the same {{fields}} in their cells; Markdown files use them in the text.
// A token that has no value is left empty. Unknown tokens are removed.

export const slug = (s) => String(s ?? '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// The text of one section: paragraphs, bullets and table rows, one per line.
export function sectionText(sec) {
  const lines = [...(sec.paragraphs ?? []), ...(sec.bullets ?? []).map((b) => `• ${b}`)]
  if (sec.table) {
    lines.push(sec.table.head.join(' | '))
    for (const r of sec.table.rows) lines.push(r.map((c) => String(c ?? '')).join(' | '))
  }
  return lines.join('\n')
}

export function varsOf(spec) {
  const v = { company: spec.client ?? '', title: spec.title ?? '', subtitle: spec.subtitle ?? '', document: spec.kind ?? '', year: String(new Date().getFullYear()) }
  // Extra facts about the card (brand, value, contact, country...), when the document was made from a pack template.
  for (const [k, value] of Object.entries(spec.facts ?? {})) v[k.toLowerCase()] = String(value ?? '')
  for (const [label, value] of spec.meta ?? []) v[slug(label)] = String(value ?? '')
  if (v.prepared_by) v.owner = v.prepared_by
  for (const s of spec.sections ?? []) v[`section:${slug(s.heading)}`] = sectionText(s)
  return v
}

export const tokensIn = (text) => [...String(text).matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)].map((m) => m[1].toLowerCase())

const fillText = (text, vars) =>
  text.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (_, k) => {
    const key = k.toLowerCase().replace(/\s+/g, '')
    return vars[key] ?? ''
  })

// Rewrites the paragraphs that hold tokens. A token can be split over several runs by the editor, so the
// paragraph's text is joined, filled, and written back into its first run (keeping that run's look).
// `p` is the paragraph tag ("a:p" or "w:p"), `r` the run tag, `t` the text tag, `br` the line break element.
function fillParagraphs(xml, vars, { p, r, t, br }) {
  const para = new RegExp(`<${p}(?:\\s[^>]*)?>[\\s\\S]*?</${p}>`, 'g')
  const run = new RegExp(`<${r}(?:\\s[^>]*)?>[\\s\\S]*?</${r}>`, 'g')
  const txt = new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)</${t}>`, 'g')
  const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
  return xml.replace(para, (block) => {
    const runs = block.match(run) ?? []
    if (!runs.length) return block
    const full = runs.map((x) => [...x.matchAll(txt)].map((m) => unesc(m[1])).join('')).join('')
    if (!full.includes('{{')) return block
    const filled = fillText(full, vars)
    const first = runs[0]
    const open = first.match(new RegExp(`^<${r}(?:\\s[^>]*)?>`))[0]
    // the run's look: a self-closing <rPr .../> or a full <rPr>...</rPr> (which holds child elements such as colour and size)
    const props = first.match(/<(?:a:rPr|w:rPr)\b[^>]*\/>/)?.[0] ?? first.match(/<(a:rPr|w:rPr)\b[^>]*>[\s\S]*?<\/\1>/)?.[0] ?? ''
    const piece = (line) => `<${t}${t === 'w:t' ? ' xml:space="preserve"' : ''}>${esc(line)}</${t}>`
    const lines = filled.split('\n')
    const made = lines.map((line) => `${open}${props}${piece(line)}</${r}>`).join(br)
    // replace everything between the paragraph's properties and its end with the single rewritten run group
    const start = block.indexOf(runs[0])
    const endRun = runs[runs.length - 1]
    const end = block.lastIndexOf(endRun) + endRun.length
    return block.slice(0, start) + made + block.slice(end)
  })
}

const PPT = { p: 'a:p', r: 'a:r', t: 'a:t', br: '<a:br/>' }
const DOC = { p: 'w:p', r: 'w:r', t: 'w:t', br: '<w:r><w:br/></w:r>' }

const numOf = (name) => Number(name.match(/(\d+)\.xml$/)?.[1] ?? 0)

async function fillPptx(zip, spec, vars) {
  const slidePaths = Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => numOf(a) - numOf(b))
  const pres = await zip.file('ppt/presentation.xml').async('string')
  const presRels = await zip.file('ppt/_rels/presentation.xml.rels').async('string')
  let types = await zip.file('[Content_Types].xml').async('string')
  const idList = [...pres.matchAll(/<p:sldId\b[^>]*\/>/g)].map((m) => m[0])
  const order = idList.map((tag) => {
    const rid = tag.match(/r:id="([^"]+)"/)?.[1]
    const rel = presRels.match(new RegExp(`<Relationship\\b[^>]*Id="${rid}"[^>]*/>`))?.[0]
    return { tag, path: `ppt/${rel?.match(/Target="([^"]+)"/)?.[1]}` }
  }).filter((x) => zip.file(x.path))
  const sections = spec.sections ?? []
  let nextNum = Math.max(...slidePaths.map(numOf)) + 1
  let nextId = Math.max(...idList.map((t) => Number(t.match(/\bid="(\d+)"/)?.[1] ?? 0)), 255) + 1
  let rels = presRels
  const finalTags = []
  for (const { tag, path } of order) {
    const xml = await zip.file(path).async('string')
    const repeat = /\{\{\s*section_(title|text)\s*\}\}/i.test(xml.replace(/<[^>]+>/g, ''))
    if (!repeat) {
      zip.file(path, fillParagraphs(xml, vars, PPT))
      finalTags.push(tag)
      continue
    }
    const relPath = `ppt/slides/_rels/${path.split('/').pop()}.rels`
    const relXml = zip.file(relPath) ? await zip.file(relPath).async('string') : null
    for (let i = 0; i < sections.length; i++) {
      const sec = sections[i]
      const v = { ...vars, section_title: sec.heading, section_text: sectionText(sec), section_number: String(i + 1) }
      const body = fillParagraphs(xml, v, PPT)
      if (i === 0) {
        zip.file(path, body)
        finalTags.push(tag)
        continue
      }
      const num = nextNum++
      const newPath = `ppt/slides/slide${num}.xml`
      zip.file(newPath, body)
      if (relXml) zip.file(`ppt/slides/_rels/slide${num}.xml.rels`, relXml.replace(/<Relationship\b[^>]*notesSlide[^>]*\/>/g, ''))
      types = types.replace('</Types>', `<Override PartName="/${newPath}" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/></Types>`)
      const rid = `rIdT${num}`
      rels = rels.replace('</Relationships>', `<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${num}.xml"/></Relationships>`)
      finalTags.push(`<p:sldId id="${nextId++}" r:id="${rid}"/>`)
    }
  }
  zip.file('ppt/presentation.xml', pres.replace(/<p:sldIdLst>[\s\S]*?<\/p:sldIdLst>/, `<p:sldIdLst>${finalTags.join('')}</p:sldIdLst>`))
  zip.file('ppt/_rels/presentation.xml.rels', rels)
  zip.file('[Content_Types].xml', types)
}

async function fillDocx(zip, spec, vars) {
  const path = 'word/document.xml'
  let xml = await zip.file(path).async('string')
  // {{sections}}: replace that paragraph by a heading and text paragraph for every section.
  const plainOf = (block) => [...block.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => m[1]).join('')
  xml = xml.replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g, (block) => {
    if (!/\{\{\s*sections\s*\}\}/i.test(plainOf(block))) return block
    return (spec.sections ?? [])
      .map((s) => {
        const head = `<w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr><w:r><w:t xml:space="preserve">${esc(s.heading)}</w:t></w:r></w:p>`
        return head + sectionText(s).split('\n').map((l) => `<w:p><w:r><w:t xml:space="preserve">${esc(l)}</w:t></w:r></w:p>`).join('')
      })
      .join('')
  })
  zip.file(path, fillParagraphs(xml, vars, DOC))
  for (const n of Object.keys(zip.files).filter((x) => /^word\/(header|footer)\d*\.xml$/.test(x))) zip.file(n, fillParagraphs(await zip.file(n).async('string'), vars, DOC))
}

// Excel: every cell text that holds a token is rewritten (the token may be split over rich-text runs).
async function fillXlsx(zip, vars) {
  const path = 'xl/sharedStrings.xml'
  if (!zip.file(path)) return
  const unesc = (x) => x.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
  const xml = await zip.file(path).async('string')
  zip.file(
    path,
    xml.replace(/<si>([\s\S]*?)<\/si>/g, (block, inner) => {
      const text = [...inner.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => unesc(m[1])).join('')
      return text.includes('{{') ? `<si><t xml:space="preserve">${esc(fillText(text, vars))}</t></si>` : block
    }),
  )
}

// Markdown (plain text): tokens are replaced; {{sections}} becomes every section as a heading and text.
export function fillMarkdown(text, spec) {
  const vars = varsOf(spec)
  const all = (spec.sections ?? []).map((s) => `## ${s.heading}\n\n${sectionText(s)}`).join('\n\n')
  return fillText(String(text).replace(/\{\{\s*sections\s*\}\}/gi, all), vars)
}

// Which tokens a template file uses (to show what it understands). Returns lower-case token names.
export async function templateTokens(data) {
  const zip = await JSZip.loadAsync(data)
  if (zip.file('xl/sharedStrings.xml')) return [...new Set(tokensIn((await zip.file('xl/sharedStrings.xml').async('string')).replace(/<[^>]+>/g, '')))].sort()
  const names = Object.keys(zip.files).filter((n) => /^(ppt\/slides\/slide|word\/(document|header|footer))\d*\.xml$/.test(n))
  const found = new Set()
  for (const n of names) {
    const xml = await zip.file(n).async('string')
    // join paragraph text first, because editors split a token over several runs
    for (const para of xml.match(/<(?:a|w):p(?:\s[^>]*)?>[\s\S]*?<\/(?:a|w):p>/g) ?? []) for (const k of tokensIn([...para.matchAll(/<(?:a|w):t(?:\s[^>]*)?>([^<]*)<\/(?:a|w):t>/g)].map((m) => m[1]).join(''))) found.add(k)
  }
  return [...found].sort()
}

// Returns the filled file as a Uint8Array, or throws when the file is not a usable template.
export async function fillTemplate(data, format, spec) {
  const zip = await JSZip.loadAsync(data)
  const vars = varsOf(spec)
  if (format === 'pptx') await fillPptx(zip, spec, vars)
  else if (format === 'docx') await fillDocx(zip, spec, vars)
  else if (format === 'xlsx') await fillXlsx(zip, vars)
  else throw new Error(`Templates are used for PowerPoint, Word, Excel and Markdown files, not ${format}.`)
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
}
