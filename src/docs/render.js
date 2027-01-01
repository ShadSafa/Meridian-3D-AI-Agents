import { fmtMetric } from '../lib/stats'
import { MIME } from './content'
import { toMarkdown } from './markdown'
import { mergeLists } from './fromTemplate'
import { renderFromTemplate } from './templates'
import { docLogos, docTheme, registerPdfFonts } from './theme'

// Turns a document spec into a file in the client's colours and fonts. The
// libraries are loaded only when a document is made, so they stay out of the
// main bundle.

const money = (cell, head, col, table) => (table.money?.includes(col) && typeof cell === 'number' ? fmtMetric(cell) : String(cell ?? ''))
const rowsOf = (t) => t.rows.map((r) => r.map((c, i) => money(c, t.head, i, t)))
const rgb = (hex) => [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)]

// ---------- PDF ----------
async function toPdf(spec, t) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const F = await registerPdfFonts(doc, t)
  const W = 210
  const M = 18
  const maxW = W - M * 2
  let y = 0
  let page = 1
  const set = (hex) => doc.setTextColor(...rgb(hex))
  const fill = (hex) => doc.setFillColor(...rgb(hex))
  const footer = () => {
    doc.setFont(F.body, 'normal').setFontSize(8)
    set(t.hex.muted)
    const lg = t.logos.light
    if (lg) doc.addImage(lg.data, lg.type.toUpperCase(), M, 282.6, 26, 26 / lg.ratio)
    doc.text(t.footer, M + (lg ? 30 : 0), 290)
    doc.text(`Page ${page}`, W - M, 290, { align: 'right' })
  }
  const room = (h) => {
    if (y + h <= 276) return
    footer()
    doc.addPage()
    page++
    y = 20
  }

  // Title band
  fill(t.hex.primary)
  doc.rect(0, 0, W, 52, 'F')
  fill(t.hex.accent)
  doc.rect(0, 52, W, 2.2, 'F')
  if (t.logos.dark) doc.addImage(t.logos.dark.data, t.logos.dark.type.toUpperCase(), W - M - 40, 7, 40, 40 / t.logos.dark.ratio)
  doc.setFont(F.head, 'bold').setFontSize(22)
  set('FFFFFF')
  const title = doc.splitTextToSize(spec.title, maxW)
  doc.text(title.slice(0, 3), M, 24)
  doc.setFont(F.body, 'normal').setFontSize(11)
  set(t.hex.accent)
  if (spec.subtitle) doc.text(spec.subtitle, M, 24 + Math.min(title.length, 3) * 9 + 2)
  y = 66

  if (spec.meta?.length) {
    doc.setFontSize(9.5)
    for (const [k, v] of spec.meta) {
      room(6)
      doc.setFont(F.head, 'bold')
      set(t.hex.muted)
      doc.text(String(k), M, y)
      doc.setFont(F.body, 'normal')
      set(t.hex.ink)
      doc.text(doc.splitTextToSize(String(v), maxW - 34)[0], M + 34, y)
      y += 5.5
    }
    y += 6
  }

  for (const sec of spec.sections) {
    if (sec.pageBreak) {
      footer()
      doc.addPage()
      page++
      y = 20
    }
    room(22)
    doc.setFont(F.head, 'bold').setFontSize(14)
    set(t.hex.primary)
    doc.text(sec.heading, M, y)
    fill(t.hex.accent)
    doc.rect(M, y + 2, 14, 1, 'F')
    y += 10
    doc.setFont(F.body, 'normal').setFontSize(10.5)
    set(t.hex.ink)
    for (const p of sec.paragraphs ?? []) {
      const lines = doc.splitTextToSize(p, maxW)
      room(lines.length * 5 + 3)
      doc.text(lines, M, y)
      y += lines.length * 5 + 3
    }
    for (const b of sec.bullets ?? []) {
      const lines = doc.splitTextToSize(b, maxW - 6)
      room(lines.length * 5 + 1.5)
      fill(t.hex.accent)
      doc.circle(M + 1.2, y - 1.3, 0.9, 'F')
      doc.text(lines, M + 6, y)
      y += lines.length * 5 + 1.5
    }
    if (sec.table) {
      const head = sec.table.head
      const rows = rowsOf(sec.table)
      const wide = head.length > 4
      const colW = head.map((_, i) => (head.length === 2 ? (i ? maxW * 0.62 : maxW * 0.38) : maxW / head.length))
      doc.setFontSize(wide ? 8 : 9.5)
      const drawRow = (cells, header) => {
        const lines = cells.map((c, i) => doc.splitTextToSize(String(c), colW[i] - 3).slice(0, 4))
        const h = Math.max(...lines.map((l) => l.length)) * (wide ? 3.6 : 4.4) + 3.5
        room(h)
        if (header) {
          fill(t.hex.primary)
          doc.rect(M, y - 4.5, maxW, h, 'F')
        } else {
          fill(t.hex.paper)
          doc.rect(M, y - 4.5, maxW, h, 'F')
          doc.setDrawColor(...rgb('E2E5EC'))
          doc.line(M, y - 4.5 + h, M + maxW, y - 4.5 + h)
        }
        doc.setFont(F.body, header ? 'bold' : 'normal')
        set(header ? 'FFFFFF' : t.hex.ink)
        let x = M
        lines.forEach((l, i) => {
          doc.text(l, x + 1.5, y)
          x += colW[i]
        })
        y += h
      }
      drawRow(head, true)
      rows.forEach((r) => drawRow(r, false))
      y += 4
      doc.setFontSize(10.5)
    }
    y += 5
  }
  footer()
  return doc.output('blob')
}

