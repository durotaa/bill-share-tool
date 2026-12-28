import { useState, type FormEvent } from 'react'
import type { Commit } from '../App'
import { CURRENCIES } from '../lib/money'
import type { AppState } from '../lib/types'

interface Props {
  state: AppState
  commit: Commit
  signedIn: boolean
}

/** Choices that take effect only once saved. */
export function Preferences({ state, commit, signedIn }: Props) {
  // Holds only what has been changed here, so updates from others still show through.
  const [draft, setDraft] = useState<{ currency?: string; exactShares?: boolean }>({})
  const currency = draft.currency ?? state.currency
  const exactShares = draft.exactShares ?? Boolean(state.exactShares)
  const changed = currency !== state.currency || exactShares !== Boolean(state.exactShares)

  const save = (e: FormEvent) => {
    e.preventDefault()
    if (!changed) return
    commit((s) => ({ ...s, currency, exactShares }), 'Settings saved')
    setDraft({})
  }

  return (
    <section>
      <h2>Preferences</h2>
      <form className="stack" onSubmit={save}>
        <label>
          Show amounts in
          <select
            value={currency}
            aria-describedby="currency-note"
            onChange={(e) => setDraft({ ...draft, currency: e.target.value })}
          >
            {Object.entries(CURRENCIES).map(([code, c]) => <option key={code} value={code}>{c.label}</option>)}
          </select>
          <span id="currency-note" className="muted">This changes the symbol only. It does not convert amounts.</span>
        </label>
        <div>
          <label className="toggle">
            <span>Shares must add up to the total</span>
            <input
              type="checkbox"
              role="switch"
              checked={exactShares}
              aria-describedby="shares-note"
              onChange={(e) => setDraft({ ...draft, exactShares: e.target.checked })}
            />
          </label>
          <p id="shares-note" className="muted">
            {exactShares
              ? 'With custom amounts, a purchase can only be saved when the shares match the total exactly.'
              : 'Small differences are allowed, for example after rounding. Whoever paid covers any gap or keeps any extra.'}
          </p>
        </div>
        {changed && (
          <p role="status">Not saved yet.{signedIn && ' Saving applies this to everyone.'}</p>
        )}
        <div className="buttons">
          <button className="primary" disabled={!changed}>Save settings</button>
          {changed && <button type="button" onClick={() => setDraft({})}>Cancel</button>}
        </div>
      </form>
    </section>
  )
}
