import { netBalances, simplify } from './debts'
import { formatMoney } from './money'
import type { AppState } from './types'

/** Plain text for pasting into a group chat. */
export function summaryText(state: AppState): string {
  const name = (id: string) => state.friends.find((f) => f.id === id)?.name ?? 'Unknown'
  const debts = simplify(netBalances(state))
  if (!debts.length) return 'Everyone is settled up.'
  const lines = debts.map((d) => `${name(d.fromId)} pays ${name(d.toId)} ${formatMoney(d.amount, state.currency)}`)
  return ['To settle up:', ...lines].join('\n')
}
