import { useState, type FormEvent } from 'react'
import { signIn, signOut } from '../lib/cloud'
import type { LedgerStore } from '../lib/store'
import { useConfirm } from './Confirm'

export function Account({ signedIn, store }: { signedIn: boolean; store: LedgerStore }) {
  const confirm = useConfirm()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const run = async (request: () => Promise<string | null>) => {
    setBusy(true)
    setError('')
    try {
      setError((await request()) ?? '')
    } catch {
      setError('Could not connect. Check your internet and try again.')
    }
    setBusy(false)
  }

  const enter = (e: FormEvent) => {
    e.preventDefault()
    if (!password) return setError('Enter the password.')
    void run(async () => {
      const problem = await signIn(password)
      if (!problem) {
        setPassword('')
        store.dismissProblem()
        store.open('online')
      }
      return problem
    })
  }

  const leave = async () => {
    const yes = await confirm({
      title: 'Sign out on this device?',
      detail: store.hasUnsentChanges
        ? 'Some changes have not been saved online yet. They will stay in this browser until you sign in here again.'
        : 'The shared purchases stay online. You will need the password to see them here again.',
      action: 'Sign out',
    })
    if (!yes) return
    void run(async () => {
      await signOut()
      store.close()
      return null
    })
  }

  const notice = error && <p className="error" role="alert">{error}</p>

  if (signedIn)
    return (
      <section>
        <h2>Signed in</h2>
        <p className="muted">Everyone with the password sees and edits the same purchases.</p>
        {notice}
        <button disabled={busy} onClick={leave}>Sign out</button>
      </section>
    )

  return (
    <section>
      <h2>Sign in</h2>
      <p className="muted">Enter your group's password to see the shared purchases on this device.</p>
      <form className="stack" onSubmit={enter} noValidate>
        <label>
          Password
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {notice}
        <div className="buttons">
          <button className="primary" disabled={busy}>{busy ? 'Please wait' : 'Sign in'}</button>
        </div>
      </form>
    </section>
  )
}
