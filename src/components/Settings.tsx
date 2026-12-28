import { useState, type ChangeEvent } from 'react'
import type { Commit } from '../App'
import { CURRENCIES } from '../lib/money'
import { initialState, parseState, today } from '../lib/storage'
import type { LedgerStore } from '../lib/store'
import type { AppState } from '../lib/types'
import { Account } from './Account'

interface Props {
  state: AppState
  commit: Commit
  signedIn: boolean
  canSignIn: boolean
  store: LedgerStore
}

export function Settings({ state, commit, signedIn, canSignIn, store }: Props) {
  const [error, setError] = useState('')
  const forAll = signedIn ? ' for everyone' : ''

  const exportBackup = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `bill-share-${today()}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const importBackup = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target
    const file = input.files?.[0]
    if (!file) return
    try {
      const next = parseState(await file.text())
      setError('')
      if (window.confirm(`Replace everything${forAll} with this backup? It has ${next.purchases.length} purchase(s).`))
        commit(next, 'Backup loaded')
    } catch (err) {
      setError((err as Error).message)
    }
    input.value = ''
  }

  const clear = () => {
    if (window.confirm(`Delete every purchase and payment${forAll}, and go back to the starting friends?`))
      commit({ ...initialState(), currency: state.currency }, 'Everything cleared')
  }

  return (
    <>
      {(canSignIn || signedIn) && <Account signedIn={signedIn} store={store} />}
      <section>
        <h2>Currency</h2>
        <label>
          Show amounts in
          <select value={state.currency} onChange={(e) => commit({ ...state, currency: e.target.value })}>
            {Object.entries(CURRENCIES).map(([code, c]) => <option key={code} value={code}>{c.label}</option>)}
          </select>
        </label>
        <p className="muted">This changes the symbol only. It does not convert amounts.</p>
      </section>
      <section>
        <h2>Backup</h2>
        <p className="muted">
          {signedIn
            ? 'Your data is saved online for everyone with the password. A backup file gives you a separate copy.'
            : 'Your data is saved only in this browser, and clearing browser data erases it. Export a backup to keep a copy or move to another device.'}
        </p>
        <div className="buttons">
          <button onClick={exportBackup}>Export backup</button>
          <label className="button">
            Import backup
            <input type="file" accept="application/json,.json" onChange={importBackup} />
          </label>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
      </section>
      <section>
        <h2>Start over</h2>
        <button className="danger" onClick={clear}>Clear everything</button>
      </section>
    </>
  )
}
