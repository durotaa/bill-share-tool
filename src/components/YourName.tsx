import { useState, type FormEvent } from 'react'
import type { Commit } from '../App'
import { matchOwner, setOwner } from '../lib/friends'
import type { AppState } from '../lib/types'

/** Who owns this account, so that new purchases start with them as the payer. */
export function YourName({ state, commit, signedIn }: { state: AppState; commit: Commit; signedIn: boolean }) {
  // Holds only what has been changed here, so updates from others still show through.
  const [draft, setDraft] = useState<{ firstName?: string; lastName?: string }>({})
  const [error, setError] = useState('')
  const { owner } = state
  const firstName = draft.firstName ?? owner?.firstName ?? ''
  const lastName = draft.lastName ?? owner?.lastName ?? ''
  const changed = firstName !== (owner?.firstName ?? '') || lastName !== (owner?.lastName ?? '')
  const match = owner ? undefined : matchOwner(state, firstName, lastName)

  const change = (next: typeof draft) => {
    setError('')
    setDraft({ ...draft, ...next })
  }

  const save = (e: FormEvent) => {
    e.preventDefault()
    if (!firstName.trim()) return setError('Enter your first name.')
    if (!lastName.trim()) return setError('Enter your last name.')
    commit((s) => setOwner(s, firstName, lastName), 'Name saved')
    setDraft({})
  }

  return (
    <section>
      <h2>Your name</h2>
      <p className="muted">
        New purchases will start with you as the person who paid.
        {signedIn && ' This is the account owner, so it applies to everyone who signs in with the password.'}
      </p>
      <form className="stack" onSubmit={save} noValidate>
        <div className="pair">
          <label>
            First name
            <input value={firstName} maxLength={40} autoComplete="given-name" onChange={(e) => change({ firstName: e.target.value })} />
          </label>
          <label>
            Last name
            <input value={lastName} maxLength={40} autoComplete="family-name" onChange={(e) => change({ lastName: e.target.value })} />
          </label>
        </div>
        {match && (
          <p role="status">
            The friend called {match.name} will become you, with their history, and leave your friends list. If that is
            someone else, rename them in Friends first.
          </p>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="buttons">
          <button className="primary" disabled={!changed}>Save name</button>
        </div>
      </form>
    </section>
  )
}