// ---------- Word ----------
// One email signature as a borderless table: the logo in a cell with a gold rule beside it, the text in the other.
function signatureBlock(sig, t, d) {
  const { Paragraph, TextRun, Table, TableRow, TableCell, WidthType, BorderStyle, ImageRun, VerticalAlign } = d
  const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
  const gold = { style: BorderStyle.SINGLE, size: 12, color: t.hex.accent }
  const text = (s, o) => new TextRun({ text: String(s), font: t.bodyFont, color: t.hex.ink, size: 18, ...o })
  const para = (runs, after = 0) => new Paragraph({ spacing: { after }, children: runs })
  const logo = t.logos.light
  const right = [
    para([text(sig.name, { font: t.headingFont, bold: true, size: 26, color: t.hex.primary })]),
    para([text(sig.title, { size: 20, color: t.hex.accent })], 80),
    ...(sig.company ? [para([text(sig.company, { font: t.headingFont, bold: true, size: 17, color: t.hex.primary })], 20)] : []),
    ...sig.offices.map((o) => para([text(o, { size: 16, color: t.hex.muted })])),
    para([], 60),
    ...sig.lines.map(([k, v]) => para([text(`${k}  `, { font: t.headingFont, bold: true, color: t.hex.accent }), text(v)])),
  ]
  const cell = (children, width, borders, extra = {}) => new TableCell({ width: { size: width, type: WidthType.DXA }, margins: { top: 80, bottom: 80, left: 140, right: 140 }, borders: { top: none, bottom: none, left: none, right: none, ...borders }, children, ...extra })
  const rows = [
    new TableRow({
      cantSplit: true,
      children: [
        cell(logo ? [para([new ImageRun({ type: logo.type === 'jpg' ? 'jpg' : 'png', data: Uint8Array.from(atob(logo.base64), (c) => c.charCodeAt(0)), transformation: { width: 120, height: Math.round(120 / logo.ratio) } })])] : [para([])], 2400, { right: gold }, { verticalAlign: VerticalAlign.CENTER }),
        cell(right, 6600, {}),
      ],
    }),
    ...(sig.tagline ? [new TableRow({ cantSplit: true, children: [cell([para([text(sig.tagline, { italics: true, color: t.hex.accent, size: 19 })])], 9000, { top: gold }, { columnSpan: 2 })] })] : []),
  ]
  return [new Table({ width: { size: 9000, type: WidthType.DXA }, columnWidths: [2400, 6600], rows }), new Paragraph({ spacing: { after: 320 }, children: [] })]
}

