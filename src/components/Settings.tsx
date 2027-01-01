import { useState, type ChangeEvent } from 'react'
import type { Commit } from '../App'
import { modeOf } from '../lib/debts'
import { uniqueNames } from '../lib/friends'
import { initialState, parseState, today } from '../lib/storage'
import type { LedgerStore } from '../lib/store'
import type { AppState } from '../lib/types'
import { Account } from './Account'
import { useConfirm } from './Confirm'
import { Preferences } from './Preferences'
import { SharedLinks } from './SharedLinks'
import { YourName } from './YourName'

interface Props {
  state: AppState
  commit: Commit
  signedIn: boolean
  canSignIn: boolean
  store: LedgerStore
}

export function Settings({ state, commit, signedIn, canSignIn, store }: Props) {
  const confirm = useConfirm()
  const [error, setError] = useState('')
  const forAll = signedIn ? ' for everyone' : ''

  const exportBackup = async () => {
    const yes = await confirm({
      title: 'Download a backup?',
      detail: 'The file contains every friend, purchase and payment, and anyone who has it can read them.',
      action: 'Download backup',
    })
    if (!yes) return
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
      const next = uniqueNames(parseState(await file.text()))
      setError('')
      const yes = await confirm({
        title: `Replace everything${forAll}?`,
        detail: `What is here now will be replaced by the backup. Purchases here: ${state.purchases.length}. Purchases in the backup: ${next.purchases.length}.`,
        action: 'Replace with backup',
        danger: true,
      })
      if (yes) commit(next, 'Backup loaded')
    } catch (err) {
      setError((err as Error).message)
    }
    input.value = ''
  }

  const clear = async () => {
    const yes = await confirm({
      title: `Clear everything${forAll}?`,
      detail: `Purchases to be deleted: ${state.purchases.length}. Payments to be deleted: ${state.payments.length}. The friends list goes back to the starting names.`,
      action: 'Clear everything',
      danger: true,
    })
    if (!yes) return
    commit((s) => {
      const fresh = initialState()
      const you = s.friends.filter((f) => f.id === s.owner?.id)
      // Someone with the same name as a starting friend replaces them.
      const others = fresh.friends.filter((f) => !you.some((y) => y.name.toLowerCase() === f.name.toLowerCase()))
      return {
        ...fresh,
        currency: s.currency,
        exactShares: s.exactShares,
        mode: modeOf(s),
        owner: s.owner,
        friends: [...you, ...others],
      }
    }, 'Everything cleared')
  }

  return (
    <>
      {(canSignIn || signedIn) && <Account signedIn={signedIn} store={store} />}
      <YourName state={state} commit={commit} signedIn={signedIn} />
      <Preferences state={state} commit={commit} signedIn={signedIn} />
      {signedIn && <SharedLinks state={state} />}
      <section>
        <h2>Backup</h2>
        <p className="muted">
          {signedIn
            ? 'Your data is saved online for everyone with the password. A backup file gives you a separate copy.'
            : canSignIn
              ? "You're not signed in, so your data is saved only in this browser. Sign in above to save it online."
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
