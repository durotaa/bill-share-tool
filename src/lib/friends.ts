import { newId } from './storage.js'
import type { AppState, Friend } from './types.js'

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

export const nameOf = (state: AppState, id: string) => state.friends.find((f) => f.id === id)?.name ?? 'Unknown'

/** Why a name can't be used, or null if it can. */
export function nameProblem(state: AppState, name: string, exceptId?: string): string | null {
  if (!name.trim()) return 'Enter a name.'
  const clash = state.friends.find((f) => f.id !== exceptId && same(f.name, name))
  if (clash && clash.id === state.owner?.id) return `${clash.name} is you, so there's no need to add yourself.`
  return clash ? `${clash.name} is already on the list.` : null
}

/** Adds someone, or brings them back if they were archived. */
export function addFriend(state: AppState, name: string): { next: AppState; id: string } | { error: string } {
  const archived = state.friends.find((f) => f.archived && same(f.name, name))
  if (archived) {
    const friends = state.friends.map((f) => (f === archived ? { ...f, archived: false } : f))
    return { next: { ...state, friends }, id: archived.id }
  }
  const error = nameProblem(state, name)
  if (error) return { error }
  const id = newId()
  return { next: { ...state, friends: [...state.friends, { id, name: name.trim(), archived: false }] }, id }
}

/**
 * Someone already listed under the owner's full or first name, who will become the owner so that
 * their history carries over. Includes people who were removed but still have history.
 */
export const matchOwner = (state: AppState, firstName: string, lastName: string): Friend | undefined =>
  [`${firstName.trim()} ${lastName.trim()}`, firstName]
    .flatMap((name) => state.friends.filter((f) => same(f.name, name)).sort((a, b) => Number(a.archived) - Number(b.archived)))
    .at(0)

/** Records whose account this is. They are kept with everyone else, but not shown as a friend. */
export function setOwner(state: AppState, firstName: string, lastName: string): AppState {
  const [first, last] = [firstName.trim(), lastName.trim()]
  const id = state.owner?.id ?? matchOwner(state, first, last)?.id ?? newId()
  const others = state.friends.filter((f) => f.id !== id)
  // Shown by first name, unless a friend has the same one.
  const name = others.some((f) => same(f.name, first)) ? `${first} ${last}` : first
  const you: Friend = { id, name, archived: false }
  const friends = others.length < state.friends.length ? state.friends.map((f) => (f.id === id ? you : f)) : [...others, you]
  return { ...state, friends, owner: { id, firstName: first, lastName: last } }
}

/** Who a new purchase starts with as the payer, or '' if the owner isn't known or was archived. */
export const defaultPayer = (state: AppState): string =>
  state.friends.find((f) => f.id === state.owner?.id && !f.archived)?.id ?? ''

export const hasHistory = (state: AppState, id: string) =>
  state.purchases.some((p) => p.payerId === id || Object.hasOwn(p.shares, id)) ||
  state.payments.some((p) => p.fromId === id || p.toId === id)