async function toDocx(spec, t) {
  const d = await import('docx')
  const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, ShadingType, Footer, PageNumber, AlignmentType, BorderStyle, ImageRun } = d
  const run = (text, o = {}) => new TextRun({ text: String(text), font: t.bodyFont, color: t.hex.ink, size: 22, ...o })
  const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
  const line = { style: BorderStyle.SINGLE, size: 4, color: 'E2E5EC' }

  const logo = t.logos.dark
  const children = [
    ...(logo
      ? [
          new Paragraph({
            shading: { type: ShadingType.CLEAR, fill: t.hex.primary },
            indent: { left: 200, right: 200 },
            spacing: { before: 120, after: 160 },
            children: [new ImageRun({ type: logo.type === 'jpg' ? 'jpg' : 'png', data: Uint8Array.from(atob(logo.base64), (c) => c.charCodeAt(0)), transformation: { width: 150, height: Math.round(150 / logo.ratio) } })],
          }),
        ]
      : []),
    new Paragraph({
      shading: { type: ShadingType.CLEAR, fill: t.hex.primary },
      spacing: { before: 0, after: 0 },
      indent: { left: 200, right: 200 },
      children: [new TextRun({ text: spec.title, font: t.headingFont, bold: true, size: 44, color: 'FFFFFF' })],
    }),
    new Paragraph({
      shading: { type: ShadingType.CLEAR, fill: t.hex.primary },
      indent: { left: 200, right: 200 },
      spacing: { after: 80 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 18, color: t.hex.accent, space: 6 } },
      children: [new TextRun({ text: spec.subtitle ?? '', font: t.bodyFont, size: 24, color: t.hex.accent })],
    }),
    new Paragraph({ text: '' }),
  ]
  for (const [k, v] of spec.meta ?? []) children.push(new Paragraph({ spacing: { after: 40 }, children: [run(`${k}: `, { bold: true, color: t.hex.muted }), run(v)] }))

  for (const sec of spec.sections) {
    children.push(
      new Paragraph({
        pageBreakBefore: Boolean(sec.pageBreak),
        spacing: { before: 320, after: 120 },
        border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: t.hex.accent, space: 2 } },
        children: [new TextRun({ text: sec.heading, font: t.headingFont, bold: true, size: 30, color: t.hex.primary })],
      }),
    )
    // Email signatures are drawn as they will look: logo on the left, name, title, offices and contacts on the right.
    for (const sig of sec.signatures ?? []) children.push(...signatureBlock(sig, t, d))
    if (!sec.signatures) for (const p of sec.paragraphs ?? []) children.push(new Paragraph({ spacing: { after: 120 }, children: [run(p)] }))
    for (const b of sec.bullets ?? []) children.push(new Paragraph({ bullet: { level: 0 }, spacing: { after: 60 }, children: [run(b)] }))
    if (sec.table) {
      const cell = (text, header) =>
        new TableCell({
          shading: header ? { type: ShadingType.CLEAR, fill: t.hex.primary } : undefined,
          margins: { top: 60, bottom: 60, left: 100, right: 100 },
          borders: { top: none, left: none, right: none, bottom: line },
          children: [new Paragraph({ children: [run(text, header ? { bold: true, color: 'FFFFFF', size: 20 } : { size: sec.table.head.length > 4 ? 18 : 21 })] })],
        })
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [new TableRow({ tableHeader: true, children: sec.table.head.map((h) => cell(h, true)) }), ...rowsOf(sec.table).map((r) => new TableRow({ children: r.map((c) => cell(c, false)) }))],
        }),
        new Paragraph({ text: '' }),
      )
    }
  }

  const doc = new Document({
    creator: t.brand,
    title: spec.title,
    sections: [
      {
        footers: {
          default: new Footer({
            children: [
              ...(t.logos.light ? [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 }, children: [new ImageRun({ type: t.logos.light.type === 'jpg' ? 'jpg' : 'png', data: Uint8Array.from(atob(t.logos.light.base64), (c) => c.charCodeAt(0)), transformation: { width: 90, height: Math.round(90 / t.logos.light.ratio) } })] })] : []),
              new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: `${t.footer}   ·   Page `, font: t.bodyFont, size: 16, color: t.hex.muted }), new TextRun({ children: [PageNumber.CURRENT], font: t.bodyFont, size: 16, color: t.hex.muted })] }),
            ],
          }),
        },
        children,
      },
    ],
  })
  return Packer.toBlob(doc)
}

// ---------- PowerPoint ----------
// Follows the company's proposal template: a split cover (paper left, navy right),
// content slides with a navy band, the logo and a gold rule, white cards with gold
// bars, a navy closing slide with the office details and next steps.
const chunk = (list, n) => (list.length ? Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, (i + 1) * n)) : [[]])

