import { CURRENCIES } from './money'
import type { AppState } from './types'

export const STORAGE_KEY = 'bill-share'
const STARTING_PEOPLE = ['Chinedu', 'Aisha', 'Tunde', 'Ngozi', 'Efe']

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10)

/** Today in the user's own time zone, as YYYY-MM-DD. */
export function today(): string {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

export const initialState = (): AppState => ({
  version: 1,
  currency: 'NGN',
  friends: STARTING_PEOPLE.map((name) => ({ id: newId(), name, archived: false })),
  purchases: [],
  payments: [],
})

/** Reads saved or imported JSON, throwing if anything would make the sums wrong. */
export function parseState(json: string): AppState {
  let s: AppState
  try {
    s = JSON.parse(json)
  } catch {
    throw new Error('This file is not a Bill Share backup.')
  }
  const text = (v: unknown) => typeof v === 'string' && v.length > 0
  const money = (v: unknown) => Number.isSafeInteger(v) && (v as number) > 0
  const date = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
  const unique = (rows: { id: string }[]) =>
    rows.every((r) => text(r?.id)) && new Set(rows.map((r) => r.id)).size === rows.length

  if (s?.version !== 1 || ![s.friends, s.purchases, s.payments].every(Array.isArray))
    throw new Error('This file is not a Bill Share backup.')

  const ids = new Set(s.friends.map((f) => f?.id))
  const valid =
    Object.hasOwn(CURRENCIES, s.currency) &&
    [s.friends, s.purchases, s.payments].every(unique) &&
    s.friends.every((f) => text(f.name) && typeof f.archived === 'boolean') &&
    s.purchases.every((p) => {
      if (!p.shares || typeof p.shares !== 'object') return false
      const shares = Object.entries(p.shares)
      return (
        text(p.description) &&
        date(p.date) &&
        money(p.amount) &&
        ids.has(p.payerId) &&
        (p.split === 'equal' || p.split === 'custom') &&
        shares.every(([id, share]) => ids.has(id) && money(share)) &&
        shares.reduce((sum, [, share]) => sum + share, 0) === p.amount
      )
    }) &&
    s.payments.every(
      (p) => date(p.date) && money(p.amount) && ids.has(p.fromId) && ids.has(p.toId) && p.fromId !== p.toId,
    )
  if (!valid) throw new Error('This backup is damaged, so it was not loaded.')
  return s
}

export function loadState(): { state: AppState; problem?: string } {
  let saved: string | null = null
  try {
    saved = localStorage.getItem(STORAGE_KEY)
    return { state: saved ? parseState(saved) : initialState() }
  } catch {
    if (saved === null)
      return { state: initialState(), problem: 'This browser is blocking storage, so nothing will be saved.' }
    try {
      localStorage.setItem(`${STORAGE_KEY}-damaged-${today()}`, saved)
    } catch {
      /* The original is still in place until the next save. */
    }
    return {
      state: initialState(),
      problem: 'Your saved data could not be read, so the app started fresh. Import your latest backup in Settings.',
    }
  }
}

/** Returns false if the browser refused to save. */
export function saveState(state: AppState): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}
