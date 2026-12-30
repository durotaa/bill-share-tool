import { expect, test } from 'vitest'
import { initialState, parseState } from './storage'

test('starting state', () => {
  const s = initialState()
  expect(s.friends.map((f) => f.name)).toEqual(['Chinedu', 'Aisha', 'Tunde'])
  expect(s.currency).toBe('NGN')
  expect(parseState(JSON.stringify(s))).toEqual(s)
})

test('rejects files that are unrelated or would break the sums', () => {
  const s = initialState()
  const [a, b] = s.friends
  const purchase = {
    id: 'p', description: 'Rice', date: '2026-01-01', amount: 100, payerId: a.id, split: 'equal', shares: { [b.id]: 100 },
  }
  const load = (change: object) => () => parseState(JSON.stringify({ ...s, ...change }))
  expect(load({ purchases: [purchase] })).not.toThrow()
  expect(() => parseState('nope')).toThrow()
  expect(() => parseState('null')).toThrow()
  expect(load({ purchases: [{ ...purchase, amount: 101 }] })).not.toThrow() // A rounding gap is allowed.
  expect(load({ purchases: [{ ...purchase, amount: 1.5 }] })).toThrow()
  expect(load({ purchases: [{ ...purchase, shares: {} }] })).toThrow()
  expect(load({ purchases: [{ ...purchase, payerId: 'ghost' }] })).toThrow()
  expect(load({ purchases: [purchase, purchase] })).toThrow()
  expect(load({ friends: [null] })).toThrow()
  expect(load({ payments: [{ id: 'y', date: '2026-01-01', amount: 5, fromId: a.id, toId: a.id }] })).toThrow()
})

test('new accounts pay directly; older data loads without being switched', () => {
  const s = initialState()
  expect(s.mode).toBe('direct')
  const { mode: _, ...old } = s
  expect(parseState(JSON.stringify(old))).toEqual(old)
  expect(() => parseState(JSON.stringify({ ...s, mode: 'other' }))).toThrow()
})
