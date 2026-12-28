import { newId } from './storage'
import type { AppState } from './types'

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

export const nameOf = (state: AppState, id: string) => state.friends.find((f) => f.id === id)?.name ?? 'Unknown'

/** Why a name can't be used, or null if it can. */
export function nameProblem(state: AppState, name: string, exceptId?: string): string | null {
  if (!name.trim()) return 'Enter a name.'
  const clash = state.friends.find((f) => f.id !== exceptId && same(f.name, name))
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

export const hasHistory = (state: AppState, id: string) =>
  state.purchases.some((p) => p.payerId === id || Object.hasOwn(p.shares, id)) ||
  state.payments.some((p) => p.fromId === id || p.toId === id)

const AVATAR_COLOURS = ['#f9c55f', '#9fb4ff', '#8bd9bb', '#ffad94', '#d9b3f5', '#8fd3ec', '#f6a9c4', '#c9d86f']

/** Initials on a colour set by the person's place in the list, so it is the same everywhere. */
export function avatarOf(state: AppState, id: string): { initials: string; colour: string } {
  const words = nameOf(state, id).trim().split(/\s+/)
  const initials = [...words[0]][0] + (words.length > 1 ? [...words.at(-1)!][0] : '')
  const index = Math.max(0, state.friends.findIndex((f) => f.id === id))
  return { initials: initials.toUpperCase(), colour: AVATAR_COLOURS[index % AVATAR_COLOURS.length] }
}
