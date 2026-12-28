import { avatarOf } from '../lib/friends'
import type { AppState } from '../lib/types'

export function Avatar({ state, id }: { state: AppState; id: string }) {
  const { initials, colour } = avatarOf(state, id)
  return <span className="avatar" style={{ background: colour }} aria-hidden="true">{initials}</span>
}
