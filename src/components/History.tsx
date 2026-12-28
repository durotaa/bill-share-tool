import type { Commit } from '../App'
import { nameOf } from '../lib/friends'
import { formatMoney, sumShares } from '../lib/money'
import type { AppState, Payment, Purchase } from '../lib/types'
import { Avatar } from './Avatar'
import { useConfirm } from './Confirm'

interface Props {
  state: AppState
  commit: Commit
  onEditPurchase: (p: Purchase) => void
  onEditPayment: (p: Payment) => void
}

const showDate = (date: string) =>
  new Date(`${date}T00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

export function History({ state, commit, onEditPurchase, onEditPayment }: Props) {
  const confirm = useConfirm()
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
      edit: () => onEditPurchase(p),
      remove: async () => {
        const yes = await confirm({
          title: 'Delete this purchase?',
          detail: `${p.description}, ${money(p.amount)}, paid by ${name(p.payerId)}. Everyone's balances will be recalculated without it.`,
          action: 'Delete purchase',
          danger: true,
        })
        if (yes)
          commit((s) => ({ ...s, purchases: s.purchases.filter((x) => x.id !== p.id) }), `Deleted ${p.description}`)
      },
    })),
    ...state.payments.map((p) => ({
      id: p.id,
      date: p.date,
      amount: p.amount,
      by: p.fromId,
      title: `${name(p.fromId)} paid ${name(p.toId)}`,
      detail: 'Payment',
      edit: () => onEditPayment(p),
      remove: async () => {
        const yes = await confirm({
          title: 'Delete this payment?',
          detail: `${name(p.fromId)} paid ${name(p.toId)} ${money(p.amount)}. That amount will count as owed again.`,
          action: 'Delete payment',
          danger: true,
        })
        if (yes) commit((s) => ({ ...s, payments: s.payments.filter((x) => x.id !== p.id) }), 'Deleted payment')
      },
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
                  <div className="row-actions">
                    <button className="link" aria-label={`Edit ${e.title}`} onClick={e.edit}>Edit</button>
                    <button className="link danger" aria-label={`Delete ${e.title}`} onClick={e.remove}>Delete</button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}
