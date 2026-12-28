import { nameOf } from '../lib/friends'
import { formatMoney, sumShares } from '../lib/money'
import type { AppState, Purchase } from '../lib/types'
import { Avatar } from './Avatar'

const showDate = (date: string) =>
  new Date(`${date}T00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

/** Read-only on purpose: entries are checked before saving and then can't be changed. */
export function History({ state }: { state: AppState }) {
  const name = (id: string) => nameOf(state, id)
  const money = (n: number) => formatMoney(n, state.currency)

  const gapNote = (p: Purchase) => {
    const gap = p.amount - sumShares(p.shares)
    if (!gap) return ''
    return gap > 0 ? `. ${name(p.payerId)} covered the other ${money(gap)}` : `. Shares are ${money(-gap)} over the total`
  }

  // Newest first; entries on the same date show the latest added first.
  const entries = [
    ...state.purchases.map((p) => ({
      id: p.id,
      date: p.date,
      amount: p.amount,
      by: p.payerId,
      title: p.description,
      detail:
        p.split === 'equal'
          ? `${name(p.payerId)} paid, split equally between ${Object.keys(p.shares).map(name).join(', ')}`
          : `${name(p.payerId)} paid for ${Object.entries(p.shares).map(([id, s]) => `${name(id)} (${money(s)})`).join(', ')}${gapNote(p)}`,
    })),
    ...state.payments.map((p) => ({
      id: p.id,
      date: p.date,
      amount: p.amount,
      by: p.fromId,
      title: `${name(p.fromId)} paid ${name(p.toId)}`,
      detail: 'Payment',
    })),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))

  return (
    <section>
      <h2>History</h2>
      {!entries.length && <p className="muted">Purchases and payments will appear here.</p>}
      {[...new Set(entries.map((e) => e.date))].map((date) => (
        <div key={date}>
          <h3>{showDate(date)}</h3>
          <ul className="history">
            {entries.filter((e) => e.date === date).map((e) => (
              <li key={e.id}>
                <Avatar state={state} id={e.by} />
                <div>
                  <div className="heading">
                    <b>{e.title}</b>
                    <span className="money">{money(e.amount)}</span>
                  </div>
                  <p className="muted">{e.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}
