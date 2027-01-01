import { expect, test } from 'vitest'
import { addFriend, defaultPayer, matchOwner, nameProblem, setOwner, uniqueNames } from './friends'
import { initialState, parseState } from './storage'

const s = initialState()
const [, aisha] = s.friends
const names = (state: typeof s) => state.friends.map((f) => f.name)
const save = (state: typeof s, firstName: string, displayName = firstName, lastName = '') => {
  const result = setOwner(state, { firstName, lastName, displayName })
  if ('error' in result) throw new Error(result.error)
  return result.next
}

test('a friend listed under the display name becomes the owner', () => {
  expect(matchOwner(s, ' aisha ')?.id).toBe(aisha.id)
  expect(matchOwner(s, 'Olu')).toBeUndefined()
  const next = save(s, 'Aisha ', 'Aisha', ' Bello')
  expect(next.owner).toEqual({ id: aisha.id, firstName: 'Aisha', lastName: 'Bello' })
  expect(next.friends).toEqual(s.friends)
  expect(parseState(JSON.stringify(next))).toEqual(next)
})

test('removing that friend first still carries their history over', () => {
  const removed = { ...s, friends: s.friends.map((f) => (f.id === aisha.id ? { ...f, archived: true } : f)) }
  const next = save(removed, 'Aisha')
  expect(next.friends).toEqual(s.friends)
  expect(defaultPayer(next)).toBe(aisha.id)
})

test('new purchases start with the owner, and with nobody until they are known', () => {
  expect(defaultPayer(s)).toBe('')
  const next = save(s, 'Olu')
  expect(next.friends).toHaveLength(4)
  expect(defaultPayer(next)).toBe(next.owner!.id)
})

test('the last name is optional; the first and display names are not', () => {
  expect(parseState(JSON.stringify(save(s, 'Olu'))).owner!.lastName).toBe('')
  expect(() => save(s, ' ', 'Olu')).toThrow('first name')
  expect(() => save(s, 'Olu', ' ')).toThrow('display name')
})

test('the display name is what shows, and is never shared', () => {
  const next = save(s, 'Olu', 'Chief')
  expect(names(next)).toEqual([...names(s), 'Chief'])
  // Sharing a first name is fine, because only the display name shows.
  const renamed = save(next, 'Aisha', 'Chief')
  expect(renamed.owner).toMatchObject({ id: next.owner!.id, firstName: 'Aisha' })
  expect(() => save(next, 'Olu', ' tunde ')).toThrow('already on the list')
  expect(nameProblem(next, 'CHIEF')).toContain('your own display name')
  expect(addFriend(next, 'chief')).toHaveProperty('error')
  expect(nameProblem({ ...s, friends: [{ id: 'x', name: 'Sir Burr', archived: true }] }, 'sir   burr')).toBeTruthy()
})

test('repeated names are numbered, and the owner keeps theirs', () => {
  const friend = (id: string, name: string) => ({ id, name, archived: false })
  const friends = [friend('a', 'Tunde'), friend('b', 'tunde'), friend('c', 'Tunde 2'), friend('d', 'Tunde')]
  expect(names(uniqueNames({ ...s, friends }))).toEqual(['Tunde', 'tunde 3', 'Tunde 2', 'Tunde 4'])
  const owner = { id: 'd', firstName: 'Tunde', lastName: '' }
  expect(names(uniqueNames({ ...s, friends, owner })).at(-1)).toBe('Tunde')
  expect(uniqueNames(s)).toEqual(s)
})

test('an owner missing from the people in the sums is refused', () => {
  const owner = { id: 'ghost', firstName: 'A', lastName: 'B' }
  expect(() => parseState(JSON.stringify({ ...s, owner }))).toThrow()
})
