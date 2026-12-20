/**
 * Regenerate examples/quarterly-field-report.pdf, the sample document used in the
 * README and handy for trying PDF Studio without bringing your own file.
 *
 *   npm run example
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib'

const NAVY = rgb(0.07, 0.11, 0.19)
const SLATE = rgb(0.34, 0.39, 0.48)
const MUTED = rgb(0.55, 0.6, 0.69)
const LINE = rgb(0.86, 0.89, 0.93)
const PAPER = rgb(0.97, 0.98, 0.99)
const BLUE = rgb(0.18, 0.42, 0.93)
const GOLD = rgb(0.96, 0.72, 0.28)
const RED = rgb(0.86, 0.33, 0.31)
const WHITE = rgb(1, 1, 1)

interface Fonts { regular: PDFFont; bold: PDFFont }

function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = text.split(/\s+/)
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const next = current === '' ? word : `${current} ${word}`
    if (font.widthOfTextAtSize(next, size) <= maxWidth) {
      current = next
    } else {
      if (current !== '') lines.push(current)
      current = word
    }
  }
  if (current !== '') lines.push(current)
  return lines
}

function paragraph(page: PDFPage, fonts: Fonts, text: string, x: number, top: number, width: number, size = 10, color = SLATE, leading = 16): number {
  const lines = wrap(text, fonts.regular, size, width)
  lines.forEach((line, index) => {
    page.drawText(line, { x, y: top - index * leading, size, font: fonts.regular, color })
  })
  return top - lines.length * leading
}

function pageFooter(page: PDFPage, fonts: Fonts, label: string, number: number, width: number, height: number): void {
  page.drawLine({ start: { x: 56, y: 56 }, end: { x: width - 56, y: 56 }, thickness: 0.6, color: LINE })
  page.drawText(label, { x: 56, y: 38, size: 8, font: fonts.regular, color: MUTED })
  page.drawText(`${String(number).padStart(2, '0')}`, { x: width - 70, y: 38, size: 8, font: fonts.bold, color: MUTED })
}

function statCard(page: PDFPage, fonts: Fonts, x: number, top: number, width: number, number: string, label: string, accent = BLUE): void {
  page.drawRectangle({ x, y: top - 76, width, height: 76, color: PAPER, borderColor: LINE, borderWidth: 0.8 })
  page.drawRectangle({ x: x + 14, y: top - 16, width: 26, height: 4, color: accent })
  page.drawText(number, { x: x + 14, y: top - 48, size: 24, font: fonts.bold, color: NAVY })
  page.drawText(label, { x: x + 14, y: top - 66, size: 8.5, font: fonts.regular, color: SLATE })
}

function pageOne(document: PDFDocument, fonts: Fonts): void {
  const page = document.addPage([595.28, 841.89])
  const { width, height } = page.getSize()
  page.drawRectangle({ x: 0, y: height - 190, width, height: 190, color: NAVY })
  page.drawRectangle({ x: 0, y: height - 6, width, height: 6, color: BLUE })
  page.drawText('FIELD REPORT  /  Q3', { x: 56, y: height - 64, size: 9, font: fonts.bold, color: rgb(0.52, 0.68, 1) })
  page.drawText('Quarterly field report', { x: 56, y: height - 104, size: 30, font: fonts.bold, color: WHITE })
  page.drawText('What customers told us, what changed, and what we do next.', { x: 56, y: height - 130, size: 11.5, font: fonts.regular, color: rgb(0.78, 0.84, 0.94) })
  page.drawText('Product planning group  ·  September 2026', { x: 56, y: height - 162, size: 9, font: fonts.regular, color: rgb(0.57, 0.65, 0.79) })

  page.drawText('Executive summary', { x: 56, y: height - 238, size: 14, font: fonts.bold, color: NAVY })
  const afterIntro = paragraph(page, fonts, 'Teams are moving from isolated pilots to shared workflows. The strongest signal this quarter was not a request for more features, but for fewer hand-offs: one place to review a document, leave a clear note, and move it forward.', 56, height - 262, 300, 10.5, SLATE, 17)

  page.drawText('Signals worth acting on', { x: 56, y: afterIntro - 28, size: 11, font: fonts.bold, color: NAVY })
  const signals = [
    ['Reviewers want context.', 'A comment that names the page, the paragraph, and the decision lands faster than a separate thread.'],
    ['Approvals stall at hand-offs.', 'Two-thirds of delayed documents waited for a status update, not for a decision.'],
    ['Small teams copy big habits.', 'Lightweight review notes were requested as often as full approval chains.'],
  ]
  let cursor = afterIntro - 52
  for (const [title, body] of signals) {
    page.drawCircle({ x: 62, y: cursor + 4, size: 3, color: BLUE })
    page.drawText(title, { x: 74, y: cursor, size: 10, font: fonts.bold, color: NAVY })
    cursor = paragraph(page, fonts, body, 74, cursor - 17, 280, 9.2, SLATE, 14) - 10
  }

  page.drawRectangle({ x: 390, y: height - 500, width: 149, height: 262, color: PAPER, borderColor: LINE, borderWidth: 0.8 })
  page.drawRectangle({ x: 390, y: height - 500, width: 4, height: 262, color: GOLD })
  page.drawText('At a glance', { x: 408, y: height - 272, size: 11, font: fonts.bold, color: NAVY })
  const rows: Array<[string, string]> = [
    ['Interviews', '24'],
    ['Teams observed', '9'],
    ['Average review time', '2.4 days'],
    ['Documents with notes', '71%'],
    ['Ready for next step', '58%'],
  ]
  rows.forEach(([label, value], index) => {
    const y = height - 304 - index * 34
    page.drawText(label, { x: 408, y, size: 8.5, font: fonts.regular, color: SLATE })
    page.drawText(value, { x: 408, y: y - 15, size: 13, font: fonts.bold, color: NAVY })
    page.drawLine({ start: { x: 408, y: y - 23 }, end: { x: 519, y: y - 23 }, thickness: 0.5, color: LINE })
  })
  page.drawText('Prepared from 24 interviews and 9 shadowing sessions.', { x: 408, y: height - 478, size: 7.5, font: fonts.regular, color: MUTED })

  statCard(page, fonts, 56, 250, 140, '71%', 'leave review with notes')
  statCard(page, fonts, 210, 250, 140, '58%', 'skip a second meeting', rgb(0.14, 0.65, 0.48))
  statCard(page, fonts, 364, 250, 175, '2.4d', 'median first look to hand-off', RED)

  page.drawText('One place to review', { x: 56, y: 148, size: 12, font: fonts.bold, color: NAVY })
  paragraph(page, fonts, 'A review that lives beside the document protects the reader’s attention. The goal for next quarter is simple: open the file, understand the open questions, and leave the next person a clear path. No separate tracker is needed for a routine review.', 56, 124, 483, 10, SLATE, 16)
  pageFooter(page, fonts, 'Quarterly field report  ·  Product planning group', 1, width, height)
}

function pageTwo(document: PDFDocument, fonts: Fonts): void {
  const page = document.addPage([595.28, 841.89])
  const { width, height } = page.getSize()
  page.drawText('Appendix · Method and notes', { x: 56, y: height - 72, size: 22, font: fonts.bold, color: NAVY })
  page.drawText('How the field work was done', { x: 56, y: height - 96, size: 10.5, font: fonts.regular, color: SLATE })

  page.drawText('Method', { x: 56, y: height - 150, size: 12, font: fonts.bold, color: NAVY })
  let y = height - 174
  const method = [
    'We spoke with 24 people across nine teams: document owners, reviewers, and the people who inherit the final decision.',
    'Each interview was 35 minutes and followed the same guide. We asked people to walk through their most recent review, including the messages that happened around it.',
    'Shadowing sessions focused on the moment a document changed hands. We recorded where the sender had to explain something that was not written in the file.',
    'Quotes in this report were edited for length and clarity. Names and team identifiers are withheld.',
  ]
  method.forEach((text, index) => {
    page.drawText(`${index + 1}.`, { x: 56, y, size: 9.5, font: fonts.bold, color: BLUE })
    y = paragraph(page, fonts, text, 74, y + 1, 450, 9.6, SLATE, 15) - 12
  })

  page.drawRectangle({ x: 56, y: y - 110, width: 480, height: 108, color: PAPER, borderColor: LINE, borderWidth: 0.8 })
  page.drawText('What we would do differently', { x: 74, y: y - 32, size: 11, font: fonts.bold, color: NAVY })
  paragraph(page, fonts, 'The next round should include the person who receives the document after approval, not only the people who review it. That final reader kept surfacing in stories but was rarely in the room.', 74, y - 52, 440, 9.6, SLATE, 15)

  const boxTop = y - 140
  page.drawText('Open questions', { x: 56, y: boxTop, size: 12, font: fonts.bold, color: NAVY })
  const questions = [
    'Should a note be visible to everyone, or only to the people named on the document?',
    'What is the smallest signal that a review is finished — a check, a comment, or a new version?',
    'When a document is shared outside the team, which notes need to travel with it?',
  ]
  let qy = boxTop - 24
  for (const question of questions) {
    page.drawText('—', { x: 56, y: qy, size: 10, font: fonts.regular, color: MUTED })
    qy = paragraph(page, fonts, question, 74, qy + 2, 440, 9.8, SLATE, 15) - 12
  }

  pageFooter(page, fonts, 'Quarterly field report  ·  Appendix', 2, width, height)
}

function pageThree(document: PDFDocument, fonts: Fonts): void {
  const page = document.addPage([595.28, 841.89])
  const { width, height } = page.getSize()
  page.drawText('Action plan', { x: 56, y: height - 72, size: 22, font: fonts.bold, color: NAVY })
  page.drawText('Three bets for the next quarter', { x: 56, y: height - 96, size: 10.5, font: fonts.regular, color: SLATE })

  const headerY = height - 150
  page.drawRectangle({ x: 56, y: headerY - 28, width: 480, height: 28, color: NAVY })
  page.drawText('BET', { x: 70, y: headerY - 19, size: 8, font: fonts.bold, color: WHITE })
  page.drawText('WHAT WE WILL SHIP', { x: 150, y: headerY - 19, size: 8, font: fonts.bold, color: WHITE })
  page.drawText('OWNER', { x: 438, y: headerY - 19, size: 8, font: fonts.bold, color: WHITE })

  const bets: Array<[string, string, string]> = [
    ['01', 'Review notes anchored to the exact line of a document.', 'Maya'],
    ['02', 'A single review status that both the sender and the reviewer can see.', 'Jon'],
    ['03', 'A clean hand-off summary that travels with the final file.', 'Priya'],
  ]
  bets.forEach(([number, bet, owner], index) => {
    const top = headerY - 28 - index * 66
    page.drawRectangle({ x: 56, y: top - 66, width: 480, height: 66, color: index % 2 === 0 ? PAPER : WHITE, borderColor: LINE, borderWidth: 0.6 })
    page.drawText(number, { x: 70, y: top - 30, size: 11, font: fonts.bold, color: BLUE })
    paragraph(page, fonts, bet, 150, top - 22, 255, 9.8, NAVY, 15)
    page.drawText(owner, { x: 438, y: top - 30, size: 9.5, font: fonts.regular, color: SLATE })
  })

  const noteTop = headerY - 300
  page.drawText('Success signals', { x: 56, y: noteTop, size: 12, font: fonts.bold, color: NAVY })
  paragraph(page, fonts, 'We will know this worked when a reviewer can answer “what is waiting on me?” without opening a chat, and when a sender can hand off a document without writing a summary that repeats what is already in the file.', 56, noteTop - 26, 480, 10, SLATE, 16)
  page.drawRectangle({ x: 56, y: 118, width: 480, height: 70, color: rgb(0.93, 0.96, 1) })
  page.drawRectangle({ x: 56, y: 118, width: 4, height: 70, color: BLUE })
  page.drawText('Next review', { x: 76, y: 164, size: 10.5, font: fonts.bold, color: NAVY })
  page.drawText('We revisit these bets in the first week of December, with one shipped example for each.', { x: 76, y: 144, size: 9.6, font: fonts.regular, color: SLATE })

  pageFooter(page, fonts, 'Quarterly field report  ·  Action plan', 3, width, height)
}

async function main(): Promise<void> {
  const document = await PDFDocument.create()
  const fonts: Fonts = {
    regular: await document.embedFont(StandardFonts.Helvetica),
    bold: await document.embedFont(StandardFonts.HelveticaBold),
  }
  pageOne(document, fonts)
  pageTwo(document, fonts)
  pageThree(document, fonts)
  document.setTitle('Quarterly field report')
  document.setAuthor('Product planning group')
  document.setSubject('Customer review workflow findings')
  document.setKeywords(['field report', 'product planning', 'review workflow'])
  document.setCreator('PDF Studio example generator')
  const bytes = await document.save()
  const root = fileURLToPath(new URL('..', import.meta.url))
  const output = join(root, 'examples', 'quarterly-field-report.pdf')
  await mkdir(dirname(output), { recursive: true })
  await writeFile(output, bytes)
  console.log(`wrote ${output} (${bytes.byteLength} bytes)`)
}

void main()
