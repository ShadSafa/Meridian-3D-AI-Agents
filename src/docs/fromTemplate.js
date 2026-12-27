import JSZip from 'jszip'

// Fills a PowerPoint or Word template with a document spec, keeping the template's own design.
//
// Put tokens in the template, in double curly brackets:
//   {{company}} {{title}} {{subtitle}} {{date}} {{reference}} {{prepared_by}} {{stage}}   facts (every "meta" line of the document becomes a token)
//   {{section:objectives}}                                                              the text of the section whose heading is "Objectives"
//   {{sections}}                                                                        (Word) every section, heading then text
//   {{section_title}} {{section_text}}                                                  (PowerPoint) a slide holding these is repeated once per section
//   Other kinds of PowerPoint slide (each is a model slide, made again for every section of its kind):
//     cards    {{bullet_1}}..{{bullet_6}} on shapes named card-1..card-6
//     course   {{course_title}} {{course_meta}} {{course_intro}} {{course_objectives}} {{course_outline}}
//     trainers {{trainer_1_name}} {{trainer_1_role}} {{trainer_1_bio}} {{trainer_1_initials}} (1 to 3), a picture named trainer-1-photo
//     timeline {{ms_1_label}} {{ms_1_date}} (1 to 5) and {{timeline_note}}
//     fees     {{fee_head}} {{fee_amount}} {{fee_name}} {{fee_row_1_label}} {{fee_row_1_amount}} (1 to 5) {{assumptions}}
//     table    a table with {{head_1}}..{{head_6}} in the header row and {{cell_1}}..{{cell_6}} in the row to repeat
//   {{next_steps}} is the numbered list for the closing slide
//   {{year}}                                                                            the current year
//   {{brand}} {{value}} {{contact}} {{country}}                                         more facts about the card (documents made from the app's own templates)
// Excel files use the same {{fields}} in their cells; Markdown files use them in the text.
// A token that has no value is left empty. Unknown tokens are removed.

