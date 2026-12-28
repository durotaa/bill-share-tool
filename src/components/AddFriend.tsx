import { useState } from 'react'
import { addFriend } from '../lib/friends'
import type { AppState } from '../lib/types'
import type { Commit } from '../App'

interface Props {
  state: AppState
  commit: Commit
  onAdded?: (id: string) => void
}

/** Not a <form>, because it also sits inside the purchase form. */
export function AddFriend({ state, commit, onAdded }: Props) {
  const [name, setName] = useState('')
  const [error, setError] = useState('')

  const add = () => {
    const result = addFriend(state, name)
    if ('error' in result) return setError(result.error)
    commit(result.next)
    onAdded?.(result.id)
    setName('')
    setError('')
  }

  return (
    <div>
      <div className="add-friend">
        <input
          aria-label="New friend's name"
          placeholder="New friend's name"
          value={name}
          maxLength={40}
          onChange={(e) => {
            setName(e.target.value)
            setError('')
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            e.preventDefault()
            add()
          }}
        />
        <button type="button" onClick={add}>Add friend</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  )
}
