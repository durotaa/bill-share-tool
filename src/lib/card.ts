import { directDebts, explainDebt, netBalances, simplify } from './debts'
import { nameOf } from './friends'
import { formatMoney, sumShares } from './money'
import type { AppState, Minor } from './types'

export interface CardRow {
  text: string
  amount: string
  /** Smaller text under the main line. */
  detail?: string
  tone?: 'credit' | 'debit'
  /** main: a headline row. sub: an indented explanation. */
  kind?: 'main' | 'sub'
  /** Friend ids whose initials appear beside the row. */
  people?: string[]
}

export interface Card {
  label: string
  total: string
  sections: { heading: string; rows: CardRow[] }[]
}

const MAX_REASONS = 6
const MAX_DEBTS = 12

interface Line {
  id: string
  date: string
  text: string
  detail?: string
  amount: Minor
}

/** Drops older lines that had already cancelled out to zero, so cards don't repeat settled history. */
export function sinceSettled(lines: Line[]): Line[] {
  const sorted = [...lines].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
  let running = 0
  let start = 0
  sorted.forEach((line, i) => {
    running += line.amount
    if (running === 0) start = i + 1
  })
  return sorted.slice(start)
}

/** Keeps the newest lines and totals the rest, so the card always adds up. */
function toRows(lines: Line[], money: (n: Minor) => string, kind?: 'sub'): CardRow[] {
  const hidden = lines.length > MAX_REASONS ? lines.slice(0, lines.length - MAX_REASONS + 1) : []
  const rows: CardRow[] = lines
    .slice(hidden.length)
    .map((l) => ({ text: l.text, detail: l.detail, amount: money(l.amount), kind }))
  if (hidden.length)
    rows.unshift({
      text: `${hidden.length} earlier items`,
      amount: money(hidden.reduce((sum, l) => sum + l.amount, 0)),
      kind,
    })
  return rows
}

export function groupCard(state: AppState): Card {
  const name = (id: string) => nameOf(state, id)
  const money = (n: Minor) => formatMoney(n, state.currency)
  const balances = netBalances(state)
  const transfers = simplify(balances)
  const direct = directDebts(state)
  const sections: Card['sections'] = []

  if (transfers.length)
    sections.push({
      heading: 'Who pays whom',
      rows: transfers.map((d) => ({
        text: `${name(d.fromId)} pays ${name(d.toId)}`,
        amount: money(d.amount),
        kind: 'main',
        people: [d.fromId, d.toId],
      })),
    })

  if (transfers.length && direct.length) {
    const rows = direct.slice(0, MAX_DEBTS).flatMap((d): CardRow[] => {
      const why = explainDebt(d, state)
      const lines: Line[] = [
        ...why.purchases.map(({ purchase: p, amount }) => ({
          id: p.id, date: p.date, amount, text: `${p.description}, paid by ${name(p.payerId)}`,
        })),
        ...why.payments.map(({ payment: p, amount }) => ({
          id: p.id, date: p.date, amount, text: `Payment from ${name(p.fromId)}`,
        })),
      ]
      const reasons = toRows(sinceSettled(lines), money, 'sub')
      if (why.offset) reasons.push({ text: 'Adjusted for payments between others', amount: money(why.offset), kind: 'sub' })
      return [{ text: `${name(d.fromId)} owes ${name(d.toId)}`, amount: money(d.amount) }, ...reasons]
    })
    if (direct.length > MAX_DEBTS) rows.push({ text: `${direct.length - MAX_DEBTS} more in the app`, amount: '', kind: 'sub' })
    sections.push({ heading: 'Why?', rows })
  }

  sections.push({
    heading: 'Balances',
    rows: state.friends
      .filter((f) => !f.archived || balances.get(f.id))
      .map((f) => {
        const b = balances.get(f.id) ?? 0
        return {
          text: f.name,
          people: [f.id],
          amount: b > 0 ? `is owed ${money(b)}` : b < 0 ? `owes ${money(-b)}` : 'settled',
          tone: b > 0 ? 'credit' : b < 0 ? 'debit' : undefined,
        }
      }),
  })

  return {
    label: transfers.length ? 'Left to settle' : 'Everyone is settled up',
    total: money(transfers.reduce((sum, d) => sum + d.amount, 0)),
    sections,
  }
}

/** A card for one person who needs to pay, written to them. */
export function personCard(state: AppState, id: string): Card {
  const money = (n: Minor) => formatMoney(n, state.currency)
  const name = (other: string) => nameOf(state, other)
  const owed = -(netBalances(state).get(id) ?? 0)

  // Positive lines add to what they owe; negative lines reduce it.
  const lines: Line[] = [
    ...state.purchases.flatMap((p): Line[] => {
      const share = p.shares[id] ?? 0
      const paid = p.payerId === id
      if (!share && !paid) return []
      return [{
        id: p.id,
        date: p.date,
        text: p.description,
        detail: paid
          ? `You paid ${money(p.amount)}${share ? `, and your share was ${money(share)}` : ' for others'}`
          : `Your share, paid by ${name(p.payerId)}`,
        amount: share - (paid ? sumShares(p.shares) : 0),
      }]
    }),
    ...state.payments.flatMap((p): Line[] => {
      if (p.fromId === id) return [{ id: p.id, date: p.date, text: `You paid ${name(p.toId)}`, amount: -p.amount }]
      if (p.toId === id) return [{ id: p.id, date: p.date, text: `${name(p.fromId)} paid you`, amount: p.amount }]
      return []
    }),
  ].filter((l) => l.amount !== 0)

  return {
    label: `${name(id)}, you owe`,
    total: money(owed),
    sections: [
      {
        heading: 'Please pay',
        rows: simplify(netBalances(state))
          .filter((d) => d.fromId === id)
          .map((d) => ({ text: name(d.toId), amount: money(d.amount), kind: 'main', people: [d.toId] })),
      },
      {
        heading: 'Why?',
        rows: [...toRows(sinceSettled(lines), money), { text: 'You owe', amount: money(owed), tone: 'debit' }],
      },
    ],
  }
}
