import { newId } from './storage.js'
import type { AppState, Friend } from './types.js'

const tidy = (name: string) => name.trim().replace(/\s+/g, ' ')
const same = (a: string, b: string) => tidy(a).toLowerCase() === tidy(b).toLowerCase()

export const nameOf = (state: AppState, id: string) => state.friends.find((f) => f.id === id)?.name ?? 'Unknown'

/** Why a name can't be used, or null if it can. */
export function nameProblem(state: AppState, name: string, exceptId?: string): string | null {
  if (!name.trim()) return 'Enter a name.'
  const clash = state.friends.find((f) => f.id !== exceptId && same(f.name, name))
  if (clash && clash.id === state.owner?.id) return `${clash.name} is your own display name. Choose another.`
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
  return { next: { ...state, friends: [...state.friends, { id, name: tidy(name), archived: false }] }, id }
}

/**
 * Someone already listed under the owner's display name, who will become the owner so that their
 * history carries over. Only the first time: after that, a friend's name can't be taken.
 */
export const matchOwner = (state: AppState, displayName: string): Friend | undefined =>
  state.owner ? undefined : state.friends.find((f) => same(f.name, displayName))

/** Records whose account this is. They are kept with everyone else, but not shown as a friend. */
export function setOwner(
  state: AppState,
  names: { firstName: string; lastName: string; displayName: string },
): { next: AppState } | { error: string } {
  const firstName = tidy(names.firstName)
  const name = tidy(names.displayName)
  if (!firstName) return { error: 'Enter your first name.' }
  if (!name) return { error: 'Enter a display name.' }
  const id = state.owner?.id ?? matchOwner(state, name)?.id ?? newId()
  const error = nameProblem(state, name, id)
  if (error) return { error: `${error} Choose another display name.` }
  const you: Friend = { id, name, archived: false }
  const listed = state.friends.some((f) => f.id === id)
  const friends = listed ? state.friends.map((f) => (f.id === id ? you : f)) : [...state.friends, you]
  return { next: { ...state, friends, owner: { id, firstName, lastName: tidy(names.lastName) } } }
}

/** Numbers any repeated name, such as when two phones add the same one offline. The owner keeps theirs. */
export function uniqueNames(state: AppState): AppState {
  const you = state.friends.filter((f) => f.id === state.owner?.id)
  const taken = you.map((f) => f.name)
  const friends = state.friends.map((f) => {
    if (you.includes(f)) return f
    let name = f.name
    for (let i = 2; taken.some((t) => same(t, name)) || (i > 2 && state.friends.some((o) => same(o.name, name))); i++)
      name = `${f.name} ${i}`
    taken.push(name)
    return name === f.name ? f : { ...f, name }
  })
  return { ...state, friends }
}

/** Who a new purchase starts with as the payer, or '' if the owner isn't known or was archived. */
export const defaultPayer = (state: AppState): string =>
  state.friends.find((f) => f.id === state.owner?.id && !f.archived)?.id ?? ''

export const hasHistory = (state: AppState, id: string) =>
  state.purchases.some((p) => p.payerId === id || Object.hasOwn(p.shares, id)) ||
  state.payments.some((p) => p.fromId === id || p.toId === id)
