import { useState, type FormEvent } from 'react'
import type { Commit } from '../App'
import { modeOf } from '../lib/debts'
import { CURRENCIES } from '../lib/money'
import type { AppState, Mode } from '../lib/types'

interface Props {
  state: AppState
  commit: Commit
  signedIn: boolean
}

const MODES: { mode: Mode; label: string; note: string }[] = [
  { mode: 'direct', label: 'Pay who you owe', note: 'Everyone pays the person who paid for them. Easier to follow.' },
  {
    mode: 'fewest',
    label: 'Fewest transfers',
    note: 'Open debts are combined, so you may pay someone who never bought you anything. Once you clear your bill, your next purchase stays between the people in it.',
  },
]

/** Choices that take effect only once saved. */
export function Preferences({ state, commit, signedIn }: Props) {
  // Holds only what has been changed here, so updates from others still show through.
  const [draft, setDraft] = useState<{ currency?: string; exactShares?: boolean; mode?: Mode }>({})
  const currency = draft.currency ?? state.currency
  const exactShares = draft.exactShares ?? Boolean(state.exactShares)
  const mode = draft.mode ?? modeOf(state)
  const newMode = mode !== modeOf(state)
  const changed = newMode || currency !== state.currency || exactShares !== Boolean(state.exactShares)

  const save = (e: FormEvent) => {
    e.preventDefault()
    if (!changed) return
    commit((s) => ({ ...s, ...draft }), 'Settings saved')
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
        <fieldset className="modes">
          <legend>How to settle up</legend>
          {MODES.map((m) => (
            <label key={m.mode} className="check">
              <input
                type="radio"
                name="mode"
                checked={mode === m.mode}
                aria-describedby={`mode-${m.mode}`}
                onChange={() => setDraft({ ...draft, mode: m.mode })}
              />
              <span>
                {m.label}
                <span id={`mode-${m.mode}`} className="muted">{m.note}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {newMode && (
          <p className="muted">
            Who pays whom will change{signedIn && ', including on active shared links'}. Payments already marked as paid
            still count, and balances stay the same.
          </p>
        )}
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
