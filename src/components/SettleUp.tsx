import { useState } from 'react'
import { balanceText, leftOutNotes } from '../lib/card'
import { explainDebt, modeOf, netBalances, reasonsFor, transfersFor } from '../lib/debts'
import { nameOf } from '../lib/friends'
import { formatMoney } from '../lib/money'
import { summaryText } from '../lib/summary'
import type { AppState, Debt } from '../lib/types'
import { Avatar } from './Avatar'

interface Props {
  state: AppState
  onSettle: (d: Debt) => void
  onShare: () => void
}

export function SettleUp({ state, onSettle, onShare }: Props) {
  const [copied, setCopied] = useState<{ text: string; ok: boolean } | null>(null)
  const name = (id: string) => nameOf(state, id)
  const money = (n: number) => formatMoney(n, state.currency)

  if (!state.purchases.length && !state.payments.length)
    return (
      <section>
        <h2>Nothing logged yet</h2>
        <p className="muted">Add your first purchase, and this page will show who should pay whom.</p>
      </section>
    )

  const balances = netBalances(state)
  const direct = modeOf(state) === 'direct'
  const transfers = transfersFor(state)
  const reasons = reasonsFor(state)
  const text = summaryText(state)
  const largest = Math.max(1, ...[...balances.values()].map(Math.abs))

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied({ text, ok: true })
    } catch {
      setCopied({ text, ok: false })
    }
  }

  return (
    <>
      <section>
        <h2>{transfers.length ? 'Who should pay whom' : 'Everyone is settled up'}</h2>
        <div className="buttons">
          <button className="primary share-button" onClick={onShare}>Share card</button>
          <button onClick={copy}>{copied?.ok && copied.text === text ? 'Copied' : 'Copy summary'}</button>
        </div>
        {copied && !copied.ok && (
          <label>
            Your browser blocked copying. Select this text instead:
            <textarea readOnly rows={5} value={text} onFocus={(e) => e.target.select()} />
          </label>
        )}
        {transfers.length > 0 && (
          <ul className="transfers">
            {transfers.map((d) => (
              <li key={d.fromId + d.toId}>
                <span className="who">
                  <span className="flow" aria-hidden="true">
                    <Avatar state={state} id={d.fromId} />
                    <svg viewBox="0 0 24 24"><path d="M3 12h17m-6-6 6 6-6 6" /></svg>
                    <Avatar state={state} id={d.toId} />
                  </span>
                  <span><b>{name(d.fromId)}</b> pays <b>{name(d.toId)}</b></span>
                </span>
                <span className="money big">{money(d.amount)}</span>
                <button onClick={() => onSettle(d)}>Mark as paid</button>
              </li>
            ))}
          </ul>
        )}
        {leftOutNotes(state).map((note) => <p key={note} className="muted">{note}</p>)}
      </section>

      {reasons.length > 0 && (
        <section>
          <h2>Why?</h2>
          <p className="muted">
            {direct
              ? 'Open a payment to see the purchases behind it.'
              : 'These are the debts from actual purchases. The payments above clear all of them.'}
          </p>
          {reasons.map((d) => {
            const why = explainDebt(d, state)
            return (
              <details key={d.fromId + d.toId}>
                <summary>
                  <span>{name(d.fromId)} owes {name(d.toId)}</span>
                  <span className="money">{money(d.amount)}</span>
                </summary>
                <ul className="reasons">
                  {why.purchases.map(({ purchase, amount }) => (
                    <li key={purchase.id}>
                      <span>{purchase.description}, paid by {name(purchase.payerId)}</span>
                      <span className="money">{money(amount)}</span>
                    </li>
                  ))}
                  {why.payments.map(({ payment, amount }) => (
                    <li key={payment.id}>
                      <span>Payment from {name(payment.fromId)}</span>
                      <span className="money">{money(amount)}</span>
                    </li>
                  ))}
                  {why.offset !== 0 && (
                    <li>
                      <span>Adjusted for payments between other people</span>
                      <span className="money">{money(why.offset)}</span>
                    </li>
                  )}
                </ul>
              </details>
            )
          })}
        </section>
      )}

      <section>
        <h2>Balances</h2>
        {transfers.some((d) => transfers.some((e) => e.fromId === d.toId)) && (
          <p className="muted">What each person is owed, minus what they owe.</p>
        )}
        <ul className="rows">
          {state.friends
            .filter((f) => !f.archived || balances.get(f.id))
            .map((f) => {
              const b = balances.get(f.id) ?? 0
              return (
                <li key={f.id} className="balance">
                  <span className="person"><Avatar state={state} id={f.id} />{f.name}</span>
                  <span className={b > 0 ? 'money credit' : b < 0 ? 'money debit' : 'muted'}>
                    {balanceText(state, b, f.id, transfers)}
                  </span>
                  <span className="bar" aria-hidden="true">
                    <i className={b < 0 ? 'owes' : 'owed'} style={{ width: `${(Math.abs(b) / largest) * 50}%` }} />
                  </span>
                </li>
              )
            })}
        </ul>
      </section>
    </>
  )
}