export const slug = (s) => String(s ?? '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// The text of one section: paragraphs, bullets and table rows, one per line.
export function sectionText(sec) {
  if (sec.course) {
    const c = sec.course
    return [c.introduction, c.objectives?.length ? 'Objectives:' : '', ...(c.objectives ?? []).map((b) => `• ${b}`), c.outlines?.length ? 'Outline:' : '', ...(c.outlines ?? []).map((b) => `• ${b}`)].filter(Boolean).join('\n')
  }
  if (sec.trainers) return sec.trainers.map((t) => [t.name, t.role].filter(Boolean).join(' - ')).join('\n')
  if (sec.milestones) return sec.milestones.map((m) => [m.label, m.date, m.who].filter(Boolean).join(' | ')).join('\n')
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
  // The attendees' names: {{participant}} (the first), {{participant_1}}, {{participant_2}}...
  const people = spec.attendees ?? []
  if (people.length) v.participant = people[0]
  people.forEach((n, i) => { v[`participant_${i + 1}`] = n })
  for (const s of spec.sections ?? []) {
    v[`section:${slug(s.heading)}`] = sectionText(s)
    // The section's table as filled in the document: {{table:slug}} (a whole table), {{table:slug:R:C}} (one cell, row 0 is the header).
    if (s.table && v[`table:${slug(s.heading)}`] === undefined) {
      const key = `table:${slug(s.heading)}`
      const line = (r) => `| ${r.map((c) => String(c ?? '')).join(' | ')} |`
      v[key] = [line(s.table.head), line(s.table.head.map(() => '---')), ...s.table.rows.map(line)].join('\n')
      ;[s.table.head, ...s.table.rows].forEach((r, i) => r.forEach((c, j) => { v[`${key}:${i}:${j + 1}`] = String(c ?? '') }))
    }
  }
  // The closing slide's numbered next steps (the "Next steps" section when there is one).
  const next = (spec.sections ?? []).find((x) => /next steps/i.test(x.heading) && x.bullets?.length)
  v.next_steps = (next?.bullets ?? ['Confirm the scope and participant list', 'Confirm preferred dates', 'Approve the commercial terms and start date']).slice(0, 4).map((b, i) => `${i + 1}) ${b}`).join('\n')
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

// The kinds of slide a deck template can hold. A slide is of a kind when it holds that kind's first token; each
// section of the document is put on the slide of its kind (or on the plain "text" slide when the deck has none).
const KINDS = [
  ['intro', 'intro_text'],
  ['course', 'course_title'],
  ['trainers', 'trainer_1_name'],
  ['timeline', 'ms_1_label'],
  ['fees', 'fee_amount'],
  ['table', 'cell_1'],
  ['cards', 'bullet_1'],
  ['text', 'section_(?:title|text)'],
]
const kindOfSlide = (xml) => {
  const text = xml.replace(/<[^>]+>/g, '')
  return KINDS.find(([, tok]) => new RegExp(`\\{\\{\\s*${tok}\\s*\\}\\}`, 'i').test(text))?.[0] ?? null
}
const kindOfSection = (sec) => {
  if (sec.course) return 'course'
  if (sec.trainers) return 'trainers'
  if (sec.milestones) return 'timeline'
  if (sec.table?.money && sec.table.rows.length && sec.table.head.length === 2) return 'fees'
  if (sec.table) return 'table'
  if (sec.bullets?.length && !sec.paragraphs?.length) return 'cards'
  return 'text'
}
// "Objectives" and "Outline" sections (bullets only) go on the blue course page, the two side by side when they follow
// each other. Their title is the topic named before the last dash ("Topic 1: Leadership - Outline" -> "Topic 1: Leadership").
const LIST = /^(.*?)[\s:–—-]*\b(objectives?|outline)\s*$/i
export function mergeLists(sections) {
  const out = []
  for (let i = 0; i < sections.length; i++) {
    const sec = sections[i]
    const m = !sec.course && !sec.table && !sec.paragraphs?.length && sec.bullets?.length ? sec.heading.match(LIST) : null
    if (!m) {
      out.push(sec)
      continue
    }
    const course = { title: m[1].trim() || sec.heading, objectives: [], outlines: [] }
    const put = (x, mm) => (/^objective/i.test(mm[2]) ? course.objectives : course.outlines).push(...x.bullets)
    put(sec, m)
    const nx = sections[i + 1]
    const mn = nx && !nx.course && !nx.table && !nx.paragraphs?.length && nx.bullets?.length ? nx.heading.match(LIST) : null
    if (mn && /^objective/i.test(mn[2]) !== /^objective/i.test(m[2]) && mn[1].trim().toLowerCase() === m[1].trim().toLowerCase()) {
      put(nx, mn)
      i++
    }
    if (!m[1].trim()) course.title = course.objectives.length && course.outlines.length ? 'Objectives and Outline' : sec.heading
    out.push({ heading: course.title, course })
  }
  return out
}
const chunks = (list, n) => (list.length ? Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, (i + 1) * n)) : [[]])
const lines = (items, mark = '') => items.map((x) => `${mark}${x}`).join('\n')

// Shapes the template names "card-3", "trainer-2", "ms-4": the ones past the number of items are taken out.
function dropUnused(xml, group, count) {
  return xml.replace(/<p:(sp|pic)>[\s\S]*?<\/p:\1>/g, (block) => {
    const n = block.match(new RegExp(`<p:cNvPr[^>]*\\bname="${group}-(\\d+)(?:-[a-z]+)?"`))?.[1]
    return n && Number(n) > count ? '' : block
  })
}

// The course page's Objectives or Outline card is taken out when that list is empty.
const dropCourse = (xml, part, count) => (count ? xml : xml.replace(/<p:sp>[\s\S]*?<\/p:sp>/g, (b) => (b.includes(`name="course-${part}-`) ? '' : b)))

