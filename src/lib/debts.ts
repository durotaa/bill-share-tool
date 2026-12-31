import { sumShares } from './money.js'
import type { AppState, Debt, Minor, Mode, Payment, Purchase } from './types.js'

type Ledger = Pick<AppState, 'friends' | 'purchases' | 'payments'>

export const modeOf = (state: Pick<AppState, 'mode'>): Mode => state.mode ?? 'fewest'

/** The payments people are asked to make, in the mode this account uses. */
export const transfersFor = (state: AppState): Debt[] =>
  modeOf(state) === 'direct' ? pairDebts(state) : fewestTransfers(state)

/** The debts shown as the reasons for those payments. */
export const reasonsFor = (state: AppState): Debt[] => pairDebts(state)

/** People with debts who aren't asked to pay or be paid, because their debts cancel out. */
export function leftOut(state: AppState): string[] {
  const involved = (debts: Debt[]) => new Set(debts.flatMap((d) => [d.fromId, d.toId]))
  const listed = involved(transfersFor(state))
  return listed.size ? [...involved(reasonsFor(state))].filter((id) => !listed.has(id)) : []
}

/** Whether the last thing to change someone's balance was a payment, rather than a purchase. */
export function settledByPayment({ friends, purchases, payments }: Ledger, id: string): boolean {
  const changes = (ledger: Partial<Ledger>) =>
    netBalances({ friends, purchases: [], payments: [], ...ledger }).get(id) !== 0
  // Ids start with the time of logging, so the highest is the latest.
  const latest = (rows: { id: string }[]) => rows.reduce((max, r) => (r.id > max ? r.id : max), '')
  const paid = latest(payments.filter((p) => changes({ payments: [p] })))
  return paid > latest(purchases.filter((p) => changes({ purchases: [p] })))
}

/** Positive: the group owes them. Negative: they owe the group. */
export function netBalances({ friends, purchases, payments }: Ledger): Map<string, Minor> {
  const net = new Map(friends.map((f) => [f.id, 0]))
  const add = (id: string, amount: Minor) => net.set(id, (net.get(id) ?? 0) + amount)
  for (const p of purchases) {
    // Credited with the shares, not the total, so any rounding gap stays with the payer.
    add(p.payerId, sumShares(p.shares))
    for (const [id, share] of Object.entries(p.shares)) add(id, -share)
  }
  for (const p of payments) {
    add(p.fromId, p.amount)
    add(p.toId, -p.amount)
  }
  return net
}

const EXACT_LIMIT = 12

/** The fewest transfers that clear every balance (exact up to 12 unsettled people). */
export function simplify(balances: Map<string, Minor>): Debt[] {
  const open = [...balances].filter(([, amount]) => amount !== 0)
  const groups = open.length <= EXACT_LIMIT ? zeroSumGroups(open) : [open]
  return groups.flatMap(matchLargest)
}

/**
 * A group of k people who balance out needs at most k-1 transfers, so the more
 * separate groups we find, the fewer transfers are needed overall.
 */
function zeroSumGroups(open: [string, Minor][]): [string, Minor][][] {
  const size = 1 << open.length
  const sum = new Array<number>(size).fill(0)
  const best = new Array<number>(size).fill(0)
  for (let mask = 1; mask < size; mask++) {
    const low = 31 - Math.clz32(mask & -mask)
    sum[mask] = sum[mask & (mask - 1)] + open[low][1]
    let max = 0
    for (let i = 0; i < open.length; i++) {
      if (mask & (1 << i)) max = Math.max(max, best[mask ^ (1 << i)])
    }
    best[mask] = max + (sum[mask] === 0 ? 1 : 0)
  }

  const groups: [string, Minor][][] = []
  let mask = size - 1
  while (mask) {
    if (sum[mask] === 0) groups.push([])
    const target = best[mask] - (sum[mask] === 0 ? 1 : 0)
    const next = open.findIndex((_, i) => mask & (1 << i) && best[mask ^ (1 << i)] === target)
    groups[groups.length - 1].push(open[next])
    mask ^= 1 << next
  }
  return groups
}

