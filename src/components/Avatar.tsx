import { animalsFor } from '../lib/animals'

/** Decorative: the person's name is always written beside it. */
export function Avatar({ state, id }: { state: { friends: { id: string }[] }; id: string }) {
  return <img className="avatar" src={animalsFor(state.friends).get(id)?.src} alt="" width={40} height={40} />
}
