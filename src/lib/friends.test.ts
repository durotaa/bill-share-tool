import { expect, test } from 'vitest'
import { addFriend, defaultPayer, matchOwner, setOwner } from './friends'
import { initialState, parseState } from './storage'

const s = initialState()
const [, aisha] = s.friends
const you = (state: typeof s) => state.friends.find((f) => f.id === state.owner!.id)!

test('a friend listed under the first or full name becomes the owner', () => {
  expect(matchOwner(s, ' aisha ', 'Bello')?.id).toBe(aisha.id)
  expect(matchOwner(s, 'Olu', 'Bello')).toBeUndefined()
  const full = { ...s, friends: [...s.friends, { id: 'x', name: 'Aisha Bello', archived: false }] }
  expect(matchOwner(full, 'Aisha', 'Bello')?.id).toBe('x')
  const next = setOwner(s, 'Aisha ', ' Bello')
  expect(next.owner).toEqual({ id: aisha.id, firstName: 'Aisha', lastName: 'Bello' })
  expect(next.friends).toEqual(s.friends)
  expect(parseState(JSON.stringify(next))).toEqual(next)
})

test('removing that friend first still carries their history over', () => {
  const removed = { ...s, friends: s.friends.map((f) => (f.id === aisha.id ? { ...f, archived: true } : f)) }
  const next = setOwner(removed, 'Aisha', 'Bello')
  expect(you(next)).toEqual({ id: aisha.id, name: 'Aisha', archived: false })
  expect(defaultPayer(next)).toBe(aisha.id)
})

test('new purchases start with the owner, and with nobody until they are known', () => {
  expect(defaultPayer(s)).toBe('')
  const next = setOwner(s, 'Olu', 'Bello')
  expect(next.friends).toHaveLength(4)
  expect(defaultPayer(next)).toBe(next.owner!.id)
  expect(addFriend(next, 'olu')).toEqual({ error: "Olu is you, so there's no need to add yourself." })
})

test('changing the name keeps the same person, even if it matches a friend', () => {
  const first = setOwner(s, 'Olu', 'Bello')
  const next = setOwner(first, 'Aisha', 'Bello')
  expect(next.owner!.id).toBe(first.owner!.id)
  expect(you(next).name).toBe('Aisha Bello') // A friend already goes by Aisha.
  expect(next.friends).toHaveLength(4)
})

test('an owner missing from the people in the sums is refused', () => {
  const owner = { id: 'ghost', firstName: 'A', lastName: 'B' }
  expect(() => parseState(JSON.stringify({ ...s, owner }))).toThrow()
})