async function toPptx(spec, t) {
  const { default: Pptx } = await import('pptxgenjs')
  const p = new Pptx()
  p.layout = 'LAYOUT_WIDE' // 13.33 x 7.5 in
  p.author = t.brand
  p.title = spec.title
  const NAVY = t.hex.primary
  const PAPER = t.hex.paper
  const GOLD = t.hex.accent
  const GREY = t.hex.muted
  const DEEP = '002060'
  const CARD = '2A2A57'
  const EDGE = 'D7DBE6'
  const H = { fontFace: t.headingFont }
  const B = { fontFace: t.bodyFont }
  const dark = t.logos.dark || t.logos.light
  const client = spec.client || ''
  const date = (spec.meta ?? []).find(([k]) => /^date/i.test(k))?.[1] || new Date().toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' })
  const year = (String(date).match(/\d{4}/) ?? [new Date().getFullYear()])[0]
  const forWhom = (spec.meta ?? []).find(([k]) => /^prepared for/i.test(k))?.[1] || client
  const logoAt = (slide, lg, x, y, w) => lg && slide.addImage({ data: lg.data, x, y, w, h: w / lg.ratio })
  const box = (s, text, o) => s.addText(text, { margin: 0, valign: 'middle', ...o })
  const rule = (s, x, y, w) => s.addShape('line', { x, y, w, h: 0, line: { color: GOLD, width: 1 } })
  const note = (s, text, color = GREY) => box(s, text, { x: 0.75, y: 7.1, w: 12, h: 0.2, align: 'right', italic: true, fontSize: 9, color, ...B })
  const foot = client ? `Prepared for ${client} - for client presentation` : ''

  // ----- Cover: paper left, navy right -----
  const cover = p.addSlide()
  cover.background = { color: PAPER }
  cover.addShape('rect', { x: 6.3, y: 0, w: 7.03, h: 7.5, fill: { color: NAVY }, line: { color: NAVY } })
  cover.addShape('rect', { x: 6.3, y: 0, w: 7.03, h: 7.5, fill: { color: DEEP, transparency: 55 }, line: { type: 'none' } })
  box(cover, year, { x: 0.65, y: 0.9, w: 3.5, h: 1.05, bold: true, fontSize: 60, color: GOLD, ...H })
  if (t.badge) box(cover, t.badge, { x: 0.7, y: 2.15, w: 4.8, h: 0.3, bold: true, fontSize: 10, color: GOLD, ...H })
  const heading = String(spec.title).toUpperCase()
  const size = heading.length <= 16 ? 36 : heading.length <= 34 ? 28 : 22
  box(cover, [{ text: heading, options: { breakLine: Boolean(spec.kind) } }, ...(spec.kind ? [{ text: String(spec.kind).toUpperCase(), options: {} }] : [])], { x: 0.68, y: 2.5, w: 5.25, h: 1.3, bold: true, fontSize: size, color: NAVY, ...H })
  const prepared = [client || forWhom ? `Prepared for ${client || forWhom}` : '', `Date: ${date}`].filter(Boolean)
  box(cover, prepared.map((x, i) => ({ text: x, options: { breakLine: i < prepared.length - 1 } })), { x: 0.7, y: 3.95, w: 5.3, h: 0.7, fontSize: 13, color: GREY, ...B })
  cover.addShape('rect', { x: 0.72, y: 5.1, w: 0.18, h: 0.18, fill: { color: GOLD }, line: { color: GOLD } })
  box(cover, t.company || t.brand.toUpperCase(), { x: 0.96, y: 5.05, w: 3.6, h: 0.24, bold: true, fontSize: 14, color: NAVY, ...H })
  const contact = client && forWhom !== client ? String(forWhom).replace(new RegExp(`,?\\s*${client.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`), '') : ''
  if (contact) box(cover, `Contact: ${contact}`, { x: 6.8, y: 1.1, w: 6.2, h: 0.3, bold: true, fontSize: 10, color: GOLD, ...H })
  if (t.tagline) box(cover, t.tagline, { x: 6.8, y: 1.5, w: 5.8, h: 0.35, bold: true, fontSize: 14, color: 'FFFFFF', ...B })
  rule(cover, 6.8, 2.0, 2.2)
  if (t.motto) box(cover, t.motto, { x: 6.8, y: 2.12, w: 4.8, h: 0.3, italic: true, fontSize: 12, color: 'FFFFFF', ...B })
  logoAt(cover, dark, 10.07, 6.66, 2.45)

  // ----- Content slides -----
  const slide = (title, cont) => {
    const s = p.addSlide()
    s.background = { color: PAPER }
    s.addShape('rect', { x: 0, y: 0, w: 13.33, h: 0.45, fill: { color: NAVY }, line: { color: NAVY } })
    s.addShape('rect', { x: 0, y: 0.45, w: 13.33, h: 0.08, fill: { color: GOLD }, line: { color: GOLD } })
    logoAt(s, dark, 0.68, 0.06, 1.67)
    box(s, cont ? `${title} (continued)` : title, { x: 0.75, y: 0.78, w: 11.8, h: 0.55, bold: true, fontSize: 28, color: NAVY, ...H })
    rule(s, 0.75, 1.55, 2.6)
    note(s, foot)
    return s
  }
  const BOTTOM = 6.95
  const lines = (text, cpl) => Math.max(1, Math.ceil(String(text).length / cpl))
  // A white card with a gold bar: a label (optional) and text.
  const row = (s, y, label, text) => {
    const h = Math.max(0.62, 0.3 + 0.25 * lines(text, label ? 85 : 120))
    s.addShape('roundRect', { x: 0.78, y, w: 12, h, fill: { color: 'FFFFFF' }, line: { color: EDGE, width: 1 }, rectRadius: 0.05 })
    s.addShape('rect', { x: 0.78, y, w: 0.18, h, fill: { color: GOLD }, line: { color: GOLD } })
    if (label) box(s, label, { x: 1.1, y: y + 0.1, w: 3, h: h - 0.2, bold: true, fontSize: 15, color: NAVY, ...H })
    box(s, text, { x: label ? 4.2 : 1.2, y: y + 0.1, w: label ? 8.3 : 11.2, h: h - 0.2, fontSize: 12.5, color: label ? GREY : NAVY, ...B })
    return h + 0.16
  }

  mergeLists(spec.sections).forEach((sec, idx) => {
    if (sec.course) {
      // Course page: navy, gold bar, introduction, then objectives and outline in cards.
      const c = sec.course
      // Everything goes on one page, with the type shrinking as the text gets longer;
      // only a very long list is split over two pages.
      const fits = (items, size, w, h, pre = 2) => items.reduce((n, it) => n + Math.ceil((String(it).length + pre) / ((w * 72) / (size * 0.48))) * ((size * 1.2) / 72) + 3 / 72, 0) <= h
      const fitSize = (items, w, h, max, min) => {
        for (let f = max; f > min; f -= 0.5) if (fits(items, f, w, h)) return f
        return min
      }
      const hasIntro = Boolean(c.introduction)
      const introSize = hasIntro ? fitSize([c.introduction], 11.8, 1.25, 12.5, 9) : 12
      const listH = 6.95 - (hasIntro ? 3.3 : 1.9) - 0.5
      const parts = fits(c.objectives ?? [], 8, 4.35, listH) && fits(c.outlines ?? [], 8, 6.5, listH) ? 1 : 2
      const objs = chunk(c.objectives ?? [], Math.ceil((c.objectives ?? []).length / parts) || 1)
      const outs = chunk(c.outlines ?? [], Math.ceil((c.outlines ?? []).length / parts) || 1)
      const pages = Math.max(objs.length, outs.length)
      for (let i = 0; i < pages; i++) {
        const s = p.addSlide()
        s.background = { color: NAVY }
        s.addShape('rect', { x: 0, y: 0, w: 0.35, h: 7.5, fill: { color: GOLD }, line: { color: GOLD } })
        box(s, (i ? `${c.title} (continued)` : c.title).toUpperCase(), { x: 0.78, y: 0.55, w: 9.6, h: 0.7, bold: true, fontSize: c.title.length > 38 ? 18 : 24, color: 'FFFFFF', ...H })
        logoAt(s, dark, 10.8, 0.62, 1.9)
        rule(s, 0.82, 1.35, 2.6)
        const meta = [c.category, c.days ? `${c.days} day${c.days === 1 ? '' : 's'}${c.hours ? ` · ${c.hours} hours` : ''}` : ''].filter(Boolean).join('   ·   ')
        if (meta) box(s, meta, { x: 0.82, y: 1.45, w: 11.5, h: 0.3, bold: true, fontSize: 11, color: GOLD, ...H })
        let y = 1.9
        if (i === 0 && c.introduction) {
          box(s, c.introduction, { x: 0.82, y, w: 11.8, h: 1.25, valign: 'top', fontSize: introSize, color: 'FFFFFF', ...B })
          y += 1.4
        }
        const room = 6.95 - y - 0.5
        const size = Math.min(fitSize(objs[i] ?? [], 4.35, room, 11.5, 8), fitSize(outs[i] ?? [], 6.5, room, 11.5, 8))
        const col = (head, items, x, w) => {
          if (!items.length) return
                    s.addShape('roundRect', { x, y, w, h: 6.95 - y, fill: { color: CARD }, line: { color: GOLD, width: 1 }, rectRadius: 0.06 })
          s.addText([{ text: head, options: { bold: true, breakLine: true, fontSize: 14, color: GOLD, fontFace: t.headingFont } }, ...items.map((it) => ({ text: `– ${it}`, options: { fontSize: size, color: 'FFFFFF', breakLine: true } }))], { x: x + 0.2, y: y + 0.12, w: w - 0.4, h: 6.95 - y - 0.24, valign: 'top', margin: 0, paraSpaceAfter: 3, ...B })
        }
        col('Objectives', objs[i] ?? [], 0.82, 4.75)
        col('Outline', outs[i] ?? [], 5.8, 6.9)
        note(s, foot)
      }
      return
    }

    // Trainer bios: up to three per slide, a round photo (or initials) above each.
    if (sec.trainers) {
      chunk(sec.trainers, 3).forEach((group, gi) => {
        const s = slide(sec.heading, gi > 0)
        group.forEach((tr, i) => {
          const x = 1.87 + i * 3.73
          if (tr.photo) s.addImage({ data: tr.photo, x, y: 2.08, w: 1.45, h: 1.45, rounding: true })
          else {
            s.addShape('ellipse', { x, y: 2.08, w: 1.45, h: 1.45, fill: { color: 'E3E8F2' }, line: { color: NAVY, width: 1 } })
            box(s, String(tr.name).split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase(), { x, y: 2.08, w: 1.45, h: 1.45, align: 'center', bold: true, fontSize: 28, color: GREY, ...H })
          }
          box(s, tr.name, { x: x - 0.73, y: 3.7, w: 3, h: 0.35, align: 'center', bold: true, fontSize: 15, color: NAVY, ...H })
          if (tr.role) box(s, tr.role, { x: x - 0.87, y: 4.08, w: 3.3, h: 0.3, align: 'center', bold: true, fontSize: 10.5, color: GOLD, ...B })
          const bio = [['Credentials', tr.credentials], ['Responsibilities', tr.responsibilities], ['Industry context', tr.context]].filter(([, v]) => v)
          if (bio.length) box(s, bio.map(([k, v], j) => ({ text: `${k}: ${v}`, options: { breakLine: j < bio.length - 1 } })), { x: x - 0.91, y: 4.48, w: 3.45, h: 1.9, valign: 'top', fontSize: 9.6, color: GREY, paraSpaceAfter: 4, ...B })
        })
      })
      return
    }

    // Timeline: boxes above a line, a dot per milestone, date and people below.
    if (sec.milestones) {
      chunk(sec.milestones, 5).forEach((group, gi) => {
        const s = slide(sec.heading, gi > 0)
        const pitch = group.length <= 4 ? 2.8 : 2.4
        s.addShape('line', { x: 0.8, y: 3.775, w: 11.8, h: 0, line: { color: 'B4BAC9', width: 2 } })
        group.forEach((m, i) => {
          const x = 0.75 + i * pitch
          const dot = i % 2 ? '1565C0' : GOLD
          s.addShape('ellipse', { x: x + 0.45, y: 3.45, w: 0.65, h: 0.65, fill: { color: dot }, line: { color: dot, width: 1 } })
          s.addShape('roundRect', { x, y: 2.25, w: 1.55, h: 1.0, fill: { color: 'FFFFFF' }, line: { color: EDGE, width: 1 }, rectRadius: 0.05 })
          box(s, m.label, { x: x + 0.1, y: 2.35, w: 1.35, h: 0.8, align: 'center', bold: true, fontSize: m.label.length > 22 ? 10 : 12, color: NAVY, ...H })
          box(s, [m.date, m.who].filter(Boolean).join(' | '), { x: x - 0.1, y: 4.2, w: 1.75, h: 0.55, valign: 'top', align: 'center', fontSize: 9, color: GREY, ...B })
        })
        box(s, sec.note || 'Dates are proposed and subject to final confirmation.', { x: 0.85, y: 5.35, w: 12, h: 0.38, italic: true, fontSize: 11.5, color: GREY, ...B })
      })
      return
    }

    // A pricing section (a table with money columns) gets the template's pricing layout.
    if (sec.table?.money && sec.table.rows.length && sec.table.head.length === 2) {
      const s = slide(sec.heading)
      const [first, ...rest] = rowsOf(sec.table)
      s.addShape('roundRect', { x: 0.78, y: 2.0, w: 6.3, h: 4.3, fill: { color: 'FFFFFF' }, line: { color: NAVY, width: 1 }, rectRadius: 0.05 })
      box(s, sec.table.head[1] === 'Amount' ? 'Investment' : sec.table.head[1], { x: 1.1, y: 2.25, w: 5.6, h: 0.35, bold: true, fontSize: 16, color: NAVY, ...H })
      box(s, first[1], { x: 1.1, y: 2.75, w: 5.6, h: 0.9, bold: true, fontSize: 36, color: GOLD, ...H })
      box(s, first[0], { x: 1.1, y: 3.7, w: 5.6, h: 0.5, fontSize: 12.5, color: GREY, ...B })
      rest.slice(0, 5).forEach((r, i) => {
        box(s, r[0], { x: 1.1, y: 4.35 + i * 0.35, w: 3.4, h: 0.3, fontSize: 12.5, color: GREY, ...B })
        box(s, r[1], { x: 4.4, y: 4.35 + i * 0.35, w: 2.3, h: 0.3, align: 'right', bold: true, fontSize: 13, color: NAVY, ...H })
      })
      if (sec.paragraphs?.length) {
        s.addShape('roundRect', { x: 7.4, y: 2.0, w: 5.35, h: 4.3, fill: { color: DEEP }, line: { color: NAVY, width: 1 }, rectRadius: 0.05 })
        box(s, 'Commercial Assumptions', { x: 7.7, y: 2.25, w: 4.8, h: 0.35, bold: true, fontSize: 16, color: GOLD, ...H })
        box(s, sec.paragraphs.map((x, i) => ({ text: x, options: { breakLine: i < sec.paragraphs.length - 1 } })), { x: 7.7, y: 2.8, w: 4.8, h: 3.2, valign: 'top', fontSize: 13, color: 'FFFFFF', paraSpaceAfter: 8, ...B })
      }
      return
    }

    let s = slide(sec.heading)
    let y = 2.05
    const need = (h) => {
      if (y + h <= BOTTOM) return
      s = slide(sec.heading, true)
      y = 2.05
    }
    // Opening slide: the text on the left and a "why us" card on the right.
    const paras = sec.paragraphs ?? []
    if (idx === 0 && paras.length && t.highlights?.length && !sec.bullets?.length && !sec.table) {
      box(s, paras.map((x, i) => ({ text: x, options: { breakLine: i < paras.length - 1 } })), { x: 0.75, y: 2.0, w: 6.3, h: 3.2, valign: 'top', fontSize: 15, color: NAVY, paraSpaceAfter: 12, ...B })
      s.addShape('roundRect', { x: 7.4, y: 2.0, w: 5.15, h: 3.2, fill: { color: 'FFFFFF' }, line: { color: EDGE, width: 1 }, rectRadius: 0.05 })
      box(s, `Why ${t.whyName || t.brand}`, { x: 7.75, y: 2.23, w: 4.6, h: 0.35, bold: true, fontSize: 16, color: NAVY, ...H })
      box(s, t.highlights.map((x, i) => ({ text: x, options: { breakLine: i < t.highlights.length - 1 } })), { x: 7.75, y: 2.7, w: 4.7, h: 2.2, fontSize: 14, color: GREY, paraSpaceAfter: 6, ...B })
      return
    }
    for (const para of paras) {
      const h = 0.3 * lines(para, 105) + 0.2
      need(h)
      box(s, para, { x: 0.75, y, w: 11.8, h, valign: 'top', fontSize: 15, color: NAVY, ...B })
      y += h + 0.15
    }
    for (const b of sec.bullets ?? []) {
      const h = Math.max(0.62, 0.3 + 0.25 * lines(b, 120))
      need(h)
      y += row(s, y, '', b)
    }
    if (sec.table) {
      if (sec.table.head.length === 2) {
        for (const [k, v] of rowsOf(sec.table)) {
          need(Math.max(0.62, 0.3 + 0.25 * lines(v, 85)))
          y += row(s, y, k, v)
        }
      } else {
        const wide = sec.table.head.length > 4
        const head = sec.table.head.map((h) => ({ text: h, options: { bold: true, color: 'FFFFFF', fill: { color: NAVY }, fontFace: t.headingFont } }))
        const body = rowsOf(sec.table).slice(0, 12).map((r, i) => r.map((c) => ({ text: c, options: { fill: { color: i % 2 ? PAPER : 'FFFFFF' }, color: NAVY, fontFace: t.bodyFont } })))
        s.addTable([head, ...body], { x: 0.78, y, w: 12, fontSize: wide ? 11 : 13, border: { type: 'solid', color: EDGE, pt: 0.5 }, margin: 0.08 })
      }
    }
  })

  // ----- Closing slide -----
  const end = p.addSlide()
  end.background = { color: NAVY }
  end.addShape('rect', { x: 0, y: 0, w: 13.33, h: 7.5, fill: { color: DEEP, transparency: 68 }, line: { type: 'none' } })
  logoAt(end, dark, 5.67, 1.0, 2.12)
  const addr = t.address?.length ? t.address : [t.footer]
  box(end, addr.map((x, i) => ({ text: x, options: { breakLine: i < addr.length - 1 } })), { x: 4.0, y: 2.4, w: 5.7, h: 2.0, align: 'center', fontSize: 13, color: 'FFFFFF', ...B })
  const nextSec = spec.sections.find((x) => /next steps/i.test(x.heading) && x.bullets?.length)
  const steps = (nextSec?.bullets ?? ['Confirm the scope and participant list', 'Confirm preferred dates', 'Approve the commercial terms and start date']).slice(0, 4)
  box(end, client ? `Next Steps for ${client}` : 'Next Steps', { x: 4.2, y: 5.15, w: 5.3, h: 0.3, align: 'center', bold: true, fontSize: 14, color: GOLD, ...H })
  box(end, steps.map((x, i) => ({ text: `${i + 1}) ${x}`, options: { breakLine: i < steps.length - 1 } })), { x: 3.1, y: 5.45, w: 7.2, h: 1.05, align: 'center', fontSize: 11.8, color: 'FFFFFF', ...B })
  return p.write({ outputType: 'blob' })
}

