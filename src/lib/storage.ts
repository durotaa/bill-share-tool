import { CURRENCIES } from './money.js' // The extension is needed because the server also loads this file.
import type { AppState } from './types.js'

export const STORAGE_KEY = 'bill-share'
const STARTING_PEOPLE = ['Chinedu', 'Aisha', 'Tunde']

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10)

/** Today in the user's own time zone, as YYYY-MM-DD. */
export function today(): string {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

export const initialState = (): AppState => ({
  version: 1,
  currency: 'NGN',
  mode: 'direct',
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

  const mode = (v: unknown) => v === undefined || v === 'direct' || v === 'fewest'
  const ids = new Set(s.friends.map((f) => f?.id))
  const valid =
    Object.hasOwn(CURRENCIES, s.currency) &&
    (s.exactShares === undefined || typeof s.exactShares === 'boolean') &&
    mode(s.mode) &&
    (s.owner === undefined ||
      (ids.has(s.owner?.id) && text(s.owner.firstName) && typeof s.owner.lastName === 'string')) &&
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
        shares.length > 0 &&
        shares.every(([id, share]) => ids.has(id) && money(share))
      )
    }) &&
    s.payments.every(
      (p) =>
        date(p.date) && money(p.amount) && mode(p.mode) && ids.has(p.fromId) && ids.has(p.toId) && p.fromId !== p.toId,
    )
  if (!valid) throw new Error('This backup is damaged, so it was not loaded.')
  return s
}

/** The shared online ledger's copy in this browser, kept apart from signed-out use. */
export type Place = 'browser' | 'online'
export const storageKey = (place: Place) => (place === 'online' ? `${STORAGE_KEY}:online` : STORAGE_KEY)

export interface Saved {
  state: AppState
  /** The online version this copy is based on; 0 if there is none. */
  revision: number
  /** What was online at that version, used to combine changes. */
  base: AppState | null
}

export function parseSaved(json: string, place: Place): Saved {
  if (place === 'browser') return { state: parseState(json), revision: 0, base: null }
  const saved = JSON.parse(json) as Saved
  if (!Number.isSafeInteger(saved?.revision) || !saved.base) throw new Error('Damaged copy')
  return {
    revision: saved.revision,
    state: parseState(JSON.stringify(saved.state)),
    base: parseState(JSON.stringify(saved.base)),
  }
}

export function loadSaved(place: Place): { saved: Saved | null; problem?: string } {
  const key = storageKey(place)
  let text: string | null = null
  try {
    text = localStorage.getItem(key)
    return { saved: text ? parseSaved(text, place) : null }
  } catch {
    if (text === null) return { saved: null, problem: 'This browser is blocking storage, so nothing will be saved here.' }
    try {
      localStorage.setItem(`${key}-damaged-${today()}`, text)
    } catch {
      /* The original is still in place until the next save. */
    }
    return {
      saved: null,
      problem:
        place === 'online'
          ? 'The copy in this browser could not be read, so the online copy was used instead.'
          : 'Your saved data could not be read, so the app started fresh. Import your latest backup in Settings.',
    }
  }
}

/** Returns false if the browser refused to save. */
export function writeSaved(place: Place, saved: Saved): boolean {
  try {
    localStorage.setItem(storageKey(place), JSON.stringify(place === 'online' ? saved : saved.state))
    return true
  } catch {
    return false
  }
}

export function removeSaved(place: Place) {
  try {
    localStorage.removeItem(storageKey(place))
  } catch {
    /* Nothing was stored. */
  }
}
