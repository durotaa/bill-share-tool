import { useState, type FormEvent } from 'react'
import { nameOf } from '../lib/friends'
import { CURRENCIES, parseAmount, toInput } from '../lib/money'
import type { AppState, Payment } from '../lib/types'
import { AmountInput } from './AmountInput'
import { Modal } from './Modal'

interface Props {
  state: AppState
  payment: Payment
  isNew: boolean
  onSave: (p: Payment) => void
  onClose: () => void
}

export function PaymentForm({ state, payment, isNew, onSave, onClose }: Props) {
  const [amountText, setAmountText] = useState(toInput(payment.amount))
  const [date, setDate] = useState(payment.date)
  const [error, setError] = useState('')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const amount = parseAmount(amountText)
    if (!amount) return setError('Enter an amount above zero, such as 5,000.')
    if (!date) return setError('Choose a date.')
    onSave({ ...payment, amount, date })
  }

  return (
    <Modal title={isNew ? 'Mark as paid' : 'Edit payment'} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <p>
          {nameOf(state, payment.fromId)} paid {nameOf(state, payment.toId)}
          {isNew && '. Change the amount if only part was paid.'}
        </p>
        <div className="pair">
          <label>
            Amount ({CURRENCIES[state.currency].symbol.trim()})
            <AmountInput value={amountText} onChange={setAmountText} />
          </label>
          <label>
            Date
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          <button type="button" onClick={onClose}>Cancel</button>
          <button className="primary">{isNew ? 'Record payment' : 'Save changes'}</button>
        </div>
      </form>
    </Modal>
  )
}