// A table slide: the row that holds {{cell_N}} is repeated for every row; columns past the table's width are removed.
function fillTable(xml, table) {
  const cols = Math.max(1, table.head.length)
  const rows = [...xml.matchAll(/<a:tr\b[\s\S]*?<\/a:tr>/g)].map((m) => m[0])
  const proto = rows.find((r) => /\{\{\s*cell_1\s*\}\}/i.test(r.replace(/<[^>]+>/g, '')))
  if (!proto) return xml
  const keep = (row) => {
    let i = 0
    return row.replace(/<a:tc\b[\s\S]*?<\/a:tc>/g, (tc) => (++i <= cols ? tc : ''))
  }
  const made = table.rows.map((r) => keep(proto).replace(/\{\{\s*cell_(\d+)\s*\}\}/gi, (_, n) => esc(String(r[Number(n) - 1] ?? ''))))
  let out = xml.replace(proto, made.join(''))
  out = out.replace(/<a:tr\b[\s\S]*?<\/a:tr>/g, (r) => (r === proto || made.includes(r) ? r : keep(r)))
  out = out.replace(/<a:tblGrid>([\s\S]*?)<\/a:tblGrid>/, (_, grid) => {
    const all = [...grid.matchAll(/<a:gridCol w="(\d+)"/g)].map((m) => Number(m[1]))
    const total = all.reduce((x, y) => x + y, 0)
    return `<a:tblGrid>${Array.from({ length: Math.min(cols, all.length) }, () => `<a:gridCol w="${Math.round(total / Math.min(cols, all.length))}"/>`).join('')}</a:tblGrid>`
  })
  return out
}

// Picture data from a data: address.
const photoOf = (data) => {
  const m = String(data ?? '').match(/^data:image\/(png|jpe?g|gif);base64,(.+)$/s)
  return m ? { ext: m[1] === 'jpeg' ? 'jpg' : m[1], bytes: m[2] } : null
}

