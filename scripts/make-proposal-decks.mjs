// Writes the PowerPoint starter decks (proposal, proposal from a brief, executive summary, champion one-pager) with the
// Standards proposal design: split cover, header bar with the logo, gold-bar cards, course page, trainer profiles,
// timeline, fees card, table, closing slide. Every kind of slide holds {{tokens}} that src/docs/fromTemplate.js fills;
// shapes named card-N, trainer-N, ms-N are taken out when a section has fewer items.
// Run: node scripts/make-proposal-decks.mjs
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import JSZip from 'jszip'
import Pptx from 'pptxgenjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const out = path.join(root, 'server/starter-templates')
const theme = JSON.parse(fs.readFileSync(path.join(root, 'examples/standards/client.config.json'), 'utf8')).docTheme
const logo = 'data:image/png;base64,' + fs.readFileSync(path.join(root, 'scripts/assets/standards-logo-light.png')).toString('base64')
const RATIO = 908 / 168
const BLANK = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='

const NAVY = theme.primary.slice(1)
const GOLD = theme.accent.slice(1)
const PAPER = theme.paper.slice(1)
const GREY = theme.muted.slice(1)
const DEEP = '002060'
const CARD = '2A2A57'
const EDGE = 'D7DBE6'
const H = { fontFace: theme.headingFont }
const B = { fontFace: theme.bodyFont }
const FOOT = 'Prepared for {{company}} - for client presentation'