function matchLargest(group: [string, Minor][]): Debt[] {
  const left = group.map(([id, amount]) => ({ id, amount }))
  const debts: Debt[] = []
  for (;;) {
    const creditor = left.reduce((a, b) => (b.amount > a.amount ? b : a))
    const debtor = left.reduce((a, b) => (b.amount < a.amount ? b : a))
    const amount = Math.min(creditor.amount, -debtor.amount)
    if (amount <= 0) return debts
    debts.push({ fromId: debtor.id, toId: creditor.id, amount })
    creditor.amount -= amount
    debtor.amount += amount
  }
}

/**
 * Everything in the order it was logged, which is what ids start with. Dates can't be used, as they
 * can be set to any day, and a payment must not affect purchases logged after it.
 */
const inOrder = (purchases: Purchase[], payments: Payment[]) =>
  [...purchases, ...payments].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))

/**
 * The fewest transfers, except that people who have cleared their bill get a fresh start: what they
 * buy next stays between the people in that purchase, and isn't mixed with bills others still have open.
 *
 * Each pool holds balances that may be combined with each other. A purchase involving someone who
 * has cleared starts a new pool; any other joins the pool its people are already in.
 */
export function fewestTransfers({ purchases, payments }: Pick<Ledger, 'purchases' | 'payments'>): Debt[] {
  let pools: Map<string, Minor>[] = []
  const cleared = new Set<string>()
  const change = (pool: Map<string, Minor>, id: string, amount: Minor) => {
    const next = (pool.get(id) ?? 0) + amount
    if (next) pool.set(id, next)
    else pool.delete(id)
  }
  const send = (pool: Map<string, Minor>, from: string, to: string, amount: Minor) => {
    change(pool, from, amount)
    change(pool, to, -amount)
  }

  for (const entry of inOrder(purchases, payments)) {
    if ('shares' in entry) {
      const changes = [...netBalances({ friends: [], purchases: [entry], payments: [] })].filter(([, amount]) => amount)
      if (!changes.length) continue // Bought only for themselves.
      const known = (pool: Map<string, Minor>) => changes.filter(([id]) => pool.has(id)).length
      let pool = pools.length ? pools.reduce((best, p) => (known(p) > known(best) ? p : best)) : undefined
      if (!pool || changes.some(([id]) => cleared.has(id))) pools.push((pool = new Map()))
      for (const [id, amount] of changes) {
        change(pool, id, amount)
        cleared.delete(id)
      }
    } else {
      const { fromId: from, toId: to } = entry
      // What this pair was asked to pay each other in each pool.
      const asked = pools.flatMap((pool) =>
        pool.has(from) && pool.has(to)
          ? simplify(pool).flatMap((d) =>
              d.fromId === from && d.toId === to
                ? [{ pool, amount: d.amount }]
                : d.fromId === to && d.toId === from
                  ? [{ pool, amount: -d.amount }]
                  : [],
            )
          : [],
      )
      // The other way round was already taken off the amount shown, so it is used up first.
      let left = entry.amount
      for (const a of asked) {
        if (a.amount > 0) continue
        send(a.pool, from, to, a.amount)
        left -= a.amount
      }
      for (const a of asked) {
        if (a.amount < 0) continue
        const amount = Math.min(left, a.amount)
        send(a.pool, from, to, amount)
        left -= amount
      }
      if (left) {
        // Not a payment this mode asked for, so the bills of these two are combined to count all of it.
        const joined = new Map<string, Minor>()
        const theirs = pools.filter((p) => p.has(from) || p.has(to))
        for (const p of theirs) for (const [id, amount] of p) change(joined, id, amount)
        send(joined, from, to, left)
        pools = [...pools.filter((p) => !theirs.includes(p)), joined]
      }
      for (const id of [from, to]) if (!pools.some((p) => p.has(id))) cleared.add(id)
    }
    pools = pools.filter((p) => p.size)
  }

  // One line for each pair, with opposite amounts offset.
  const totals = new Map<string, Debt>()
  for (const d of pools.flatMap(simplify)) {
    const back = totals.get(`${d.toId} ${d.fromId}`)
    const same = totals.get(`${d.fromId} ${d.toId}`)
    if (back) back.amount -= d.amount
    else if (same) same.amount += d.amount
    else totals.set(`${d.fromId} ${d.toId}`, { ...d })
  }
  return [...totals.values()]
    .filter((d) => d.amount)
    .map((d) => (d.amount > 0 ? d : { fromId: d.toId, toId: d.fromId, amount: -d.amount }))
}

