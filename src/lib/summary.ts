import { personCard } from './card'
import { transfersFor } from './debts'
import { formatMoney } from './money'
import type { AppState } from './types'

/** Plain text for pasting into a group chat. */
export function summaryText(state: AppState): string {
  const name = (id: string) => state.friends.find((f) => f.id === id)?.name ?? 'Unknown'
  const debts = transfersFor(state)
  if (!debts.length) return 'Everyone is settled up.'
  const lines = debts.map((d) => `${name(d.fromId)} pays ${name(d.toId)} ${formatMoney(d.amount, state.currency)}`)
  return ['To settle up:', ...lines].join('\n')
}

/** A message to one person who needs to pay, with the same reasons as their card. */
export function personText(state: AppState, id: string): string {
  const { sections } = personCard(state, id)
  const pay = sections[0]
  const why = sections[sections.length - 1]
  const name = state.friends.find((f) => f.id === id)?.name ?? 'there'
  const reasons = why.rows.map((r) => `${r.text}: ${r.amount}${r.detail ? ` (${r.detail})` : ''}`)
  return [
    `Hi ${name}, to settle up please pay:`,
    ...pay.rows.map((r) => `${r.text}: ${r.amount}`),
    '',
    'How it adds up:',
    ...reasons,
  ].join('\n')
}
