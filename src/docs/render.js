import { fmtMetric } from '../lib/stats'
import { MIME } from './content'
import { docLogos, docTheme } from './theme'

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
  const W = 210
  const M = 18
  const maxW = W - M * 2
  let y = 0
  let page = 1
  const set = (hex) => doc.setTextColor(...rgb(hex))
  const fill = (hex) => doc.setFillColor(...rgb(hex))
  const footer = () => {
    doc.setFont('helvetica', 'normal').setFontSize(8)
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
  doc.setFont('helvetica', 'bold').setFontSize(22)
  set('FFFFFF')
  const title = doc.splitTextToSize(spec.title, maxW)
  doc.text(title.slice(0, 3), M, 24)
  doc.setFont('helvetica', 'normal').setFontSize(11)
  set(t.hex.accent)
  if (spec.subtitle) doc.text(spec.subtitle, M, 24 + Math.min(title.length, 3) * 9 + 2)
  y = 66

  if (spec.meta?.length) {
    doc.setFontSize(9.5)
    for (const [k, v] of spec.meta) {
      room(6)
      doc.setFont('helvetica', 'bold')
      set(t.hex.muted)
      doc.text(String(k), M, y)
      doc.setFont('helvetica', 'normal')
      set(t.hex.ink)
      doc.text(doc.splitTextToSize(String(v), maxW - 34)[0], M + 34, y)
      y += 5.5
    }
    y += 6
  }

  for (const sec of spec.sections) {
    room(22)
    doc.setFont('helvetica', 'bold').setFontSize(14)
    set(t.hex.primary)
    doc.text(sec.heading, M, y)
    fill(t.hex.accent)
    doc.rect(M, y + 2, 14, 1, 'F')
    y += 10
    doc.setFont('helvetica', 'normal').setFontSize(10.5)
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
        doc.setFont('helvetica', header ? 'bold' : 'normal')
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
        spacing: { before: 320, after: 120 },
        border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: t.hex.accent, space: 2 } },
        children: [new TextRun({ text: sec.heading, font: t.headingFont, bold: true, size: 30, color: t.hex.primary })],
      }),
    )
    for (const p of sec.paragraphs ?? []) children.push(new Paragraph({ spacing: { after: 120 }, children: [run(p)] }))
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
async function toPptx(spec, t) {
  const { default: Pptx } = await import('pptxgenjs')
  const p = new Pptx()
  p.layout = 'LAYOUT_WIDE' // 13.33 x 7.5 in
  p.author = t.brand
  p.title = spec.title
  const H = { fontFace: t.headingFont, bold: true }
  const B = { fontFace: t.bodyFont, color: t.hex.ink }

  const mark = (slide, dark) => {
    const lg = dark ? null : t.logos.light // dark slides already carry the logo at the top
    if (lg) slide.addImage({ data: lg.data, x: 13.33 - 0.6 - 1.5, y: 6.95, w: 1.5, h: 1.5 / lg.ratio })
    slide.addText(t.footer.split('·')[0].trim().toUpperCase(), { x: 0.6, y: 6.95, w: 6, h: 0.3, fontFace: t.headingFont, bold: true, fontSize: 10, charSpacing: 3, color: dark ? 'FFFFFF' : t.hex.primary })
  }

  const cover = p.addSlide()
  cover.background = { color: t.hex.primary }
  cover.addShape('rect', { x: 0.6, y: 3.55, w: 1.4, h: 0.07, fill: { color: t.hex.accent }, line: { color: t.hex.accent } })
  cover.addText(spec.title, { x: 0.6, y: 1.5, w: 11.5, h: 2, valign: 'bottom', fontSize: 38, color: 'FFFFFF', ...H })
  cover.addText(spec.subtitle ?? '', { x: 0.6, y: 3.8, w: 11.5, h: 0.5, fontSize: 18, color: t.hex.accent, fontFace: t.bodyFont })
  const sub = (spec.meta ?? []).map(([k, v]) => `${k}: ${v}`).slice(0, 3).join('   ·   ')
  if (sub) cover.addText(sub, { x: 0.6, y: 4.5, w: 11.5, h: 0.8, fontSize: 12, color: 'D8DCE6', fontFace: t.bodyFont, valign: 'top' })
  if (t.logos.dark) cover.addImage({ data: t.logos.dark.data, x: 0.6, y: 0.5, w: 3, h: 3 / t.logos.dark.ratio })
  mark(cover, true)

  for (const sec of spec.sections) {
    const s = p.addSlide()
    s.background = { color: 'FFFFFF' }
    s.addShape('rect', { x: 0, y: 0, w: 13.33, h: 1.25, fill: { color: t.hex.primary }, line: { color: t.hex.primary } })
    s.addShape('rect', { x: 0, y: 1.25, w: 13.33, h: 0.06, fill: { color: t.hex.accent }, line: { color: t.hex.accent } })
    s.addText(sec.heading, { x: 0.6, y: 0.2, w: t.logos.dark ? 9.2 : 12, h: 0.85, fontSize: 28, color: 'FFFFFF', valign: 'middle', ...H })
    let y = 1.7
    for (const para of sec.paragraphs ?? []) {
      s.addText(para, { x: 0.6, y, w: 12.1, h: 1.4, fontSize: 17, valign: 'top', ...B })
      y += 1.5
    }
    if (sec.bullets?.length) {
      s.addText(sec.bullets.map((b) => ({ text: b, options: { bullet: { code: '25A0', color: t.hex.accent }, breakLine: true } })), { x: 0.6, y, w: 12.1, h: Math.min(4.8, 0.62 * sec.bullets.length + 0.4), fontSize: 18, paraSpaceAfter: 10, valign: 'top', ...B })
      y += Math.min(4.8, 0.62 * sec.bullets.length + 0.4)
    }
    if (sec.table) {
      const wide = sec.table.head.length > 4
      const head = sec.table.head.map((h) => ({ text: h, options: { bold: true, color: 'FFFFFF', fill: { color: t.hex.primary }, fontFace: t.headingFont } }))
      const rows = rowsOf(sec.table).slice(0, 12).map((r, i) => r.map((c) => ({ text: c, options: { fill: { color: i % 2 ? 'FFFFFF' : t.hex.paper }, color: t.hex.ink, fontFace: t.bodyFont } })))
      s.addTable([head, ...rows], { x: 0.6, y, w: 12.1, fontSize: wide ? 11 : 15, border: { type: 'solid', color: 'E2E5EC', pt: 0.5 }, colW: sec.table.head.length === 2 ? [4.2, 7.9] : undefined, margin: 0.08 })
    }
    if (t.logos.dark) s.addImage({ data: t.logos.dark.data, x: 13.33 - 0.6 - 2.2, y: (1.25 - 2.2 / t.logos.dark.ratio) / 2, w: 2.2, h: 2.2 / t.logos.dark.ratio })
    mark(s, false)
  }

  const end = p.addSlide()
  end.background = { color: t.hex.primary }
  end.addText('Thank you', { x: 0.6, y: 2.4, w: 12, h: 1.2, fontSize: 44, color: 'FFFFFF', ...H })
  end.addShape('rect', { x: 0.6, y: 3.7, w: 1.4, h: 0.07, fill: { color: t.hex.accent }, line: { color: t.hex.accent } })
  end.addText(t.footer, { x: 0.6, y: 4, w: 12, h: 0.5, fontSize: 18, color: t.hex.accent, fontFace: t.bodyFont })
  if (t.logos.dark) end.addImage({ data: t.logos.dark.data, x: 0.6, y: 0.5, w: 3, h: 3 / t.logos.dark.ratio })
  mark(end, true)
  return p.write({ outputType: 'blob' })
}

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

export async function renderDocument(spec, format) {
  const t = docTheme()
  t.logos = await docLogos()
  const blob = await { pdf: toPdf, docx: toDocx, pptx: toPptx, xlsx: toXlsx }[format](spec, t)
  return blob.type === MIME[format] ? blob : new Blob([blob], { type: MIME[format] })
}
