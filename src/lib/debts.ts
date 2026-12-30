import { sumShares } from './money.js'
import type { AppState, Debt, Minor, Mode, Payment, Purchase } from './types.js'

type Ledger = Pick<AppState, 'friends' | 'purchases' | 'payments'>

export const modeOf = (state: Pick<AppState, 'mode'>): Mode => state.mode ?? 'fewest'

/** The payments people are asked to make, in the mode this account uses. */
export const transfersFor = (state: AppState): Debt[] =>
  modeOf(state) === 'direct' ? pairDebts(state) : simplify(netBalances(state))

/** The debts shown as the reasons for those payments. */
export const reasonsFor = (state: AppState): Debt[] =>
  modeOf(state) === 'direct' ? pairDebts(state) : directDebts(state)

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

/** Who owes whom from actual purchases, offset only within each pair. */
export function directDebts({ friends, purchases, payments }: Ledger): Debt[] {
  const ids = friends.map((f) => f.id)
  const index = new Map(ids.map((id, i) => [id, i]))
  const owes = ids.map(() => ids.map(() => 0))
  const add = (from: string, to: string, amount: Minor) => {
    const a = index.get(from)!
    const b = index.get(to)!
    if (a === b) return
    owes[a][b] += amount
    owes[b][a] -= amount
  }
  for (const p of purchases) {
    for (const [id, share] of Object.entries(p.shares)) add(id, p.payerId, share)
  }
  for (const p of payments) add(p.fromId, p.toId, -p.amount)

  // A simplified payment may go to someone the payer never owed directly, which
  // leaves debts running in a circle. Removing them changes nobody's balance.
  if (payments.length) cancelCircles(owes)

  return ids.flatMap((fromId, a) =>
    ids.flatMap((toId, b) => (owes[a][b] > 0 ? [{ fromId, toId, amount: owes[a][b] }] : [])),
  )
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

  // Ids start with the time of logging. Dates can't be used, as they can be set to any day,
  // and a payment must not affect purchases logged after it.
  const entries = [...purchases, ...payments].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  for (const entry of entries) {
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

function cancelCircles(owes: number[][]) {
  for (let circle = findCircle(owes); circle; circle = findCircle(owes)) {
    const edges = circle.map((from, i) => [from, circle![(i + 1) % circle!.length]])
    const amount = Math.min(...edges.map(([a, b]) => owes[a][b]))
    for (const [a, b] of edges) {
      owes[a][b] -= amount
      owes[b][a] += amount
    }
  }
}

function findCircle(owes: number[][]): number[] | null {
  const done = new Set<number>()
  const path: number[] = []
  const visit = (node: number): number[] | null => {
    const at = path.indexOf(node)
    if (at >= 0) return path.slice(at)
    if (done.has(node)) return null
    path.push(node)
    for (let next = 0; next < owes.length; next++) {
      if (owes[node][next] > 0) {
        const found = visit(next)
        if (found) return found
      }
    }
    path.pop()
    done.add(node)
    return null
  }
  for (let i = 0; i < owes.length; i++) {
    const found = visit(i)
    if (found) return found
  }
  return null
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
