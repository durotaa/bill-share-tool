import type { Friend } from './types'

const INK = '#1a1f45'
const dot = (x: number, y: number, r: number, fill = INK) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`
const oval = (x: number, y: number, rx: number, ry: number, fill: string, turn = 0) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"${turn ? ` transform="rotate(${turn} ${x} ${y})"` : ''}/>`
const shape = (d: string, fill: string) => `<path d="${d}" fill="${fill}"/>`
const line = (d: string, width = 1.4, stroke = INK) =>
  `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`
/** Draws the same thing on both sides of the face. */
const pair = (draw: (x: (n: number) => number, side: number) => string) => draw((n) => n, 1) + draw((n) => 48 - n, -1)
const eyes = (x = 19, y = 24.5, r = 1.8) => pair((at) => dot(at(x), y, r) + dot(at(x) + 0.6, y - 0.6, 0.6, '#fff'))
const smile = (y: number) => line(`M20.5 ${y}q1.750 2 3.5 0q1.750 2 3.5 0`)

/** Leaves some of the background colour showing around every face. */
const FACE_SCALE = 0.8

const COLOURS = ['#f9c55f', '#9fb4ff', '#8bd9bb', '#ffad94', '#d9b3f5', '#8fd3ec', '#f6a9c4', '#c9d86f']

/** `avoid` lists backgrounds, by position above, that the animal would blend into. */
const ANIMALS: { name: string; art: string; avoid: number[] }[] = [
  { name: 'cat', avoid: [1, 4], art:
    pair((x) => shape(`M${x(11)} 24L${x(12)} 9L${x(23)} 16z`, '#7c86a8') + shape(`M${x(13.5)} 18L${x(14)} 12.5L${x(18.5)} 16z`, '#f2b3c4')) +
    oval(24, 26.5, 13.5, 11.5, '#7c86a8') + oval(24, 31, 6, 4.2, '#e4e8f4') + eyes(18.5, 25) + oval(24, 29.2, 1.7, 1.2, '#e67b96') + smile(31) +
    pair((x) => line(`M${x(14)} 29.5L${x(7.5)} 28M${x(14)} 32L${x(8)} 33`, 1.1)) },
  { name: 'dog', avoid: [0, 3], art:
    oval(24, 25, 12.5, 13, '#e6b985') + pair((x, side) => oval(x(11.5), 23, 4.6, 10, '#7a4a2e', 12 * side)) +
    oval(24, 31, 7, 5.6, '#fff4e4') + eyes(19, 23.5) + oval(24, 28.6, 2.6, 1.9, INK) + shape('M22 33.5h4v2.5a2 2 0 0 1-4 0z', '#e8607d') + smile(32) },
  { name: 'bear', avoid: [3], art:
    pair((x) => dot(x(13.5), 15, 5.4, '#8a5636') + dot(x(13.5), 15, 2.8, '#d9a77f')) + oval(24, 26, 13.5, 13, '#8a5636') +
    oval(24, 31, 6.6, 5, '#ecc9a5') + eyes(18.5, 24) + oval(24, 29, 2.3, 1.6, INK) + smile(31.6) },
  { name: 'panda', avoid: [], art:
    pair((x) => dot(x(13), 14.5, 5.4)) + oval(24, 26, 14, 12.8, '#fff') +
    pair((x, side) => oval(x(18), 25, 3.6, 4.6, INK, 25 * side) + dot(x(18.6), 24.4, 1.5, '#fff')) + oval(24, 30, 2, 1.4, INK) + smile(32) },
  { name: 'fox', avoid: [0, 3], art:
    pair((x) => shape(`M${x(9.5)} 23L${x(10)} 7.5L${x(23)} 16z`, '#e56d24') + shape(`M${x(12.3)} 16.5L${x(12.6)} 11.5L${x(17)} 15z`, INK)) +
    shape('M9.5 21Q24 9 38.5 21Q37 34 24 40Q11 34 9.5 21z', '#e56d24') +
    pair((x) => shape(`M${x(9.8)} 23.5Q${x(19)} 24 ${x(24)} 40Q${x(11.5)} 34.5 ${x(9.8)} 23.5z`, '#fff6ec')) + eyes(18.5, 25) + oval(24, 37.6, 2.5, 2, INK) },
  { name: 'rabbit', avoid: [], art:
    pair((x, side) => oval(x(17.5), 13, 4.2, 10.5, '#fff', -6 * side) + oval(x(17.5), 13.5, 2, 7.5, '#f6a9c4', -6 * side)) + oval(24, 29, 12.5, 11, '#fff') +
    eyes(19, 27.5) + pair((x) => oval(x(15.5), 32, 2.2, 1.4, '#fbd0dc')) + oval(24, 31, 1.7, 1.2, '#e67b96') + smile(32.8) },
  { name: 'lion', avoid: [0, 3], art:
    Array.from({ length: 12 }, (_, i) => {
      const a = (i * Math.PI) / 6
      return dot(Math.round((24 + Math.cos(a) * 13.5) * 10) / 10, Math.round((25 + Math.sin(a) * 13.5) * 10) / 10, 5.2, '#b85c1e')
    }).join('') + dot(24, 25, 14, '#b85c1e') + oval(24, 26, 11.2, 10.8, '#f8cd72') + oval(24, 31, 5.4, 4, '#fff1d0') + eyes(19.5, 24.5) + shape('M21.8 27.8h4.4l-2.2 2.6z', INK) + smile(31.4) },
  { name: 'elephant', avoid: [1, 5], art:
    pair((x) => oval(x(11), 23, 8.5, 10, '#8390b4') + oval(x(11.5), 23.5, 5.2, 6.6, '#f0b8c4')) + oval(24, 22.5, 10.5, 11.5, '#a3afce') +
    line('M24 27v8.5q0 4 4.2 3.6', 7, '#a3afce') + line('M21.8 31.5h4.4M21.9 34.8h4.3', 1.1, '#7482a8') + eyes(19, 22) },
  { name: 'monkey', avoid: [3], art:
    pair((x) => dot(x(10.5), 25, 5.4, '#744627') + dot(x(10.5), 25, 3, '#ecc29a')) + oval(24, 25, 13, 13.5, '#744627') +
    pair((x) => dot(x(19.6), 23.4, 5.8, '#ecc29a')) + oval(24, 31.5, 8.6, 6.4, '#ecc29a') + eyes(19.6, 24) + pair((x) => dot(x(23), 29, 0.7)) + line('M19.5 32.5q4.5 3.8 9 0') },
  { name: 'frog', avoid: [2, 7], art:
    pair((x) => dot(x(15), 16, 6.4, '#4aa657')) + oval(24, 27.5, 15, 11.5, '#4aa657') + pair((x) => dot(x(15), 15.6, 4, '#fff') + dot(x(15.6), 15.8, 2)) +
    line('M14.5 28q9.5 8.5 19 0', 1.8) + pair((x) => dot(x(22.4), 24.6, 0.7) + oval(x(12.8), 27, 2, 1.3, '#8fd58f')) },
  { name: 'pig', avoid: [3, 6], art:
    pair((x) => shape(`M${x(11)} 20L${x(11.5)} 9.5L${x(22)} 15z`, '#e67b96')) + oval(24, 26, 13.5, 12.5, '#f8a8bb') + eyes(18, 23.5) +
    oval(24, 29.5, 6, 4.3, '#e67b96') + pair((x) => oval(x(22), 29.5, 1, 1.5, '#8f3350')) + line('M21 35.8q3 1.8 6 0') },
  { name: 'owl', avoid: [], art:
    pair((x) => shape(`M${x(11)} 21L${x(11)} 8L${x(22)} 14z`, '#6d4a86')) + oval(24, 26, 13.5, 14, '#6d4a86') + oval(24, 34, 7.5, 5.8, '#cdb2dd') +
    pair((x) => dot(x(18), 22.5, 6, '#fff') + dot(x(18.6), 22.8, 3) + dot(x(18.6) + 1, 21.8, 1, '#fff')) + shape('M21.6 26.5h4.8l-2.4 4.5z', '#f7a72b') },
]

