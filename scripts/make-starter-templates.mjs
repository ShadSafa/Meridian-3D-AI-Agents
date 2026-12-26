// Writes the starter document templates: a Word, Excel, PowerPoint or Markdown file for every document type of the pack that
// is made in that format, with {{fields}} in place. They are copied into the server's templates folder (once) so the
// company can edit the wording and design. Run: node scripts/make-starter-templates.mjs
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { AlignmentType, BorderStyle, Document, Footer, HeadingLevel, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from 'docx'
import ExcelJS from 'exceljs'
import Pptx from 'pptxgenjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const pack = JSON.parse(fs.readFileSync(path.join(root, 'src/packs/standards.json'), 'utf8'))
const out = path.join(root, 'server/starter-templates')
fs.rmSync(out, { recursive: true, force: true })
fs.mkdirSync(out, { recursive: true })

const slug = (s) => String(s ?? '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
const tok = (s) => String(s ?? '').replace(/\{(\w+)\}/g, '{{$1}}')
const META = [['Client', '{{company}}'], ['Reference', '{{reference}}'], ['Prepared by', '{{prepared_by}}'], ['Stage', '{{stage}}'], ['Date', '{{date}}']]
// What goes in a section's body: the fixed wording itself, or a token the app fills with the AI's text.
const body = (sec) => (sec.fixed ? tok(sec.fallback) : `{{section:${slug(sec.heading)}}}`)

const border = { style: BorderStyle.SINGLE, size: 4, color: 'BBBBBB' }
const borders = { top: border, bottom: border, left: border, right: border }
const cell = (text, bold) => new TableCell({ borders, width: { size: 100, type: WidthType.AUTO }, children: [new Paragraph({ children: [new TextRun({ text: tok(text), bold })] })] })
const table = (t) => new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [new TableRow({ tableHeader: true, children: t.head.map((h) => cell(h, true)) }), ...t.rows.map((r) => new TableRow({ children: r.map((c) => cell(c, false)) }))] })

async function word(id, t) {
  const kids = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun('{{title}}')] }),
    new Paragraph({ children: [new TextRun({ text: '{{subtitle}}', color: '666666' })], spacing: { after: 200 } }),
    ...META.map(([k, v]) => new Paragraph({ children: [new TextRun(`${k}: ${v}`)] })),
  ]
  for (const sec of t.sections) {
    kids.push(new Paragraph({ heading: HeadingLevel.HEADING_2, spacing: { before: 240 }, children: [new TextRun(sec.heading)] }))
    kids.push(new Paragraph({ children: [new TextRun(body(sec))], spacing: { after: 120 } }))
    if (sec.table) kids.push(table(sec.table), new Paragraph({ children: [] }))
  }
  const doc = new Document({
    creator: 'Meridian HQ',
    title: t.title,
    styles: { default: { document: { run: { font: 'Calibri', size: 22 } } } },
    sections: [{ properties: {}, footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: '{{brand}}', color: '888888', size: 18 })] })] }) }, children: kids }],
  })
  fs.writeFileSync(path.join(out, `${id}.docx`), await Packer.toBuffer(doc))
}

async function excel(id, t) {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Document')
  ws.columns = [{ width: 34 }, { width: 24 }, { width: 24 }, { width: 24 }, { width: 24 }, { width: 24 }]
  ws.addRow(['{{title}}']).font = { bold: true, size: 16 }
  ws.addRow(['{{subtitle}}']).font = { color: { argb: 'FF666666' } }
  ws.addRow([])
  for (const [k, v] of META) {
    const r = ws.addRow([k, v])
    r.getCell(1).font = { bold: true }
  }
  for (const sec of t.sections) {
    ws.addRow([])
    ws.addRow([sec.heading]).font = { bold: true, size: 12 }
    ws.addRow([body(sec)])
    if (sec.table) {
      const head = ws.addRow(sec.table.head.map(tok))
      head.font = { bold: true }
      head.eachCell((c) => {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFEFEF' } }
      })
      for (const row of sec.table.rows) ws.addRow(row.map(tok))
    }
  }
  fs.writeFileSync(path.join(out, `${id}.xlsx`), Buffer.from(await wb.xlsx.writeBuffer()))
}