/**
 * What each person owes each other person, for paying directly. A payment made
 * directly only changes the debt between those two people.
 *
 * A payment made with the fewest transfers may have covered debts to others, so
 * anything beyond what the payer owed the receiver comes off the payer's other
 * debts and the receiver's other credits. That way nobody is asked to pay twice.
 */
export function pairDebts({ friends, purchases, payments }: Ledger): Debt[] {
  const ids = friends.map((f) => f.id)
  const index = new Map(ids.map((id, i) => [id, i]))
  const owes = ids.map(() => ids.map(() => 0))
  const add = (a: number, b: number, amount: Minor) => {
    if (a === b) return
    owes[a][b] += amount
    owes[b][a] -= amount
  }
  const net = (a: number) => owes[a].reduce((sum, x) => sum + x, 0)

  for (const entry of inOrder(purchases, payments)) {
    if ('shares' in entry) {
      for (const [id, share] of Object.entries(entry.shares)) add(index.get(id)!, index.get(entry.payerId)!, share)
      continue
    }
    const from = index.get(entry.fromId)!
    const to = index.get(entry.toId)!
    if (entry.mode === 'direct') {
      add(from, to, -entry.amount)
      continue
    }
    const covered = Math.min(entry.amount, Math.max(0, owes[from][to]))
    add(from, to, -covered)
    let extra = entry.amount - covered
    const move = (creditor: number, debtor: number) => {
      if (creditor === to || debtor === from) return
      const amount = Math.min(extra, owes[from][creditor], owes[debtor][to])
      if (amount <= 0) return
      add(from, creditor, -amount)
      add(debtor, to, -amount)
      add(debtor, creditor, amount) // Nothing to add when they are the same person.
      extra -= amount
    }
    ids.forEach((_, i) => move(i, i)) // First, people who sit between the two.
    ids.forEach((_, creditor) => ids.forEach((_, debtor) => move(creditor, debtor)))
    add(from, to, -extra) // Paid more than was owed, so the receiver now owes it back.

    // The app said everyone was settled at this point, so nothing older may come back.
    if (ids.every((_, i) => net(i) === 0)) owes.forEach((row) => row.fill(0))
  }

  return ids.flatMap((fromId, a) =>
    ids.flatMap((toId, b) => (owes[a][b] > 0 ? [{ fromId, toId, amount: owes[a][b] }] : [])),
  )
}

export interface Explanation {
  /** Positive amounts add to the debt; negative amounts reduce it. */
  purchases: { purchase: Purchase; amount: Minor }[]
  payments: { payment: Payment; amount: Minor }[]
  /** Part of the debt changed by cancelling circles through other people. */
  offset: Minor
}

export function explainDebt(debt: Debt, { purchases, payments }: Ledger): Explanation {
  const { fromId, toId } = debt
  const fromPurchases = purchases.flatMap((purchase) => {
    const amount =
      purchase.payerId === toId
        ? (purchase.shares[fromId] ?? 0)
        : purchase.payerId === fromId
          ? -(purchase.shares[toId] ?? 0)
          : 0
    return amount ? [{ purchase, amount }] : []
  })
  const fromPayments = payments.flatMap((payment) => {
    if (payment.fromId === fromId && payment.toId === toId) return [{ payment, amount: -payment.amount }]
    if (payment.fromId === toId && payment.toId === fromId) return [{ payment, amount: payment.amount }]
    return []
  })
  const total = [...fromPurchases, ...fromPayments].reduce((sum, x) => sum + x.amount, 0)
  return { purchases: fromPurchases, payments: fromPayments, offset: debt.amount - total }
}
