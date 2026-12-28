import { expect, test } from 'vitest'
import { animalsFor } from './animals'

const people = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `id-${i * 7919}`, name: `${i}`, archived: false }))
const picks = (n: number) => [...animalsFor(people(n)).values()]

test('nobody shares an animal in a group of up to 12, or a whole picture in a larger one', () => {
  expect(new Set(picks(12).map((a) => a.name)).size).toBe(12)
  expect(new Set(picks(40).map((a) => a.src)).size).toBe(40)
})

test('the same on every device, and unchanged when someone joins', () => {
  expect(picks(5)).toEqual(picks(5))
  expect(picks(9).slice(0, 5)).toEqual(picks(5))
})
