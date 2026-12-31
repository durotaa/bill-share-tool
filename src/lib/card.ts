import { explainDebt, leftOut, modeOf, netBalances, reasonsFor, settledByPayment, transfersFor } from './debts.js'
import { nameOf } from './friends.js'
import { formatMoney, sumShares } from './money.js'
import type { AppState, Debt, Minor } from './types.js'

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

/** Someone paying directly can have a zero balance and still need to pass money on. */
export function balanceText(state: AppState, balance: Minor, id: string, transfers: Debt[]): string {
  if (balance) return `${balance > 0 ? 'is owed' : 'owes'} ${formatMoney(Math.abs(balance), state.currency)}`
  return transfers.some((d) => d.fromId === id || d.toId === id) ? 'pays and gets the same' : 'settled'
}

/** Why people with debts aren't in the list of payments: they have settled, or it cancels out. */
export function leftOutNotes(state: AppState): string[] {
  const ids = leftOut(state)
  const note = (text: string, paid: boolean) => {
    const names = ids.filter((id) => settledByPayment(state, id) === paid).map((id) => nameOf(state, id))
    return names.length ? [`${text}: ${names.join(', ')}.`] : []
  }
  return [
    ...note('Already settled by payment', true),
    ...note('Not listed, because what they owe and are owed cancels out', false),
  ]
}

/** Each debt with the purchases and payments behind it. On a personal card, `me` is "you". */
function debtRows(state: AppState, debts: Debt[], me?: string): CardRow[] {
  const name = (id: string) => nameOf(state, id)
  const money = (n: Minor) => formatMoney(n, state.currency)
  const rows = debts.slice(0, MAX_DEBTS).flatMap((d): CardRow[] => {
    const why = explainDebt(d, state)
    const lines: Line[] = [
      ...why.purchases.map(({ purchase: p, amount }) => ({
        id: p.id, date: p.date, amount, text: `${p.description}, paid by ${p.payerId === me ? 'you' : name(p.payerId)}`,
      })),
      ...why.payments.map(({ payment: p, amount }) => ({
        id: p.id, date: p.date, amount, text: `Payment from ${p.fromId === me ? 'you' : name(p.fromId)}`,
      })),
    ]
    const reasons = toRows(sinceSettled(lines), money, 'sub')
    if (why.offset) reasons.push({ text: 'Adjusted for payments between others', amount: money(why.offset), kind: 'sub' })
    const text = `${d.fromId === me ? 'You owe' : `${name(d.fromId)} owes`} ${d.toId === me ? 'you' : name(d.toId)}`
    return [{ text, amount: money(d.amount) }, ...reasons]
  })
  if (debts.length > MAX_DEBTS) rows.push({ text: `${debts.length - MAX_DEBTS} more in the app`, amount: '', kind: 'sub' })
  return rows
}

export function groupCard(state: AppState): Card {
  const name = (id: string) => nameOf(state, id)
  const money = (n: Minor) => formatMoney(n, state.currency)
  const balances = netBalances(state)
  const transfers = transfersFor(state)
  const direct = reasonsFor(state)
  const sections: Card['sections'] = []

  if (transfers.length)
    sections.push({
      heading: 'Who pays whom',
      rows: [
        ...transfers.map((d): CardRow => ({
          text: `${name(d.fromId)} pays ${name(d.toId)}`,
          amount: money(d.amount),
          kind: 'main',
          people: [d.fromId, d.toId],
        })),
        ...leftOutNotes(state).map((text): CardRow => ({ text, amount: '', kind: 'sub' })),
      ],
    })

  if (transfers.length && direct.length) sections.push({ heading: 'Why?', rows: debtRows(state, direct) })

  sections.push({
    heading: 'Balances',
    rows: state.friends
      .filter((f) => !f.archived || balances.get(f.id))
      .map((f) => {
        const b = balances.get(f.id) ?? 0
        return {
          text: f.name,
          people: [f.id],
          amount: balanceText(state, b, f.id, transfers),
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

/** A card written to one person. Links stay open for a long time, so they may owe, be owed or be settled. */
export function personCard(state: AppState, id: string): Card {
  const mine = transfersFor(state).filter((d) => d.fromId === id || d.toId === id)
  const both = mine.some((d) => d.fromId === id) && mine.some((d) => d.toId === id)
  if (modeOf(state) === 'direct' || both || !mine.length) return listCard(state, id)
  const money = (n: Minor) => formatMoney(n, state.currency)
  const name = (other: string) => nameOf(state, other)
  const balances = netBalances(state)
  const owed = -(balances.get(id) ?? 0)
  const pays = owed > 0

  // Positive lines add to the total at the top; negative lines reduce it.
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
  ]
    .filter((l) => l.amount !== 0)
    .map((l) => (pays ? l : { ...l, amount: -l.amount }))

  return {
    label: `${name(id)}, you ${pays ? 'owe' : 'are owed'}`,
    total: money(Math.abs(owed)),
    sections: [
      {
        heading: pays ? 'Please pay' : 'Who pays you',
        rows: mine.map((d) => {
          const other = pays ? d.toId : d.fromId
          return { text: name(other), amount: money(d.amount), kind: 'main', people: [other] }
        }),
      },
      {
        heading: 'Why?',
        rows: [
          ...toRows(sinceSettled(lines), money),
          { text: pays ? 'You owe' : 'You are owed', amount: money(Math.abs(owed)), tone: pays ? 'debit' : 'credit' },
        ],
      },
    ],
  }
}

/** Someone may need to pay one person and be paid by another, so both are listed. */
function listCard(state: AppState, id: string): Card {
  const money = (n: Minor) => formatMoney(n, state.currency)
  const all = transfersFor(state)
  const out = all.filter((d) => d.fromId === id)
  const back = all.filter((d) => d.toId === id)
  const main = out.length ? out : back // What the total and the reasons are about.
  const name = nameOf(state, id)
  const why =
    modeOf(state) === 'direct' ? main : reasonsFor(state).filter((d) => d.fromId === id || d.toId === id)
  if (!main.length) return { label: `${name}, you are settled up`, total: money(0), sections: [] }
  const list = (debts: Debt[], other: 'fromId' | 'toId') =>
    debts.map((d): CardRow => ({ text: nameOf(state, d[other]), amount: money(d.amount), kind: 'main', people: [d[other]] }))
  return {
    label: `${name}, you ${out.length ? 'owe' : 'are owed'}`,
    total: money(main.reduce((sum, d) => sum + d.amount, 0)),
    sections: [
      ...(out.length ? [{ heading: 'Please pay', rows: list(out, 'toId') }] : []),
      ...(back.length ? [{ heading: 'Who pays you', rows: list(back, 'fromId') }] : []),
      { heading: 'Why?', rows: debtRows(state, why, id) },
    ],
  }
}
