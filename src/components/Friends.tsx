import { useState, type FormEvent } from 'react'
import type { Commit } from '../App'
import { hasHistory, nameProblem } from '../lib/friends'
import type { AppState, Friend } from '../lib/types'
import { AddFriend } from './AddFriend'
import { Avatar } from './Avatar'

export function Friends({ state, commit }: { state: AppState; commit: Commit }) {
  const [editing, setEditing] = useState<{ id: string; name: string; error?: string } | null>(null)
  const active = state.friends.filter((f) => !f.archived)
  const archived = state.friends.filter((f) => f.archived)

  const update = (id: string, change: Partial<Friend>, notice?: string) =>
    commit({ ...state, friends: state.friends.map((f) => (f.id === id ? { ...f, ...change } : f)) }, notice)

  const rename = (e: FormEvent) => {
    e.preventDefault()
    if (!editing) return
    const error = nameProblem(state, editing.name, editing.id)
    if (error) return setEditing({ ...editing, error })
    update(editing.id, { name: editing.name.trim() })
    setEditing(null)
  }

  const remove = (f: Friend) =>
    hasHistory(state, f.id)
      ? update(f.id, { archived: true }, `Archived ${f.name}. Their history and balance are kept.`)
      : commit({ ...state, friends: state.friends.filter((x) => x.id !== f.id) }, `Removed ${f.name}`)

  return (
    <>
      <section>
        <h2>Friends</h2>
        <p className="muted">Everyone here can be picked for any purchase.</p>
        <AddFriend state={state} commit={commit} />
        <ul className="rows">
          {active.map((f) =>
            editing?.id === f.id ? (
              <li key={f.id}>
                <form className="rename" onSubmit={rename}>
                  <input
                    aria-label={`New name for ${f.name}`}
                    value={editing.name}
                    maxLength={40}
                    autoFocus
                    onChange={(e) => setEditing({ id: f.id, name: e.target.value })}
                  />
                  <button>Save</button>
                  <button type="button" className="link" onClick={() => setEditing(null)}>Cancel</button>
                  {editing.error && <p className="error" role="alert">{editing.error}</p>}
                </form>
              </li>
            ) : (
              <li key={f.id}>
                <span className="person"><Avatar state={state} id={f.id} />{f.name}</span>
                <span className="row-actions">
                  <button className="link" aria-label={`Rename ${f.name}`} onClick={() => setEditing({ id: f.id, name: f.name })}>
                    Rename
                  </button>
                  <button className="link danger" aria-label={`Remove ${f.name}`} onClick={() => remove(f)}>Remove</button>
                </span>
              </li>
            ),
          )}
        </ul>
      </section>
      {archived.length > 0 && (
        <section>
          <h2>Archived</h2>
          <p className="muted">Kept because they appear in your history.</p>
          <ul className="rows">
            {archived.map((f) => (
              <li key={f.id}>
                <span className="person"><Avatar state={state} id={f.id} />{f.name}</span>
                <button className="link" aria-label={`Restore ${f.name}`} onClick={() => update(f.id, { archived: false })}>
                  Restore
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
