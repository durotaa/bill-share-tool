import { expect, test } from 'vitest'
import { merge } from './merge'
import { initialState, parseState } from './storage'
import type { AppState, Purchase } from './types'

const base = initialState()
const [a, b, c] = base.friends.map((f) => f.id)
const buy = (id: string, amount = 100, to = b): Purchase => ({
  id, description: id, date: '2026-01-01', amount, payerId: a, split: 'equal', shares: { [to]: amount },
})
const having = (s: AppState, ...purchases: Purchase[]): AppState => ({ ...s, purchases })

test('separate additions, edits and deletions all apply', () => {
  const start = having(base, buy('keep'), buy('edit'), buy('drop'))
  const mine = having(start, buy('keep'), buy('edit', 250), buy('drop'), buy('mine'))
  const theirs = having(start, buy('keep'), buy('edit'), buy('theirs'))
  const result = merge(start, mine, theirs).purchases
  expect(Object.fromEntries(result.map((p) => [p.id, p.amount]))).toEqual({ keep: 100, edit: 250, theirs: 100, mine: 100 })
})

test('the same purchase edited twice stays whole; an edit beats a deletion', () => {
  const start = having(base, buy('x'))
  expect(merge(start, having(base, buy('x', 200)), having(base, buy('x', 300))).purchases).toEqual([buy('x', 200)])
  expect(merge(start, having(base), having(base, buy('x', 300))).purchases).toEqual([buy('x', 300)])
})

test('the shares setting survives combining, whoever changed it', () => {
  const on = { ...base, exactShares: true }
  expect(merge(base, on, having(base, buy('x'))).exactShares).toBe(true)
  expect(merge(base, having(base, buy('x')), on).exactShares).toBe(true)
  expect(merge(on, { ...on, exactShares: false }, on).exactShares).toBe(false)
  expect(merge(base, base, base)).toEqual(base)
})

test('a friend removed while being used in a new purchase is kept', () => {
  const theirs = { ...base, friends: base.friends.filter((f) => f.id !== c) }
  const result = merge(base, having(base, buy('x', 100, c)), theirs)
  expect(result.friends.some((f) => f.id === c)).toBe(true)
  expect(() => parseState(JSON.stringify(result))).not.toThrow()
})

test('the settling mode survives combining, whoever changed it', () => {
  const { mode: _, ...old } = base // Saved before the setting existed.
  const on: AppState = { ...old, mode: 'direct' }
  expect(merge(old, on, having(old, buy('x'))).mode).toBe('direct')
  expect(merge(old, having(old, buy('x')), on).mode).toBe('direct')
  expect(merge(old, old, old)).toEqual(old)
})

test('the owner survives combining, and stays on the friends list', () => {
  const owner = { id: c, firstName: 'Tunde', lastName: 'Bello' }
  const mine: AppState = { ...base, owner }
  const theirs = { ...having(base, buy('x')), friends: base.friends.filter((f) => f.id !== c) }
  for (const result of [merge(base, mine, theirs), merge(base, theirs, mine)]) {
    expect(result.owner).toEqual(owner)
    expect(result.purchases).toHaveLength(1)
    expect(() => parseState(JSON.stringify(result))).not.toThrow()
  }
})

test('the same name added on two phones offline ends up unique', () => {
  const add = (id: string): AppState => ({ ...base, friends: [...base.friends, { id, name: 'Ngozi', archived: false }] })
  expect(merge(base, add('m'), add('t')).friends.slice(3)).toEqual([
    { id: 't', name: 'Ngozi', archived: false },
    { id: 'm', name: 'Ngozi 2', archived: false },
  ])
})
