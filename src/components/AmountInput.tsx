import type { InputHTMLAttributes } from 'react'
import { cleanAmount, parseAmount, toInput } from '../lib/money'

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> {
  value: string
  onChange: (text: string) => void
}

/** Accepts numbers only, and adds thousands separators when you leave the field. */
export function AmountInput({ value, onChange, ...rest }: Props) {
  return (
    <input
      {...rest}
      inputMode="decimal"
      autoComplete="off"
      value={value}
      onChange={(e) => onChange(cleanAmount(e.target.value))}
      onBlur={() => {
        const amount = parseAmount(value)
        if (amount) onChange(toInput(amount))
      }}
    />
  )
}
