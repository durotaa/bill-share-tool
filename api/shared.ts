import { json } from '../server/auth.js'
import { database } from '../server/db.js'
import { groupCard, personCard } from '../src/lib/card.js'
import { netBalances } from '../src/lib/debts.js'
import { isToken, type SharedCard } from '../src/lib/links.js'
import { parseState } from '../src/lib/storage.js'

/** The same answer for wrong, disabled and deleted links, so nothing can be learned from it. */
const gone = () => json({ error: 'This link is not active.' }, 404)

/** Open to anyone with a working link. Sends only what the card shows. */
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get('token')
  if (!isToken(token)) return gone()
  try {
    const sql = await database()
    const [row] = await sql`
      select l.person_id, g.data from share_links l join ledger g on g.id = 1
      where l.token = ${token} and l.slot is not null`
    if (!row) return gone()
    const state = parseState(JSON.stringify(row.data))
    const personId: string | null = row.person_id
    if (personId && !state.friends.some((f) => f.id === personId)) return gone()
    const card = personId ? personCard(state, personId) : groupCard(state)
    // Once nobody owes anything, there is nothing more to show than that.
    const settled = [...netBalances(state).values()].every((b) => !b)
    const shared: SharedCard = {
      card: settled ? { ...card, sections: [] } : card,
      friends: state.friends.map(({ id }) => ({ id })),
    }
    return json(shared)
  } catch (error) {
    console.error('Shared card failed', error)
    return json({ error: 'Could not load.' }, 500)
  }
}
