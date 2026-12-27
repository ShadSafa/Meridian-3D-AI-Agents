// Writes the starter document templates: a Word, Excel or Markdown file for every document type of the pack that
// is made in that format, with {{fields}} in place. They are copied into the server's templates folder (once) so the
// company can edit the wording and design. Run: node scripts/make-starter-templates.mjs
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { AlignmentType, BorderStyle, Document, Footer, HeadingLevel, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from 'docx'
import ExcelJS from 'exceljs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const pack = JSON.parse(fs.readFileSync(path.join(root, 'src/packs/standards.json'), 'utf8'))
// Attendance sheets: the name and organisation columns hold the attendees' tokens.
for (const t of Object.values(pack.docTemplates)) {
  if (t.fillNames === undefined) continue
  for (const sec of t.sections) {
    if (sec.table) sec.table.rows = sec.table.rows.map((r, i) => r.map((c, j) => (j === t.fillNames ? `{{participant_${i + 1}}}` : j === t.fillNames + 1 ? '{{company}}' : c)))
  }
}
const out = path.join(root, 'server/starter-templates')
fs.mkdirSync(out, { recursive: true })
for (const f of fs.readdirSync(out)) if (!f.endsWith('.pptx')) fs.rmSync(path.join(out, f)) // the decks are kept

const slug = (s) => String(s ?? '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
const tok = (s) => String(s ?? '').replace(/\{(\w+)\}/g, '{{$1}}')
const META = [['Client', '{{company}}'], ['Reference', '{{reference}}'], ['Prepared by', '{{prepared_by}}'], ['Stage', '{{stage}}'], ['Date', '{{date}}']]
// What goes in a section's body: the fixed wording itself, or a token the app fills with the AI's text.
const body = (sec) => (sec.fixed ? tok(sec.fallback) : `{{section:${slug(sec.heading)}}}`)

const border = { style: BorderStyle.SINGLE, size: 4, color: 'BBBBBB' }
const borders = { top: border, bottom: border, left: border, right: border }
const cell = (text, bold) => new TableCell({ borders, width: { size: 100, type: WidthType.AUTO }, children: [new Paragraph({ children: [new TextRun({ text: tok(text), bold })] })] })
// Tables are filled from the document itself ({{table:slug}}), except where the template's own rows carry tokens.
const live = (t) => t.perAttendee === undefined && t.fillNames === undefined
const tableOf = (t) => new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [new TableRow({ tableHeader: true, children: t.head.map((h) => cell(h, true)) }), ...t.rows.map((r) => new TableRow({ children: r.map((c) => cell(c, false)) }))] })

async function word(id, t) {
  const kids = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun('{{title}}')] }),
    new Paragraph({ children: [new TextRun({ text: '{{subtitle}}', color: '666666' })], spacing: { after: 200 } }),
    ...META.map(([k, v]) => new Paragraph({ children: [new TextRun(`${k}: ${v}`)] })),
  ]
  for (const sec of t.sections) {
    kids.push(new Paragraph({ heading: HeadingLevel.HEADING_2, spacing: { before: 240 }, children: [new TextRun(sec.heading)] }))
    kids.push(new Paragraph({ children: [new TextRun(body(sec))], spacing: { after: 120 } }))
    if (sec.table) kids.push(...(live(t) ? [new Paragraph({ children: [new TextRun(`{{table:${slug(sec.heading)}}}`)] })] : [tableOf(sec.table), new Paragraph({ children: [] })]))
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
      const cols = sec.table.head.length
      const head = ws.addRow(live(t) ? sec.table.head.map((_, c) => `{{table:${slug(sec.heading)}:0:${c + 1}}}`) : sec.table.head.map(tok))
      head.font = { bold: true }
      head.eachCell((c) => {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFEFEF' } }
      })
      if (live(t)) for (let r = 1; r <= Math.max(sec.table.rows.length, 30); r++) ws.addRow(Array.from({ length: cols }, (_, c) => `{{table:${slug(sec.heading)}:${r}:${c + 1}}}`))
      else for (const row of sec.table.rows) ws.addRow(row.map(tok))
    }
  }
  fs.writeFileSync(path.join(out, `${id}.xlsx`), Buffer.from(await wb.xlsx.writeBuffer()))
}

function markdown(id, t) {
  const lines = ['# {{title}}', '', '{{subtitle}}', '', ...META.map(([k, v]) => `- ${k}: ${v}`), '']
  for (const sec of t.sections) {
    lines.push(`## ${sec.heading}`, '', body(sec), '')
    if (sec.table) {
      if (live(t)) lines.push(`{{table:${slug(sec.heading)}}}`)
      else {
        lines.push(`| ${sec.table.head.map(tok).join(' | ')} |`, `| ${sec.table.head.map(() => '---').join(' | ')} |`)
        for (const r of sec.table.rows) lines.push(`| ${r.map(tok).join(' | ')} |`)
      }
      lines.push('')
    }
  }
  fs.writeFileSync(path.join(out, `${id}.md`), `${lines.join('\n').trim()}\n`)
}

// PowerPoint decks (proposal.pptx, briefProposal.pptx, exec-summary.pptx, champion-one-pager.pptx) are not made here: they are
// cut down from a real generated proposal so they keep the company's own design (cover, header bar with logo, content slide, closing).

let n = 0
for (const [id, t] of Object.entries(pack.docTemplates)) {
  const formats = t.formats ?? ['docx', 'pdf']
  if (formats.includes('docx')) (await word(id, t), n++)
  if (formats.includes('xlsx')) (await excel(id, t), n++)
  if (formats.includes('md')) (markdown(id, t), n++)
}
console.log(`Wrote ${n} starter templates to ${path.relative(root, out)}`)
