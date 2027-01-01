import { useState, type FormEvent } from 'react'
import type { Commit } from '../App'
import { matchOwner, nameOf, setOwner } from '../lib/friends'
import type { AppState } from '../lib/types'

/** Who owns this account, so that new purchases start with them as the payer. */
export function YourName({ state, commit, signedIn }: { state: AppState; commit: Commit; signedIn: boolean }) {
  // Holds only what has been changed here, so updates from others still show through.
  const [draft, setDraft] = useState<{ firstName?: string; lastName?: string; displayName?: string }>({})
  const [error, setError] = useState('')
  const { owner } = state
  const firstName = draft.firstName ?? owner?.firstName ?? ''
  const lastName = draft.lastName ?? owner?.lastName ?? ''
  const current = owner ? nameOf(state, owner.id) : ''
  // Follows the first name until they have a display name or type one.
  const displayName = draft.displayName ?? (owner ? current : firstName)
  const changed =
    firstName !== (owner?.firstName ?? '') || lastName !== (owner?.lastName ?? '') || displayName !== current
  const match = displayName.trim() ? matchOwner(state, displayName) : undefined

  const change = (next: typeof draft) => {
    setError('')
    setDraft({ ...draft, ...next })
  }

  const save = (e: FormEvent) => {
    e.preventDefault()
    const result = setOwner(state, { firstName, lastName, displayName })
    if ('error' in result) return setError(result.error)
    commit(result.next, 'Name saved')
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
            <input value={lastName} placeholder="Optional" maxLength={40} autoComplete="family-name" onChange={(e) => change({ lastName: e.target.value })} />
          </label>
        </div>
        <label>
          Display name
          <input
            value={displayName}
            maxLength={40}
            autoComplete="nickname"
            aria-describedby="display-note"
            onChange={(e) => change({ displayName: e.target.value })}
          />
          <span id="display-note" className="muted">This is what everyone sees. No two people can have the same one.</span>
        </label>
        {match && (
          <p role="status">
            The friend called {match.name} will become you, with their history, and leave your friends list. If that is
            someone else, choose another display name.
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