export interface Animal {
  name: string
  /** A picture address that works in an <img> and on a canvas. */
  src: string
}

const hash = (text: string) => [...text].reduce((h, c) => Math.imul(h ^ c.codePointAt(0)!, 16777619) >>> 0, 2166136261)

const cache = new WeakMap<Friend[], Map<string, Animal>>()

/**
 * Picks an animal and colour from each friend's id, so the choice looks random but is the same on
 * every device. Nobody shares an animal until all of them are taken.
 */
export function animalsFor(friends: Friend[]): Map<string, Animal> {
  const known = cache.get(friends)
  if (known) return known
  const uses = ANIMALS.map(() => 0)
  const taken = new Set<string>()
  const result = new Map<string, Animal>()
  for (const { id } of friends) {
    const h = hash(id)
    const fewest = Math.min(...uses)
    let a = h % ANIMALS.length
    while (uses[a] > fewest) a = (a + 1) % ANIMALS.length
    uses[a]++
    const { name, art, avoid } = ANIMALS[a]
    const options = COLOURS.filter((_, i) => !avoid.includes(i))
    const start = Math.floor(h / ANIMALS.length) % options.length
    const order = options.map((_, i) => options[(start + i) % options.length])
    const free = (key: string) => !taken.has(key)
    const colour = order.find((c) => free(c) && free(name + c)) ?? order.find((c) => free(name + c)) ?? order[0]
    taken.add(colour).add(name + colour)
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 48 48"><circle cx="24" cy="24" r="24" fill="${colour}"/><g transform="translate(24 24) scale(${FACE_SCALE}) translate(-24 -24)">${art}</g></svg>`
    result.set(id, { name, src: `data:image/svg+xml,${encodeURIComponent(svg)}` })
  }
  cache.set(friends, result)
  return result
}
