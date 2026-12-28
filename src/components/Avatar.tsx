import { animalsFor } from '../lib/animals'
import type { AppState } from '../lib/types'

/** Decorative: the person's name is always written beside it. */
export function Avatar({ state, id }: { state: AppState; id: string }) {
  return <img className="avatar" src={animalsFor(state.friends).get(id)?.src} alt="" width={40} height={40} />
}