// Sections that carry a catalogue course are shown as plain sections in the other formats.
const flatten = (spec) => ({
  ...spec,
  sections: spec.sections.flatMap((sec) =>
    sec.trainers
      ? [{ heading: sec.heading, table: { head: ['Trainer', 'Role', 'Credentials', 'Responsibilities'], rows: sec.trainers.map((x) => [x.name, x.role ?? '', x.credentials ?? '', x.responsibilities ?? '']) } }]
      : sec.milestones
        ? [{ heading: sec.heading, table: { head: ['Milestone', 'Date', 'With'], rows: sec.milestones.map((x) => [x.label, x.date ?? '', x.who ?? '']) } }]
        : sec.course
      ? [
          { heading: sec.course.title, paragraphs: [sec.course.introduction].filter(Boolean) },
          ...(sec.course.objectives?.length ? [{ heading: 'Objectives', bullets: sec.course.objectives }] : []),
          ...(sec.course.outlines?.length ? [{ heading: 'Course outline', bullets: sec.course.outlines }] : []),
        ]
      : [sec],
  ),
})

// ---------- Excel ----------
async function toXlsx(spec, t) {
  const { default: ExcelJS } = await import('exceljs')
  const wb = new ExcelJS.Workbook()
  wb.creator = t.brand
  const head = (row) => {
    row.font = { bold: true, color: { argb: 'FFFFFFFF' }, name: t.bodyFont }
    row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${t.hex.primary}` } }
    row.alignment = { vertical: 'middle' }
    row.height = 22
  }
  const cover = wb.addWorksheet('Overview', { views: [{ showGridLines: false }] })
  cover.columns = [{ width: 24 }, { width: 60 }]
  cover.mergeCells('A1:B1')
  cover.getCell('A1').value = spec.title
  cover.getCell('A1').font = { bold: true, size: 18, color: { argb: 'FFFFFFFF' }, name: t.headingFont }
  cover.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${t.hex.primary}` } }
  cover.getRow(1).height = 40
  if (t.logos.dark) {
    const id = wb.addImage({ base64: t.logos.dark.data, extension: t.logos.dark.type === 'jpg' ? 'jpeg' : 'png' })
    cover.addImage(id, { tl: { col: 1.7, row: 0.17 }, ext: { width: 120, height: 120 / t.logos.dark.ratio } })
  }
  cover.mergeCells('A2:B2')
  cover.getCell('A2').value = spec.subtitle ?? ''
  cover.getCell('A2').font = { size: 12, color: { argb: `FF${t.hex.accent}` }, name: t.bodyFont }
  cover.getRow(2).border = { bottom: { style: 'thick', color: { argb: `FF${t.hex.accent}` } } }
  let r = 4
  for (const [k, v] of spec.meta ?? []) {
    cover.getCell(r, 1).value = k
    cover.getCell(r, 1).font = { bold: true, color: { argb: `FF${t.hex.muted}` }, name: t.bodyFont }
    cover.getCell(r, 2).value = String(v)
    cover.getCell(r, 2).font = { name: t.bodyFont }
    r++
  }
  cover.getCell(r + 1, 1).value = t.footer
  cover.getCell(r + 1, 1).font = { italic: true, color: { argb: `FF${t.hex.muted}` }, name: t.bodyFont }

  for (const sec of spec.sections) {
    const name = sec.heading.replace(/[\\/?*[\]:]/g, ' ').slice(0, 28) || 'Sheet'
    const ws = wb.addWorksheet(wb.getWorksheet(name) ? `${name.slice(0, 25)} 2` : name, { views: [{ state: 'frozen', ySplit: sec.table ? 2 : 0, showGridLines: false }] })
    ws.addRow([sec.heading]).font = { bold: true, size: 14, color: { argb: `FF${t.hex.primary}` }, name: t.headingFont }
    if (sec.table) {
      head(ws.addRow(sec.table.head))
      for (const row of sec.table.rows) {
        const x = ws.addRow(row)
        x.font = { name: t.bodyFont, color: { argb: `FF${t.hex.ink}` } }
        sec.table.money?.forEach((c) => {
          x.getCell(c + 1).numFmt = '#,##0.00'
        })
      }
      sec.table.head.forEach((h, i) => {
        ws.getColumn(i + 1).width = Math.min(46, Math.max(14, String(h).length + 6, ...sec.table.rows.map((rw) => String(rw[i] ?? '').length + 3)))
      })
      ws.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: sec.table.head.length } }
    }
    for (const p of sec.paragraphs ?? []) ws.addRow([p])
    for (const b of sec.bullets ?? []) ws.addRow([`• ${b}`])
  }
  const buf = await wb.xlsx.writeBuffer()
  return new Blob([buf], { type: MIME.xlsx })
}