async function fillPptx(zip, spec, vars) {
  const slidePaths = Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => numOf(a) - numOf(b))
  const pres = await zip.file('ppt/presentation.xml').async('string')
  const presRels = await zip.file('ppt/_rels/presentation.xml.rels').async('string')
  let types = await zip.file('[Content_Types].xml').async('string')
  const idList = [...pres.matchAll(/<p:sldId\b[^>]*\/>/g)].map((m) => m[0])
  const order = idList.map((tag) => {
    const rid = tag.match(/r:id="([^"]+)"/)?.[1]
    const rel = presRels.match(new RegExp(`<Relationship\\b[^>]*Id="${rid}"[^>]*/>`))?.[0]
    return { tag, rid, path: `ppt/${rel?.match(/Target="([^"]+)"/)?.[1]}` }
  }).filter((x) => zip.file(x.path))
  let nextNum = Math.max(...slidePaths.map(numOf)) + 1
  let nextId = Math.max(...idList.map((t) => Number(t.match(/\bid="(\d+)"/)?.[1] ?? 0)), 255) + 1
  let rels = presRels
  const model = {} // kind -> the template slide for it
  const entries = []
  for (const o of order) {
    const xml = await zip.file(o.path).async('string')
    const kind = kindOfSlide(xml)
    entries.push({ ...o, xml, kind })
    if (kind && !model[kind]) model[kind] = entries[entries.length - 1]
  }
  const sections = model.course ? mergeLists(spec.sections ?? []) : spec.sections ?? []
  const firstBody = entries.findIndex((e) => e.kind)
  const finalTags = []
  const addSlide = async (entry, xml, extra = {}) => {
    const num = nextNum++
    const newPath = `ppt/slides/slide${num}.xml`
    zip.file(newPath, xml)
    const relPath = `ppt/slides/_rels/${entry.path.split('/').pop()}.rels`
    let relXml = zip.file(relPath) ? (await zip.file(relPath).async('string')).replace(/<Relationship\b[^>]*notesSlide[^>]*\/>/g, '') : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>'
    for (const [embed, photo] of Object.entries(extra.photos ?? {})) {
      const name = `ppt/media/photo-${num}-${embed}.${photo.ext}`
      zip.file(name, photo.bytes, { base64: true })
      relXml = relXml.replace(new RegExp(`(<Relationship\\b[^>]*Id="${embed}"[^>]*Target=")[^"]+(")`), `$1../media/${name.split('/').pop()}$2`)
      if (!new RegExp(`Extension="${photo.ext}"`, 'i').test(types)) types = types.replace(/(<Types\b[^>]*>)/, `$1<Default Extension="${photo.ext}" ContentType="image/${photo.ext === 'jpg' ? 'jpeg' : photo.ext}"/>`)
    }
    zip.file(`ppt/slides/_rels/slide${num}.xml.rels`, relXml)
    types = types.replace('</Types>', `<Override PartName="/${newPath}" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/></Types>`)
    const rid = `rIdT${num}`
    rels = rels.replace('</Relationships>', `<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${num}.xml"/></Relationships>`)
    finalTags.push(`<p:sldId id="${nextId++}" r:id="${rid}"/>`)
  }
  // One entry per slide to make, in the order of the document's sections.
  const made = []
  for (const sec of sections) {
    const want = model.intro && sec === sections[0] && kindOfSection(sec) === 'text' ? 'intro' : kindOfSection(sec)
    const kind = model[want] ? want : model.text ? 'text' : null
    if (!kind) continue
    const title = (n) => (n > 0 ? `${sec.heading} (continued)` : sec.heading)
    const base = { section_title: sec.heading, section_text: sectionText(sec) }
    if (kind === 'intro') made.push({ kind, vars: { ...vars, ...base, intro_title: sec.heading, intro_text: sectionText(sec) }, tweak: (x) => x })
    else if (kind === 'text' || kind !== want) made.push({ kind, vars: { ...vars, ...base }, tweak: (x) => x })
    else if (kind === 'cards') chunks(sec.bullets, 6).forEach((g, n) => made.push({ kind, vars: { ...vars, ...base, section_title: title(n), ...Object.fromEntries(g.map((b, i) => [`bullet_${i + 1}`, b])) }, tweak: (x) => dropUnused(x, 'card', g.length) }))
    else if (kind === 'course') {
      const c = sec.course
      const meta = [c.category, c.days ? `${c.days} day${c.days === 1 ? '' : 's'}${c.hours ? ` · ${c.hours} hours` : ''}` : ''].filter(Boolean).join('   ·   ')
      made.push({ kind, vars: { ...vars, ...base, course_title: c.title, course_meta: meta, course_intro: c.introduction ?? '', course_objectives: lines(c.objectives ?? [], '– '), course_outline: lines(c.outlines ?? [], '– ') }, tweak: (x) => dropCourse(dropCourse(x, 'obj', c.objectives?.length), 'out', c.outlines?.length) })
    } else if (kind === 'trainers')
      chunks(sec.trainers, 3).forEach((g, n) => {
        const v = { ...vars, ...base, section_title: title(n) }
        const byIndex = {}
        g.forEach((tr, i) => {
          const k = i + 1
          v[`trainer_${k}_name`] = tr.name
          v[`trainer_${k}_role`] = tr.role ?? ''
          v[`trainer_${k}_initials`] = String(tr.name).split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
          v[`trainer_${k}_bio`] = [['Credentials', tr.credentials], ['Responsibilities', tr.responsibilities], ['Industry context', tr.context]].filter(([, x]) => x).map(([a, x]) => `${a}: ${x}`).join('\n')
          const ph = photoOf(tr.photo)
          if (ph) byIndex[k] = ph
        })
        const photos = {}
        // A trainer's round picture is kept (with their photo) or removed (their initials show instead).
        const tweak = (x) =>
          dropUnused(x, 'trainer', g.length).replace(/<p:pic>[\s\S]*?<\/p:pic>/g, (blk) => {
            const k = blk.match(/\bname="trainer-(\d+)-photo"/)?.[1]
            if (!k) return blk
            if (!byIndex[k]) return ''
            photos[blk.match(/r:embed="([^"]+)"/)[1]] = byIndex[k]
            return blk
          })
        made.push({ kind, vars: v, photos, tweak })
      })
    else if (kind === 'timeline')
      chunks(sec.milestones, 5).forEach((g, n) => made.push({ kind, vars: { ...vars, ...base, section_title: title(n), timeline_note: sec.note || 'Dates are proposed and subject to final confirmation.', ...Object.fromEntries(g.flatMap((m, i) => [[`ms_${i + 1}_label`, m.label], [`ms_${i + 1}_date`, [m.date, m.who].filter(Boolean).join(' | ')]])) }, tweak: (x) => dropUnused(x, 'ms', g.length) }))
    else if (kind === 'fees') {
      const [first, ...rest] = sec.table.rows
      const row = (r) => [String(r[0] ?? ''), String(r[1] ?? '')]
      made.push({ kind, vars: { ...vars, ...base, fee_head: sec.table.head[1] === 'Amount' ? 'Investment' : sec.table.head[1], fee_name: row(first)[0], fee_amount: row(first)[1], ...Object.fromEntries(rest.slice(0, 5).flatMap((r, i) => [[`fee_row_${i + 1}_label`, row(r)[0]], [`fee_row_${i + 1}_amount`, row(r)[1]]])), assumptions: lines(sec.paragraphs ?? []) }, tweak: (x) => x })
    } else if (kind === 'table')
      chunks(sec.table.rows, 9).forEach((g, n) => made.push({ kind, vars: { ...vars, ...base, section_title: title(n), ...Object.fromEntries(sec.table.head.map((h, i) => [`head_${i + 1}`, h])) }, tweak: (x) => fillTable(x, { head: sec.table.head, rows: g }) }))
  }
  // The slides before the first body slide stay, then come the slides made from the sections, then the ones after
  // (the closing slide). The template's own body slides were only models, so they are taken out.
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i]
    if (i === firstBody) {
      for (const m of made) {
        const xml = fillParagraphs(m.tweak(model[m.kind].xml), m.vars, PPT)
        await addSlide(model[m.kind], xml, { photos: m.photos })
      }
    }
    if (e.kind) {
      zip.remove(e.path)
      zip.remove(`ppt/slides/_rels/${e.path.split('/').pop()}.rels`)
      types = types.replace(new RegExp(`<Override PartName="/${e.path.replace(/\./g, '\\.')}"[^>]*/>`), '')
      rels = rels.replace(new RegExp(`<Relationship\\b[^>]*Id="${e.rid}"[^>]*/>`), '')
      continue
    }
    zip.file(e.path, fillParagraphs(e.xml, vars, PPT))
    finalTags.push(e.tag)
  }
  zip.file('ppt/presentation.xml', pres.replace(/<p:sldIdLst>[\s\S]*?<\/p:sldIdLst>/, `<p:sldIdLst>${finalTags.join('')}</p:sldIdLst>`))
  zip.file('ppt/_rels/presentation.xml.rels', rels)
  zip.file('[Content_Types].xml', types)
}

