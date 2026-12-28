import { nameOf } from '../lib/friends'
import type { AppState } from '../lib/types'

const COLOURS = 8

/** Initials on a colour set by the person's place in the list, so it stays the same everywhere. */
export function Avatar({ state, id }: { state: AppState; id: string }) {
  const words = nameOf(state, id).trim().split(/\s+/)
  const initials = [...words[0]][0] + (words.length > 1 ? [...words.at(-1)!][0] : '')
  const index = state.friends.findIndex((f) => f.id === id)
  return (
    <span className={`avatar c${Math.max(0, index) % COLOURS}`} aria-hidden="true">
      {initials.toUpperCase()}
    </span>
  )
}
