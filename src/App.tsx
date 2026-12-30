import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useConfirm } from './components/Confirm'
import { Feedback } from './components/Feedback'
import { Friends } from './components/Friends'
import { History } from './components/History'
import { PaymentForm } from './components/PaymentForm'
import { PurchaseForm } from './components/PurchaseForm'
import { Settings } from './components/Settings'
import { SettleUp } from './components/SettleUp'
import { ShareCard } from './components/ShareCard'
import { ThemeToggle } from './components/ThemeToggle'
import { Walkthrough } from './components/Walkthrough'
import { getSession, remote, signOut } from './lib/cloud'
import { modeOf, transfersFor } from './lib/debts'
import { nameOf } from './lib/friends'
import { tokenIn } from './lib/links'
import { formatMoney } from './lib/money'
import { loadSaved, newId, today } from './lib/storage'
import { LedgerStore, type Status } from './lib/store'
import type { AppState, Debt, Payment, Purchase } from './lib/types'

const TABS = ['Settle up', 'History', 'Friends', 'Settings'] as const
export type Tab = (typeof TABS)[number]
type Open = { kind: 'purchase'; purchase?: Purchase } | { kind: 'payment'; payment: Payment } | { kind: 'share' } | { kind: 'feedback' } | null

const ICONS: Record<Tab, ReactNode> = {
  'Settle up': <path d="M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4" />,
  History: <path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9.5 8h5M9.5 12h5" />,
  Friends: <path d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7m-6 9c0-3.5 2.5-5.5 6-5.5s6 2 6 5.5M16 4.3a3.5 3.5 0 0 1 0 6.4M18 15c2 .8 3 2.5 3 5" />,
  Settings: <path d="M4 7h9m5 0h2M4 17h2m5 0h9M15.5 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M8.5 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5" />,
}

const SYNC_LABEL: Record<Status, string> = {
  local: 'Saved in this browser',
  syncing: 'Saving',
  saved: 'Saved online',
  offline: 'Not saved online yet',
}

/** Saves a change. The optional notice is shown with an Undo button. */
export type Commit = (next: AppState | ((latest: AppState) => AppState), notice?: string) => void

const store = new LedgerStore(remote)
// Show the last online copy straight away, so the app also opens without a connection.
// Not on a shared link, which only shows its own card.
if (!tokenIn(location.pathname) && loadSaved('online').saved) store.open('online')