const unescXml = (x) => x.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
// Sections whose table holds real data (a cell that says something) but whose data is not in the text of the finished file.
const tablesMissing = (spec, text) =>
  (spec.sections ?? []).filter((sec) => {
    const probe = (sec.table?.rows ?? []).flat().map((c) => String(c ?? '').trim()).find((c) => c.length > 2)
    return probe && !text.includes(probe)
  })

const wordTable = (t) => {
  const cell = (text, head) => `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/>${head ? '<w:shd w:val="clear" w:color="auto" w:fill="EFEFEF"/>' : ''}</w:tcPr><w:p><w:r>${head ? '<w:rPr><w:b/></w:rPr>' : ''}<w:t xml:space="preserve">${esc(String(text ?? ''))}</w:t></w:r></w:p></w:tc>`
  const row = (cells, head) => `<w:tr>${head ? '<w:trPr><w:tblHeader/></w:trPr>' : ''}${cells.map((c) => cell(c, head)).join('')}</w:tr>`
  const edge = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((e) => `<w:${e} w:val="single" w:sz="4" w:space="0" w:color="BBBBBB"/>`).join('')
  return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${edge}</w:tblBorders></w:tblPr><w:tblGrid>${t.head.map(() => '<w:gridCol/>').join('')}</w:tblGrid>${row(t.head, true)}${t.rows.map((r) => row(r, false)).join('')}</w:tbl><w:p/>`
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
  // {{table:posting_plan}}: that paragraph becomes the section's table as the document holds it.
  xml = xml.replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g, (block) => {
    const m = plainOf(block).match(/^\s*\{\{\s*table:([^{}\s]+)\s*\}\}\s*$/i)
    const sec = m && (spec.sections ?? []).find((x) => x.table && slug(x.heading) === m[1].toLowerCase())
    return sec ? wordTable(sec.table) : block
  })
  // {{participant}} in a Word file: the body is made once for every attendee, each on its own pages.
  const people = spec.attendees ?? []
  const open = xml.indexOf('<w:body>') + '<w:body>'.length
  const close = xml.lastIndexOf('<w:sectPr')
  if (people.length > 1 && open > 7 && close > open && /\{\{\s*participant\s*\}\}/i.test(plainOf(xml))) {
    const inner = xml.slice(open, close)
    const copies = people.map((n) => fillParagraphs(inner, { ...vars, participant: n }, DOC))
    xml = xml.slice(0, open) + copies.join('<w:p><w:r><w:br w:type="page"/></w:r></w:p>') + xml.slice(close)
    zip.file(path, xml)
  } else zip.file(path, fillParagraphs(xml, vars, DOC))
  // A template with no room for a table (an old copy, a design of the company's own) still gets the document's tables:
  // they replace the table under the section's heading, or follow it.
  if (!people.length) {
    let doc = await zip.file(path).async('string')
    const text = [...doc.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => unescXml(m[1])).join(' ')
    for (const sec of tablesMissing(spec, text)) {
      const paras = [...doc.matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)]
      const head = paras.find((m) => plainOf(m[0]).trim().toLowerCase() === String(sec.heading).trim().toLowerCase())
      const make = wordTable(sec.table)
      if (!head) {
        const at = doc.lastIndexOf('<w:sectPr')
        doc = at > 0 ? doc.slice(0, at) + make + doc.slice(at) : doc
        continue
      }
      const end = head.index + head[0].length
      const after = doc.slice(end)
      const next = after.match(/^\s*(?:<w:p(?:\s[^>]*)?>(?:(?!<\/w:p>)[\s\S])*<\/w:p>\s*)?(<w:tbl>[\s\S]*?<\/w:tbl>)/)
      if (next) doc = doc.slice(0, end) + after.replace(next[1], make)
      else {
        const nextPara = after.match(/^\s*<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/)
        const cut = end + (nextPara?.[0].length ?? 0)
        doc = doc.slice(0, cut) + make + doc.slice(cut)
      }
    }
    zip.file(path, doc)
  }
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

// Excel cannot make room for a table by itself: a template without room for the document's tables is not used.
async function checkXlsx(zip, spec) {
  const strings = zip.file('xl/sharedStrings.xml') ? unescXml(await zip.file('xl/sharedStrings.xml').async('string')).replace(/<[^>]+>/g, ' ') : ''
  if ((spec.attendees ?? []).length === 0 && tablesMissing(spec, strings).length) throw new Error('This Excel template has no room for the document\'s table.')
}

// Markdown (plain text): tokens are replaced; {{sections}} becomes every section as a heading and text.
export function fillMarkdown(text, spec) {
  const vars = varsOf(spec)
  const all = (spec.sections ?? []).map((s) => `## ${s.heading}\n\n${sectionText(s)}`).join('\n\n')
  const out = fillText(String(text).replace(/\{\{\s*sections\s*\}\}/gi, all), vars)
  // tables the template has no room for are added at the end
  const extra = tablesMissing(spec, out).map((sec) => `## ${sec.heading}\n\n${vars[`table:${slug(sec.heading)}`] ?? sectionText(sec)}`)
  return extra.length ? `${out.trimEnd()}\n\n${extra.join('\n\n')}\n` : out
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
  else if (format === 'xlsx') (await fillXlsx(zip, vars), await checkXlsx(zip, spec))
  else throw new Error(`Templates are used for PowerPoint, Word, Excel and Markdown files, not ${format}.`)
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
}