function markdown(id, t) {
  const lines = ['# {{title}}', '', '{{subtitle}}', '', ...META.map(([k, v]) => `- ${k}: ${v}`), '']
  for (const sec of t.sections) {
    lines.push(`## ${sec.heading}`, '', body(sec), '')
    if (sec.table) {
      lines.push(`| ${sec.table.head.map(tok).join(' | ')} |`, `| ${sec.table.head.map(() => '---').join(' | ')} |`)
      for (const r of sec.table.rows) lines.push(`| ${r.map(tok).join(' | ')} |`)
      lines.push('')
    }
  }
  fs.writeFileSync(path.join(out, `${id}.md`), `${lines.join('\n').trim()}\n`)
}

// PowerPoint: a title slide, one slide that the app repeats for every section ({{section_title}} and {{section_text}}),
// and a closing slide. Used for the proposal deck and the other decks the pack makes.
async function deck(id) {
  const p = new Pptx()
  p.layout = 'LAYOUT_WIDE'
  p.title = id
  const dark = '1F2540'
  const gold = 'C9A24B'
  const t = p.addSlide()
  t.background = { color: dark }
  t.addShape(p.ShapeType.rect, { x: 0.6, y: 2.2, w: 0.12, h: 2.2, fill: { color: gold } })
  t.addText('{{title}}', { x: 1.0, y: 2.1, w: 11, h: 1.4, fontSize: 40, bold: true, color: 'FFFFFF', fontFace: 'Calibri' })
  t.addText('{{subtitle}}', { x: 1.0, y: 3.45, w: 11, h: 0.6, fontSize: 20, color: 'D8DBEA', fontFace: 'Calibri' })
  t.addText('Prepared for {{company}}', { x: 1.0, y: 4.1, w: 11, h: 0.5, fontSize: 16, color: gold, fontFace: 'Calibri' })
  t.addText('{{prepared_by}}  |  {{date}}  |  {{reference}}', { x: 1.0, y: 6.5, w: 11, h: 0.4, fontSize: 12, color: 'AEB3CC', fontFace: 'Calibri' })
  const c = p.addSlide()
  c.background = { color: 'FFFFFF' }
  c.addShape(p.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 1.2, fill: { color: dark } })
  c.addShape(p.ShapeType.rect, { x: 0, y: 1.2, w: 13.33, h: 0.06, fill: { color: gold } })
  c.addText('{{section_title}}', { x: 0.6, y: 0.2, w: 12, h: 0.8, fontSize: 30, bold: true, color: 'FFFFFF', fontFace: 'Calibri' })
  c.addText('{{section_text}}', { x: 0.7, y: 1.6, w: 11.9, h: 4.9, fontSize: 18, color: '222222', valign: 'top', fontFace: 'Calibri' })
  c.addText('{{company}}  |  {{reference}}', { x: 0.6, y: 6.95, w: 12, h: 0.35, fontSize: 10, color: '888888', fontFace: 'Calibri' })
  const e = p.addSlide()
  e.background = { color: dark }
  e.addText('Thank you', { x: 1.0, y: 2.6, w: 11, h: 1.0, fontSize: 40, bold: true, color: 'FFFFFF', fontFace: 'Calibri' })
  e.addText('{{prepared_by}}', { x: 1.0, y: 3.7, w: 11, h: 0.5, fontSize: 18, color: gold, fontFace: 'Calibri' })
  fs.writeFileSync(path.join(out, `${id}.pptx`), Buffer.from(await p.write({ outputType: 'nodebuffer' })))
}

let n = 0
for (const id of ['proposal', 'briefProposal']) (await deck(id), n++)
for (const [id, t] of Object.entries(pack.docTemplates)) {
  const formats = t.formats ?? ['docx', 'pdf']
  if (formats.includes('docx')) (await word(id, t), n++)
  if (formats.includes('xlsx')) (await excel(id, t), n++)
  if (formats.includes('md')) (markdown(id, t), n++)
  if (formats.includes('pptx')) (await deck(id), n++)
}
console.log(`Wrote ${n} starter templates to ${path.relative(root, out)}`)