async function build() {
  const p = new Pptx()
  p.layout = 'LAYOUT_WIDE'
  p.author = theme.company
  p.title = '{{title}}'
  const box = (s, text, o) => s.addText(text, { margin: 0, valign: 'middle', ...o })
  const rule = (s, x, y, w) => s.addShape('line', { x, y, w, h: 0, line: { color: GOLD, width: 1 } })
  const logoAt = (s, x, y, w) => s.addImage({ data: logo, x, y, w, h: w / RATIO })
  const note = (s, text) => box(s, text, { x: 0.75, y: 7.1, w: 12, h: 0.2, align: 'right', italic: true, fontSize: 9, color: GREY, ...B })

  // ----- Cover -----
  const cover = p.addSlide()
  cover.background = { color: PAPER }
  cover.addShape('rect', { x: 6.3, y: 0, w: 7.03, h: 7.5, fill: { color: NAVY }, line: { color: NAVY } })
  cover.addShape('rect', { x: 6.3, y: 0, w: 7.03, h: 7.5, fill: { color: DEEP, transparency: 55 }, line: { type: 'none' } })
  box(cover, '{{year}}', { x: 0.65, y: 0.9, w: 3.5, h: 1.05, bold: true, fontSize: 60, color: GOLD, ...H })
  box(cover, theme.badge, { x: 0.7, y: 2.15, w: 4.8, h: 0.3, bold: true, fontSize: 10, color: GOLD, ...H })
  box(cover, '{{title}}', { x: 0.68, y: 2.5, w: 5.25, h: 1.3, bold: true, fontSize: 28, color: NAVY, fit: 'shrink', ...H })
  box(cover, [{ text: 'Prepared for {{company}}', options: { breakLine: true } }, { text: 'Date: {{date}}', options: {} }], { x: 0.7, y: 3.95, w: 5.3, h: 0.7, fontSize: 13, color: GREY, ...B })
  cover.addShape('rect', { x: 0.72, y: 5.1, w: 0.18, h: 0.18, fill: { color: GOLD }, line: { color: GOLD } })
  box(cover, theme.company, { x: 0.96, y: 5.05, w: 3.6, h: 0.24, bold: true, fontSize: 14, color: NAVY, ...H })
  box(cover, theme.tagline, { x: 6.8, y: 1.5, w: 5.8, h: 0.35, bold: true, fontSize: 14, color: 'FFFFFF', ...B })
  rule(cover, 6.8, 2.0, 2.2)
  box(cover, theme.motto, { x: 6.8, y: 2.12, w: 4.8, h: 0.3, italic: true, fontSize: 12, color: 'FFFFFF', ...B })
  logoAt(cover, 10.07, 6.66, 2.45)

  // ----- Content slide frame -----
  const slide = (title) => {
    const s = p.addSlide()
    s.background = { color: PAPER }
    s.addShape('rect', { x: 0, y: 0, w: 13.33, h: 0.45, fill: { color: NAVY }, line: { color: NAVY } })
    s.addShape('rect', { x: 0, y: 0.45, w: 13.33, h: 0.08, fill: { color: GOLD }, line: { color: GOLD } })
    logoAt(s, 0.68, 0.06, 1.67)
    box(s, title, { x: 0.75, y: 0.78, w: 11.8, h: 0.55, bold: true, fontSize: 28, color: NAVY, ...H })
    rule(s, 0.75, 1.55, 2.6)
    note(s, FOOT)
    return s
  }

  // 1. Text: a heading and its text.
  const text = slide('{{section_title}}')
  box(text, '{{section_text}}', { x: 0.75, y: 2.0, w: 11.8, h: 4.8, valign: 'top', fontSize: 15, color: NAVY, fit: 'shrink', ...B })

  // 1b. Opening slide: the text on the left and the "Why" card on the right.
  const intro = slide('{{intro_title}}')
  box(intro, '{{intro_text}}', { x: 0.75, y: 2.0, w: 6.3, h: 3.2, valign: 'top', fontSize: 15, color: NAVY, paraSpaceAfter: 12, fit: 'shrink', ...B })
  intro.addShape('roundRect', { x: 7.4, y: 2.0, w: 5.15, h: 3.2, fill: { color: 'FFFFFF' }, line: { color: EDGE, width: 1 }, rectRadius: 0.05 })
  box(intro, `Why ${theme.whyName}`, { x: 7.75, y: 2.23, w: 4.6, h: 0.35, bold: true, fontSize: 16, color: NAVY, ...H })
  box(intro, theme.highlights.map((x, i) => ({ text: x, options: { breakLine: i < theme.highlights.length - 1 } })), { x: 7.75, y: 2.7, w: 4.7, h: 2.2, fontSize: 14, color: GREY, paraSpaceAfter: 6, ...B })

  // 2. Cards: up to six items, each on a white card with a gold bar.
  const cards = slide('{{section_title}}')
  for (let i = 1; i <= 6; i++) {
    const y = 2.05 + (i - 1) * 0.78
    cards.addShape('roundRect', { x: 0.78, y, w: 12, h: 0.62, fill: { color: 'FFFFFF' }, line: { color: EDGE, width: 1 }, rectRadius: 0.05, objectName: `card-${i}` })
    cards.addShape('rect', { x: 0.78, y, w: 0.18, h: 0.62, fill: { color: GOLD }, line: { color: GOLD }, objectName: `card-${i}-bar` })
    box(cards, `{{bullet_${i}}}`, { x: 1.2, y: y + 0.1, w: 11.2, h: 0.42, fontSize: 12.5, color: NAVY, fit: 'shrink', objectName: `card-${i}-text`, ...B })
  }

  // 3. Course: introduction, objectives and outline.
  const course = p.addSlide()
  course.background = { color: NAVY }
  course.addShape('rect', { x: 0, y: 0, w: 0.35, h: 7.5, fill: { color: GOLD }, line: { color: GOLD } })
  box(course, '{{course_title}}', { x: 0.78, y: 0.55, w: 9.6, h: 0.7, bold: true, fontSize: 22, color: 'FFFFFF', fit: 'shrink', ...H })
  logoAt(course, 10.8, 0.62, 1.9)
  rule(course, 0.82, 1.35, 2.6)
  box(course, '{{course_meta}}', { x: 0.82, y: 1.45, w: 11.5, h: 0.3, bold: true, fontSize: 11, color: GOLD, ...H })
  box(course, '{{course_intro}}', { x: 0.82, y: 1.9, w: 11.8, h: 0.75, valign: 'top', fontSize: 12, color: 'FFFFFF', fit: 'shrink', ...B })
  for (const [x, w, head, tok, nm] of [[0.82, 4.75, 'Objectives', 'course_objectives', 'obj'], [5.8, 6.9, 'Outline', 'course_outline', 'out']]) {
    course.addShape('roundRect', { x, y: 2.8, w, h: 4.15, fill: { color: CARD }, line: { color: GOLD, width: 1 }, rectRadius: 0.06, objectName: `course-${nm}-card` })
    box(course, head, { x: x + 0.2, y: 2.92, w: w - 0.4, h: 0.3, bold: true, fontSize: 15, color: GOLD, objectName: `course-${nm}-head`, ...H })
    box(course, `{{${tok}}}`, { x: x + 0.2, y: 3.35, w: w - 0.4, h: 3.45, valign: 'top', fontSize: 14, color: 'FFFFFF', fit: 'shrink', paraSpaceAfter: 3, objectName: `course-${nm}-list`, ...B })
  }
  note(course, FOOT)

  // 4. Trainers: three profiles, a round photo (or initials) above each.
  const tr = slide('{{section_title}}')
  for (let i = 1; i <= 3; i++) {
    const x = 1.87 + (i - 1) * 3.73
    tr.addShape('ellipse', { x, y: 2.08, w: 1.45, h: 1.45, fill: { color: 'E3E8F2' }, line: { color: NAVY, width: 1 }, objectName: `trainer-${i}-bg` })
    box(tr, `{{trainer_${i}_initials}}`, { x, y: 2.08, w: 1.45, h: 1.45, align: 'center', bold: true, fontSize: 28, color: GREY, objectName: `trainer-${i}-initials`, ...H })
    tr.addImage({ data: BLANK, x, y: 2.08, w: 1.45, h: 1.45, rounding: true, objectName: `trainer-${i}-photo` })
    box(tr, `{{trainer_${i}_name}}`, { x: x - 0.73, y: 3.7, w: 3, h: 0.35, align: 'center', bold: true, fontSize: 15, color: NAVY, objectName: `trainer-${i}-name`, ...H })
    box(tr, `{{trainer_${i}_role}}`, { x: x - 0.87, y: 4.08, w: 3.3, h: 0.3, align: 'center', bold: true, fontSize: 10.5, color: GOLD, objectName: `trainer-${i}-role`, ...B })
    box(tr, `{{trainer_${i}_bio}}`, { x: x - 0.91, y: 4.48, w: 3.45, h: 1.9, valign: 'top', fontSize: 9.6, color: GREY, paraSpaceAfter: 4, fit: 'shrink', objectName: `trainer-${i}-bio`, ...B })
  }

  // 5. Timeline: up to five milestones above a line.
  const tl = slide('{{section_title}}')
  tl.addShape('line', { x: 0.8, y: 3.775, w: 11.8, h: 0, line: { color: 'B4BAC9', width: 2 } })
  for (let i = 1; i <= 5; i++) {
    const x = 0.75 + (i - 1) * 2.4
    tl.addShape('ellipse', { x: x + 0.45, y: 3.45, w: 0.65, h: 0.65, fill: { color: i % 2 ? GOLD : '1565C0' }, line: { color: i % 2 ? GOLD : '1565C0', width: 1 }, objectName: `ms-${i}-dot` })
    tl.addShape('roundRect', { x, y: 2.25, w: 1.55, h: 1.0, fill: { color: 'FFFFFF' }, line: { color: EDGE, width: 1 }, rectRadius: 0.05, objectName: `ms-${i}-box` })
    box(tl, `{{ms_${i}_label}}`, { x: x + 0.1, y: 2.35, w: 1.35, h: 0.8, align: 'center', bold: true, fontSize: 11, color: NAVY, fit: 'shrink', objectName: `ms-${i}-label`, ...H })
    box(tl, `{{ms_${i}_date}}`, { x: x - 0.1, y: 4.2, w: 1.75, h: 0.55, valign: 'top', align: 'center', fontSize: 9, color: GREY, objectName: `ms-${i}-date`, ...B })
  }
  box(tl, '{{timeline_note}}', { x: 0.85, y: 5.35, w: 12, h: 0.38, italic: true, fontSize: 11.5, color: GREY, ...B })

  // 6. Fees: the investment card and the commercial assumptions.
  const fees = slide('{{section_title}}')
  fees.addShape('roundRect', { x: 0.78, y: 2.0, w: 6.3, h: 4.3, fill: { color: 'FFFFFF' }, line: { color: NAVY, width: 1 }, rectRadius: 0.05 })
  box(fees, '{{fee_head}}', { x: 1.1, y: 2.25, w: 5.6, h: 0.35, bold: true, fontSize: 16, color: NAVY, ...H })
  box(fees, '{{fee_amount}}', { x: 1.1, y: 2.75, w: 5.6, h: 0.9, bold: true, fontSize: 36, color: GOLD, fit: 'shrink', ...H })
  box(fees, '{{fee_name}}', { x: 1.1, y: 3.7, w: 5.6, h: 0.5, fontSize: 12.5, color: GREY, ...B })
  for (let i = 1; i <= 5; i++) {
    box(fees, `{{fee_row_${i}_label}}`, { x: 1.1, y: 4.35 + (i - 1) * 0.35, w: 3.4, h: 0.3, fontSize: 12.5, color: GREY, ...B })
    box(fees, `{{fee_row_${i}_amount}}`, { x: 4.4, y: 4.35 + (i - 1) * 0.35, w: 2.3, h: 0.3, align: 'right', bold: true, fontSize: 13, color: NAVY, ...H })
  }
  fees.addShape('roundRect', { x: 7.4, y: 2.0, w: 5.35, h: 4.3, fill: { color: DEEP }, line: { color: NAVY, width: 1 }, rectRadius: 0.05 })
  box(fees, 'Commercial Assumptions', { x: 7.7, y: 2.25, w: 4.8, h: 0.35, bold: true, fontSize: 16, color: GOLD, ...H })
  box(fees, '{{assumptions}}', { x: 7.7, y: 2.8, w: 4.8, h: 3.2, valign: 'top', fontSize: 13, color: 'FFFFFF', paraSpaceAfter: 8, fit: 'shrink', ...B })

  // 7. Table: up to six columns; the second row is repeated for every row of data.
  const tb = slide('{{section_title}}')
  const heads = [1, 2, 3, 4, 5, 6].map((n) => ({ text: `{{head_${n}}}`, options: { bold: true, color: 'FFFFFF', fill: { color: NAVY }, fontFace: theme.headingFont } }))
  const cells = [1, 2, 3, 4, 5, 6].map((n) => ({ text: `{{cell_${n}}}`, options: { fill: { color: 'FFFFFF' }, color: NAVY, fontFace: theme.bodyFont } }))
  tb.addTable([heads, cells], { x: 0.78, y: 2.05, w: 12, colW: Array(6).fill(2), fontSize: 12, border: { type: 'solid', color: EDGE, pt: 0.5 }, margin: 0.08 })

  // ----- Closing -----
  const end = p.addSlide()
  end.background = { color: NAVY }
  end.addShape('rect', { x: 0, y: 0, w: 13.33, h: 7.5, fill: { color: DEEP, transparency: 68 }, line: { type: 'none' } })
  logoAt(end, 5.67, 1.0, 2.12)
  box(end, theme.address.map((x, i) => ({ text: x, options: { breakLine: i < theme.address.length - 1 } })), { x: 4.0, y: 2.4, w: 5.7, h: 2.0, align: 'center', fontSize: 13, color: 'FFFFFF', ...B })
  box(end, 'Next Steps for {{company}}', { x: 4.2, y: 5.15, w: 5.3, h: 0.3, align: 'center', bold: true, fontSize: 14, color: GOLD, ...H })
  box(end, '{{next_steps}}', { x: 3.1, y: 5.45, w: 7.2, h: 1.05, align: 'center', fontSize: 11.8, color: 'FFFFFF', ...B })

  const zip = await JSZip.loadAsync(await p.write({ outputType: 'nodebuffer' }))
  // the cover title is written in capitals
  const first = 'ppt/slides/slide1.xml'
  zip.file(first, (await zip.file(first).async('string')).replace(/<a:rPr\b/g, (m, off, all) => (all.slice(off, off + 600).includes('{{title}}') && !all.slice(off, all.indexOf('</a:r>', off)).includes('cap=') && all.slice(off, all.indexOf('</a:r>', off)).includes('{{title}}') ? '<a:rPr cap="all"' : m)))
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
}

const bytes = await build()
for (const name of ['proposal', 'briefProposal', 'exec-summary', 'champion-one-pager']) fs.writeFileSync(path.join(out, `${name}.pptx`), bytes)
console.log(`Wrote 4 decks (${Math.round(bytes.length / 1024)} KB each) to ${out}`)
