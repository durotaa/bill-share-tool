import { animalsFor } from './animals'
import type { Card, CardRow } from './card'
import type { AppState } from './types'

const WIDTH = 1080
const EDGE = 72
const DISPLAY = '"Bricolage Grotesque Variable", system-ui, sans-serif'
const BODY = '"Figtree Variable", "Bricolage Grotesque Variable", system-ui, sans-serif'
const INK = '#161c3d'
const MUTED = '#555d82'
const TONES = { credit: '#0a6b4b', debit: '#b03a1a' }

/** Splits text into lines, ending with an ellipsis if it needs more than `most`. */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, most = 2): string[] {
  const fits = (t: string) => ctx.measureText(t).width <= width
  const cut = (t: string) => {
    let chars = [...t]
    while (chars.length && !fits(`${chars.join('')}…`)) chars = chars.slice(0, -1)
    return `${chars.join('').trimEnd()}…`
  }
  const lines: string[] = []
  let words = text.split(' ')
  while (words.length) {
    const rest = words.join(' ')
    if (fits(rest)) return [...lines, rest]
    if (lines.length === most - 1) return [...lines, cut(rest)]
    let count = 1
    while (fits(words.slice(0, count + 1).join(' '))) count++
    const line = words.slice(0, count).join(' ')
    lines.push(fits(line) ? line : cut(line))
    words = words.slice(count)
  }
  return lines
}

/** Draws the card and returns its height. Drawn once to measure, then again for real. */
function paint(ctx: CanvasRenderingContext2D, card: Card, faces: Map<string, HTMLImageElement>, date: string, height: number): number {
  const right = WIDTH - EDGE
  const write = (text: string, x: number, y: number, font: string, colour: string, align: CanvasTextAlign = 'left') => {
    ctx.font = font
    ctx.fillStyle = colour
    ctx.textAlign = align
    ctx.fillText(text, x, y)
  }
  const circle = (x: number, y: number, r: number) => {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
  }

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, WIDTH, height)

  // Header, with the same adire pattern as the app.
  const headerHeight = 400
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, WIDTH, headerHeight)
  ctx.clip()
  ctx.fillStyle = '#1c2763'
  ctx.fillRect(0, 0, WIDTH, headerHeight)
  ctx.strokeStyle = 'rgb(255 255 255 / 0.085)'
  ctx.lineWidth = 4
  for (let row = 0; row < 6; row++)
    for (let col = 0; col < 13; col++)
      if ((row + col) % 2 === 0)
        for (const r of [22, 46]) {
          circle(col * 98, row * 98, r)
          ctx.stroke()
        }
  ctx.restore()
  write('Bill Share', EDGE, 104, `700 40px ${DISPLAY}`, '#ffffff')
  write(date, right, 104, `500 32px ${BODY}`, '#d3d9f7', 'right')
  ctx.font = `500 40px ${BODY}`
  write(wrap(ctx, card.label, right - EDGE)[0], EDGE, 214, `500 40px ${BODY}`, '#d3d9f7')
  let size = 124
  do ctx.font = `700 ${size}px ${DISPLAY}`
  while (ctx.measureText(card.total).width > right - EDGE && (size -= 4) > 40)
  write(card.total, EDGE, 330, ctx.font, '#f7b32b')

  let y = headerHeight
  const drawRow = (row: CardRow, first: boolean) => {
    const main = row.kind === 'main'
    const sub = row.kind === 'sub'
    const textSize = main ? 44 : sub ? 32 : 38
    const colour = sub ? MUTED : INK
    if (!sub && !first) {
      ctx.fillStyle = '#dce1f2'
      ctx.fillRect(EDGE, y + 10, right - EDGE, 2)
      y += 22
    }
    let x = EDGE + (sub ? 36 : 0)
    const people = row.people ?? []
    const middle = y + 46
    people.forEach((id, i) => {
      if (i) {
        ctx.strokeStyle = '#7c85ab'
        ctx.lineWidth = 4
        ctx.beginPath()
        ctx.moveTo(x - 8, middle)
        ctx.lineTo(x + 26, middle)
        ctx.moveTo(x + 14, middle - 11)
        ctx.lineTo(x + 26, middle)
        ctx.lineTo(x + 14, middle + 11)
        ctx.stroke()
        x += 42
      }
      const face = faces.get(id)
      if (face) ctx.drawImage(face, x, middle - 34, 68, 68)
      x += 84
    })

    const amountFont = `${sub ? 500 : 700} ${textSize}px ${DISPLAY}`
    ctx.font = amountFont
    const room = right - x - ctx.measureText(row.amount).width - 32
    const textFont = `${main ? 600 : 500} ${textSize}px ${BODY}`
    ctx.font = textFont
    const lines = wrap(ctx, row.text, room, sub ? 2 : 6) // Never cut off who pays whom.
    const lineHeight = textSize * 1.3
    const baseline = people.length ? middle + textSize * 0.34 : y + textSize * 1.15
    write(row.amount, right, baseline, amountFont, row.tone ? TONES[row.tone] : colour, 'right')
    lines.forEach((line, i) => write(line, x, baseline + i * lineHeight, textFont, colour))
    y = Math.max(baseline + (lines.length - 1) * lineHeight + textSize * 0.45, people.length ? middle + 40 : 0)
    if (row.detail) {
      ctx.font = `500 30px ${BODY}`
      for (const line of wrap(ctx, row.detail, right - x)) {
        write(line, x, y + 28, `500 30px ${BODY}`, MUTED)
        y += 40
      }
    }
  }

  for (const section of card.sections) {
    y += 84
    write(section.heading, EDGE, y, `700 48px ${DISPLAY}`, INK)
    y += 24
    section.rows.forEach((row, i) => drawRow(row, i === 0))
  }
  return Math.ceil(y + 64)
}

export async function drawCard(card: Card, state: AppState): Promise<Blob> {
  // The naira sign lives in a separate font file, so ask for it by name.
  await Promise.all(
    [500, 600, 700].flatMap((w) => [`${w} 40px "Bricolage Grotesque Variable"`, `${w} 40px "Figtree Variable"`])
      .map((font) => document.fonts.load(font, 'A₦−').catch(() => [])),
  )
  const date = `As of ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = 1
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('This browser cannot draw images.')
  const animals = animalsFor(state.friends)
  const ids = new Set(card.sections.flatMap((s) => s.rows.flatMap((r) => r.people ?? [])))
  const faces = new Map<string, HTMLImageElement>()
  await Promise.all(
    [...ids].map(async (id) => {
      const image = new Image()
      image.src = animals.get(id)?.src ?? ''
      // A card without a face is still useful, so a failure here is not fatal.
      await image.decode().then(() => faces.set(id, image), () => {})
    }),
  )
  const height = paint(ctx, card, faces, date, 1)
  canvas.height = height
  paint(ctx, card, faces, date, height)
  // Not toBlob: Chrome waits for idle time before running it, which can take several seconds.
  const [, data] = canvas.toDataURL('image/png').split(',')
  if (!data) throw new Error('Could not make the image.')
  return new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'image/png' })
}