// Older versions pasted the boss's remarks into the document as a "Revisions requested" section. Never print those.
const withoutRemarks = (spec) => ({ ...spec, sections: spec.sections.filter((x) => !/^revisions requested$/i.test(x.heading)) })

// Trainer photos saved as web addresses become picture data, so they can go inside the file.
async function inlinePhotos(spec) {
  const sections = await Promise.all(
    spec.sections.map(async (sec) => {
      if (!sec.trainers) return sec
      const trainers = await Promise.all(
        sec.trainers.map(async (tr) => {
          if (!tr.photo || String(tr.photo).startsWith('data:')) return tr
          try {
            const blob = await (await fetch(tr.photo)).blob()
            const data = await new Promise((resolve, reject) => {
              const fr = new FileReader()
              fr.onload = () => resolve(fr.result)
              fr.onerror = reject
              fr.readAsDataURL(blob)
            })
            return { ...tr, photo: data }
          } catch {
            return { ...tr, photo: '' }
          }
        }),
      )
      return { ...sec, trainers }
    }),
  )
  return { ...spec, sections }
}

export async function renderDocument(rawSpec, format, kind, template) {
  // Markdown is plain text: no layout and no fonts, so internal documents stay small and readable by agents.
  // A Markdown template (a .md file bound to this kind) is filled when there is one.
  if (format === 'md') {
    const filled = await renderFromTemplate(withoutRemarks(rawSpec), 'md', kind, template)
    return filled ?? new Blob([toMarkdown(withoutRemarks(rawSpec), fmtMetric)], { type: MIME.md })
  }
  const templated = await renderFromTemplate(format === 'pptx' ? await inlinePhotos(withoutRemarks(rawSpec)) : withoutRemarks(rawSpec), format, kind, template)
  if (templated) return templated
  const spec = await inlinePhotos(withoutRemarks(rawSpec))
  const t = docTheme()
  t.logos = await docLogos()
  const blob = await { pdf: toPdf, docx: toDocx, pptx: toPptx, xlsx: toXlsx }[format](format === 'pptx' ? spec : flatten(spec), t)
  return blob.type === MIME[format] ? blob : new Blob([blob], { type: MIME[format] })
}
