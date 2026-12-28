import { useEffect, useState } from 'react'
import { Friends } from './components/Friends'
import { History } from './components/History'
import { PaymentForm } from './components/PaymentForm'
import { PurchaseForm } from './components/PurchaseForm'
import { Settings } from './components/Settings'
import { SettleUp } from './components/SettleUp'
import { loadState, newId, parseState, saveState, STORAGE_KEY, today } from './lib/storage'
import type { AppState, Debt, Payment, Purchase } from './lib/types'

const TABS = ['Settle up', 'History', 'Friends', 'Settings'] as const
type Tab = (typeof TABS)[number]
type Open = { kind: 'purchase'; purchase?: Purchase } | { kind: 'payment'; payment: Payment; isNew: boolean } | null

/** Saves a change. The optional notice is shown with an Undo button. */
export type Commit = (next: AppState, notice?: string) => void

const upsert = <T extends { id: string }>(rows: T[], row: T) =>
  rows.some((r) => r.id === row.id) ? rows.map((r) => (r.id === row.id ? row : r)) : [...rows, row]

const loaded = loadState()

export default function App() {
  const [state, setState] = useState(loaded.state)
  const [problem, setProblem] = useState(loaded.problem)
  const [tab, setTab] = useState<Tab>('Settle up')
  const [open, setOpen] = useState<Open>(null)
  const [undo, setUndo] = useState<{ notice: string; previous: AppState } | null>(null)

  const commit: Commit = (next, notice) => {
    setState(next)
    setUndo(notice ? { notice, previous: state } : null)
    if (!saveState(next)) setProblem('Your browser could not save that change. Export a backup in Settings now.')
  }

  // Keep a second open tab from overwriting this one with old data.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return
      try {
        setState(parseState(e.newValue))
        setUndo(null)
      } catch {
        /* Keep what is on screen. */
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  useEffect(() => {
    if (!undo) return
    const timer = setTimeout(() => setUndo(null), 8000)
    return () => clearTimeout(timer)
  }, [undo])

  const settle = (debt: Debt) =>
    setOpen({ kind: 'payment', isNew: true, payment: { id: newId(), date: today(), ...debt } })

  return (
    <div className="app">
      <header>
        <h1>Bill Share</h1>
        <button className="primary" onClick={() => setOpen({ kind: 'purchase' })}>
          Add purchase
        </button>
      </header>

      <nav aria-label="Sections">
        {TABS.map((t) => (
          <button key={t} aria-current={t === tab ? 'page' : undefined} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </nav>

      {problem && (
        <p className="problem" role="alert">
          {problem} <button className="link" onClick={() => setProblem(undefined)}>Dismiss</button>
        </p>
      )}

      <main>
        {tab === 'Settle up' && <SettleUp state={state} onSettle={settle} />}
        {tab === 'History' && (
          <History
            state={state}
            commit={commit}
            onEditPurchase={(purchase) => setOpen({ kind: 'purchase', purchase })}
            onEditPayment={(payment) => setOpen({ kind: 'payment', payment, isNew: false })}
          />
        )}
        {tab === 'Friends' && <Friends state={state} commit={commit} />}
        {tab === 'Settings' && <Settings state={state} commit={commit} />}
      </main>

      {open?.kind === 'purchase' && (
        <PurchaseForm
          state={state}
          commit={commit}
          purchase={open.purchase}
          onClose={() => setOpen(null)}
          onSave={(p) => {
            commit({ ...state, purchases: upsert(state.purchases, p) })
            setOpen(null)
          }}
        />
      )}
      {open?.kind === 'payment' && (
        <PaymentForm
          state={state}
          payment={open.payment}
          isNew={open.isNew}
          onClose={() => setOpen(null)}
          onSave={(p) => {
            commit({ ...state, payments: upsert(state.payments, p) })
            setOpen(null)
          }}
        />
      )}

      <div className="toast-area" role="status">
        {undo && (
          <div className="toast">
            {undo.notice}
            <button onClick={() => commit(undo.previous)}>Undo</button>
          </div>
        )}
      </div>
    </div>
  )
}
