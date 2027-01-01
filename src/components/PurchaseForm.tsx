import { useState, type FormEvent } from 'react'
import type { Commit } from '../App'
import { defaultPayer } from '../lib/friends'
import { CURRENCIES, formatMoney, parseAmount, splitEqually, toInput } from '../lib/money'
import { newId, today } from '../lib/storage'
import type { AppState, Purchase } from '../lib/types'
import { AddFriend } from './AddFriend'
import { AmountInput } from './AmountInput'
import { Avatar } from './Avatar'
import { Modal } from './Modal'

interface Props {
  state: AppState
  commit: Commit
  /** The purchase being edited. Left out when adding a new one. */
  purchase?: Purchase
  onSave: (p: Purchase) => void
  onClose: () => void
}

export function PurchaseForm({ state, commit, purchase, onSave, onClose }: Props) {
  // Archived people appear only when they are already part of this purchase.
  const isYou = (id: string) => id === state.owner?.id
  const people = state.friends
    .filter((f) => !f.archived || f.id === purchase?.payerId || (purchase && Object.hasOwn(purchase.shares, f.id)))
    .sort((a, b) => Number(isYou(b.id)) - Number(isYou(a.id)))
  const [description, setDescription] = useState(purchase?.description ?? '')
  const [amountText, setAmountText] = useState(purchase ? toInput(purchase.amount) : '')
  const [date, setDate] = useState(purchase?.date ?? today())
  const [payerId, setPayerId] = useState(purchase?.payerId ?? defaultPayer(state))
  const [selected, setSelected] = useState(() => new Set(Object.keys(purchase?.shares ?? {})))
  const [split, setSplit] = useState<Purchase['split']>(purchase?.split ?? 'custom')
  const [custom, setCustom] = useState<Record<string, string>>(() =>
    purchase?.split === 'custom'
      ? Object.fromEntries(Object.entries(purchase.shares).map(([id, share]) => [id, toInput(share)]))
      : {},
  )
  const [error, setError] = useState('')

  const money = (n: number) => formatMoney(n, state.currency)
  const amount = parseAmount(amountText)
  const ids = people.map((f) => f.id).filter((id) => selected.has(id))
  const equal = amount && split === 'equal' ? splitEqually(amount, ids) : {}
  const entered = ids.reduce((sum, id) => sum + (parseAmount(custom[id] ?? '') ?? 0), 0)
  const remaining = (amount ?? 0) - entered

  const payer = people.find((f) => f.id === payerId)?.name ?? 'The payer'
  const gapMessage =
    remaining === 0
      ? 'The shares match the total.'
      : remaining > 0
        ? `${money(remaining)} left${state.exactShares ? ' to assign.' : `. If you save now, ${payer} covers it.`}`
        : `${money(-remaining)} over the total.${state.exactShares ? '' : ` If you save now, ${payer} gets the extra.`}`

  const toggle = (id: string) => {
    const next = new Set(selected)
    if (!next.delete(id)) next.add(id)
    setSelected(next)
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!description.trim()) return setError('Say what was bought.')
    if (!amount) return setError('Enter an amount above zero, such as 9,000 or 9,000.50.')
    if (!date) return setError('Choose a date.')
    if (!payerId) return setError('Choose who paid.')
    if (!ids.length) return setError('Choose at least one person it was for.')
    let shares = equal
    if (split === 'custom') {
      const parsed = ids.map((id) => [id, parseAmount(custom[id] ?? '')] as const)
      const missing = parsed.find(([, share]) => !share)
      if (missing) {
        const name = people.find((f) => f.id === missing[0])!.name
        return setError(`Enter ${name}'s share, or untick them if it wasn't for them.`)
      }
      if (state.exactShares && remaining !== 0)
        return setError(
          `The shares are ${money(Math.abs(remaining))} ${remaining > 0 ? 'short of' : 'over'} the total. Fix them, or turn off this rule in Settings.`,
        )
      shares = Object.fromEntries(parsed) as Record<string, number>
    } else if (Object.values(shares).some((share) => !share)) {
      return setError('That amount is too small to split between this many people.')
    }
    onSave({ id: purchase?.id ?? newId(), description: description.trim(), date, amount, payerId, split, shares })
  }

  return (
    <Modal title={purchase ? 'Edit purchase' : 'Add purchase'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <label>
          What was bought?
          <input value={description} maxLength={100} autoFocus onChange={(e) => setDescription(e.target.value)} />
        </label>
        <div className="pair">
          <label>
            Total ({CURRENCIES[state.currency].symbol.trim()})
            <AmountInput value={amountText} onChange={setAmountText} />
          </label>
          <label>
            Date
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>
        <label>
          Who paid?
          <select value={payerId} onChange={(e) => setPayerId(e.target.value)}>
            {!payerId && <option value="">Choose someone</option>}
            {people.map((f) => (
              <option key={f.id} value={f.id}>{f.name}{isYou(f.id) && ' (you)'}</option>
            ))}
          </select>
          {!state.owner && <span className="muted">Add your name in Settings to be chosen automatically.</span>}
        </label>

        <fieldset>
          <legend>Who was it for?</legend>
          <button
            type="button"
            className="link"
            onClick={() => setSelected(new Set(ids.length === people.length ? [] : people.map((f) => f.id)))}
          >
            {ids.length === people.length ? 'Clear all' : 'Select everyone'}
          </button>
          <ul className="people">
            {people.map((f) => (
              <li key={f.id}>
                <label className="check">
                  <input type="checkbox" checked={selected.has(f.id)} onChange={() => toggle(f.id)} />
                  <Avatar state={state} id={f.id} />
                  <span>{f.name}{isYou(f.id) && ' (you)'}</span>
                </label>
                {selected.has(f.id) &&
                  (split === 'custom' ? (
                    <AmountInput
                      className="share"
                      aria-label={`${f.name}'s share`}
                      value={custom[f.id] ?? ''}
                      onChange={(text) => setCustom({ ...custom, [f.id]: text })}
                    />
                  ) : (
                    amount && <span className="money">{money(equal[f.id])}</span>
                  ))}
              </li>
            ))}
          </ul>
          <AddFriend state={state} commit={commit} onAdded={(id) => setSelected(new Set(selected).add(id))} />
        </fieldset>

        <fieldset className="split">
          <legend>How is it split?</legend>
          <label className="check">
            <input type="radio" name="split" checked={split === 'custom'} onChange={() => setSplit('custom')} />
            Custom amounts
          </label>
          <label className="check">
            <input type="radio" name="split" checked={split === 'equal'} onChange={() => setSplit('equal')} />
            Equally
          </label>
          {split === 'custom' && amount && (
            <p className="muted" aria-live="polite">
              {gapMessage}
            </p>
          )}
        </fieldset>

        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          <button type="button" onClick={onClose}>Cancel</button>
          <button className="primary">{purchase ? 'Save changes' : 'Add purchase'}</button>
        </div>
      </form>
    </Modal>
  )
}