export default function App() {
  const { state, status, problem, ready, place } = useSyncExternalStore(store.subscribe, store.getSnapshot)
  const [canSignIn, setCanSignIn] = useState(false)
  const [tab, setTab] = useState<Tab>(() => TABS.find((t) => t === history.state?.tab) ?? 'Settle up')
  const [open, setOpen] = useState<Open>(null)
  /** While the guide is open, the screen to go back to afterwards. */
  const [guideFrom, setGuideFrom] = useState<Tab | null>(null)
  /** With `previous` the message offers Undo; without it, a card to share. */
  const [toast, setToast] = useState<{ notice: string; previous?: AppState; after: AppState } | null>(null)
  const signedIn = place === 'online'
  const confirm = useConfirm()

  const commit: Commit = (next, notice) => {
    // Others may have saved while a confirmation was open, so work from the newest data.
    const previous = store.getSnapshot().state
    const after = typeof next === 'function' ? next(previous) : next
    store.commit(after)
    setToast(notice ? { notice, previous, after } : null)
  }

  useEffect(() => {
    const refresh = () => document.visibilityState === 'visible' && void store.sync()
    // Picks up what others have logged, only while the app is on screen.
    const timer = setInterval(refresh, 30_000)
    window.addEventListener('storage', store.onStorage)
    window.addEventListener('online', refresh)
    document.addEventListener('visibilitychange', refresh)
    getSession()
      .then((session) => {
        setCanSignIn(session.configured)
        if (session.signedIn) store.open('online')
        else if (session.configured) store.sessionEnded()
      })
      .catch(() => {
        /* No connection, or running without the server: carry on with this browser's copy. */
      })
    return () => {
      clearInterval(timer)
      window.removeEventListener('storage', store.onStorage)
      window.removeEventListener('online', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  // Refreshing the page keeps the same screen open.
  useEffect(() => history.replaceState({ tab }, ''), [tab])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 8000)
    return () => clearTimeout(timer)
  }, [toast])

  const saveEntry = (add: (latest: AppState) => AppState, notice: string) => {
    commit(add)
    setToast({ notice, after: store.getSnapshot().state })
    setOpen(null)
  }

  const money = (n: number) => formatMoney(n, state.currency)
  const check = { title: 'Check before you save', cancel: 'Go back' }

  // Going back returns to the form with everything still filled in.
  const savePurchase = async (p: Purchase) => {
    const yes = await confirm({
      ...check,
      figure: money(p.amount),
      detail: `${p.description}, paid by ${nameOf(state, p.payerId)}. Everyone's share:`,
      rows: Object.entries(p.shares).map(([id, share]) => [nameOf(state, id), money(share)]),
      action: `Yes, save ${money(p.amount)}`,
    })
    if (!yes) return
    // An edited purchase keeps its id, so it replaces the old version.
    saveEntry(
      (s) => ({
        ...s,
        purchases: s.purchases.some((x) => x.id === p.id)
          ? s.purchases.map((x) => (x.id === p.id ? p : x))
          : [...s.purchases, p],
      }),
      'Purchase saved',
    )
  }

  const savePayment = async (p: Payment) => {
    const yes = await confirm({
      ...check,
      warning: 'Once saved, you cannot edit or delete it.',
      figure: money(p.amount),
      detail: `${nameOf(state, p.fromId)} paid ${nameOf(state, p.toId)}. Only save this if the money has been sent.`,
      action: `Yes, save ${money(p.amount)}`,
    })
    if (yes) saveEntry((s) => ({ ...s, payments: [...s.payments, p] }), 'Payment saved')
  }

  const settle = (debt: Debt) => setOpen({ kind: 'payment', payment: { id: newId(), date: today(), mode: modeOf(state), ...debt } })

  if (!ready)
    return (
      <div className="app">
        <main className="opening">
          <section>
            <h1>Bill Share</h1>
            {status === 'offline' ? (
              <>
                <p role="alert">The online copy could not be loaded. Check your connection and try again.</p>
                <div className="buttons">
                  <button className="primary" onClick={() => void store.sync()}>Try again</button>
                  <button className="sign-out" onClick={() => void signOut().then(store.close, () => {})}>Sign out</button>
                </div>
              </>
            ) : (
              <p role="status">Loading your purchases</p>
            )}
          </section>
        </main>
      </div>
    )

  const transfers = transfersFor(state)
  const outstanding = transfers.reduce((sum, d) => sum + d.amount, 0)
  const logged = state.purchases.length > 0 || state.payments.length > 0

  return (
    <div className="app">
      <header>
        <div className="brand">
          <h1>Bill Share</h1>
          <div className="brand-actions">
            {(canSignIn || signedIn) && (
              <button className="sync" onClick={() => setTab('Settings')}>
                {signedIn ? SYNC_LABEL[status] : 'Sign in'}
              </button>
            )}
            <button
              className="icon"
              aria-label="How it works"
              title="How it works"
              onClick={() => {
                setGuideFrom(tab)
                setTab('Friends') // Where the guide starts.
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M8.5 9a3.5 3.5 0 1 1 5.2 3c-1.1.7-1.7 1.3-1.7 2.6M12 18.5v.1" />
              </svg>
            </button>
            <ThemeToggle />
          </div>
        </div>
        <div className="total">
          <div>
            <p>{!logged ? 'Ready when you are' : outstanding ? 'Left to settle' : 'All settled'}</p>
            <strong>{formatMoney(outstanding, state.currency)}</strong>
            {outstanding > 0 && (
              <p>{transfers.length === 1 ? 'One payment clears everything' : `${transfers.length} payments clear everything`}</p>
            )}
          </div>
          <button className="add" onClick={() => setOpen({ kind: 'purchase' })}>Add purchase</button>
        </div>
      </header>

      <nav aria-label="Sections">
        {TABS.map((t) => (
          <button key={t} aria-current={t === tab ? 'page' : undefined} onClick={() => setTab(t)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">{ICONS[t]}</svg>
            {t}
          </button>
        ))}
      </nav>

      {problem && (
        <div className="problem" role="alert">
          <p>{problem}</p>
          <button className="link" onClick={store.dismissProblem}>Dismiss</button>
        </div>
      )}

      <main className={tab === 'Settle up' ? 'wide' : undefined}>
        {tab === 'Settle up' && <SettleUp state={state} onSettle={settle} onShare={() => setOpen({ kind: 'share' })} />}
        {tab === 'History' && <History state={state} onEdit={(purchase) => setOpen({ kind: 'purchase', purchase })} />}
        {tab === 'Friends' && <Friends state={state} commit={commit} />}
        {tab === 'Settings' && <Settings state={state} commit={commit} signedIn={signedIn} canSignIn={canSignIn} store={store} />}
      </main>

      {open?.kind === 'purchase' && (
        <PurchaseForm
          state={state}
          commit={commit}
          purchase={open.purchase}
          onClose={() => setOpen(null)}
          onSave={savePurchase}
        />
      )}
      {open?.kind === 'payment' && (
        <PaymentForm state={state} payment={open.payment} onClose={() => setOpen(null)} onSave={savePayment} />
      )}
      {open?.kind === 'share' && <ShareCard state={state} signedIn={signedIn} canSignIn={canSignIn} onClose={() => setOpen(null)} />}

      {guideFrom && (
        <Walkthrough
          onTab={setTab}
          onClose={() => {
            setTab(guideFrom)
            setGuideFrom(null)
          }}
        />
      )}

      {open?.kind === 'feedback' && <Feedback onClose={() => setOpen(null)} />}

      {(canSignIn || signedIn) && (
        <button className="feedback" aria-label="Send feedback" title="Send feedback" onClick={() => setOpen({ kind: 'feedback' })}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 5h16v11h-8l-4.5 4v-4H4zM8 9h8M8 12h5" />
          </svg>
        </button>
      )}

      <div className="toast-area" role="status">
        {/* Hidden if the data has changed since, so Undo can't wipe newer changes. */}
        {toast && toast.after === state && (
          <div className="toast">
            {toast.notice}
            {toast.previous ? (
              <button onClick={() => commit(toast.previous!)}>Undo</button>
            ) : (
              <button
                onClick={() => {
                  setToast(null)
                  setOpen({ kind: 'share' })
                }}
              >
                Share card
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
