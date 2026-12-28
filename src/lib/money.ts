import type { Minor } from './types.js'

/** Every currency listed here has 100 minor units. */
export const CURRENCIES: Record<string, { symbol: string; label: string }> = {
  NGN: { symbol: '₦', label: 'Naira (₦)' },
  USD: { symbol: '$', label: 'US dollar ($)' },
  GBP: { symbol: '£', label: 'Pound (£)' },
  EUR: { symbol: '€', label: 'Euro (€)' },
  GHS: { symbol: 'GH₵', label: 'Ghana cedi (GH₵)' },
  KES: { symbol: 'KSh ', label: 'Kenyan shilling (KSh)' },
  ZAR: { symbol: 'R', label: 'Rand (R)' },
}

const MAX_MINOR = 1e13

/** Reads "9000", "9,000" or "9,000.50". Returns null for anything unclear or not above zero. */
export function parseAmount(text: string): Minor | null {
  const t = text.trim()
  if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d{1,2})?$/.test(t)) return null
  const [whole, fraction = ''] = t.replaceAll(',', '').split('.')
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  return minor > 0 && minor <= MAX_MINOR ? minor : null
}

function decimals(minor: Minor): string {
  const abs = Math.abs(minor)
  const whole = Math.floor(abs / 100).toLocaleString('en-GB')
  const rest = abs % 100
  return rest ? `${whole}.${String(rest).padStart(2, '0')}` : whole
}

export function formatMoney(minor: Minor, currency: string): string {
  const symbol = CURRENCIES[currency]?.symbol ?? ''
  return `${minor < 0 ? '−' : ''}${symbol}${decimals(minor)}`
}

/** Keeps only digits and one decimal point with up to two places, as someone types or pastes. */
export function cleanAmount(text: string): string {
  const [whole, ...rest] = text.replace(/[^\d.]/g, '').split('.')
  return rest.length ? `${whole}.${rest.join('').slice(0, 2)}` : whole
}

/** Text suitable for putting back into an amount field. */
export const toInput = (minor: Minor): string => decimals(minor)

export const sumShares = (shares: Record<string, Minor>): Minor => Object.values(shares).reduce((a, b) => a + b, 0)

/** Splits evenly; leftover units go one at a time to the earliest ids. */
export function splitEqually(amount: Minor, ids: string[]): Record<string, Minor> {
  if (!ids.length) return {}
  const base = Math.floor(amount / ids.length)
  const extra = amount % ids.length
  return Object.fromEntries(ids.map((id, i) => [id, base + (i < extra ? 1 : 0)]))
}
