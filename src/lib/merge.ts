import { uniqueNames } from './friends'
import type { AppState } from './types'

/** JSON with sorted keys, because the database does not keep key order. */
export const canonical = (value: unknown): string | undefined =>
  JSON.stringify(value, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v,
  )

const same = (a: unknown, b: unknown) => canonical(a) === canonical(b)

function mergeRows<T extends { id: string }>(base: T[], mine: T[], theirs: T[]): T[] {
  const find = (rows: T[], id: string) => rows.find((r) => r.id === id)
  const ids = new Set([...theirs, ...mine].map((r) => r.id))
  return [...ids].flatMap((id) => {
    const [b, m, t] = [find(base, id), find(mine, id), find(theirs, id)]
    if (same(m, b)) return t ?? []
    if (same(t, b)) return m ?? []
    return m ?? t ?? [] // Both changed it: an edit beats a deletion, then the later save wins.
  })
}

/** Combines two people's changes since `base`, the last version they shared. */
export function merge(base: AppState, mine: AppState, theirs: AppState): AppState {
  const purchases = mergeRows(base.purchases, mine.purchases, theirs.purchases)
  const payments = mergeRows(base.payments, mine.payments, theirs.payments)
  const friends = mergeRows(base.friends, mine.friends, theirs.friends)

  const owner = same(mine.owner, base.owner) ? theirs.owner : mine.owner

  // One person may have removed a friend just as another logged something for them.
  const needed = new Set([
    ...(owner ? [owner.id] : []),
    ...purchases.flatMap((p) => [p.payerId, ...Object.keys(p.shares)]),
    ...payments.flatMap((p) => [p.fromId, p.toId]),
  ])
  for (const f of [...mine.friends, ...theirs.friends, ...base.friends])
    if (needed.has(f.id) && !friends.some((x) => x.id === f.id)) friends.push(f)

  const exactShares = Boolean(mine.exactShares) !== Boolean(base.exactShares) ? mine.exactShares : theirs.exactShares
  const mode = mine.mode !== base.mode ? mine.mode : theirs.mode

  return uniqueNames({
    version: 1,
    currency: mine.currency !== base.currency ? mine.currency : theirs.currency,
    ...(exactShares === undefined ? {} : { exactShares }),
    ...(mode === undefined ? {} : { mode }),
    ...(owner ? { owner } : {}),
    friends,
    purchases,
    payments,
  })
}
