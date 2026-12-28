import { createContext, useContext, useState, type ReactNode } from 'react'
import { Modal } from './Modal'

interface Question {
  title: string
  detail: string
  /** An amount to show large, so a wrong figure stands out. */
  figure?: string
  /** Pairs to list, such as each person and their share. */
  rows?: [string, string][]
  /** What can't be undone, shown in a red box. */
  warning?: string
  /** The button that goes ahead, named after what it does. */
  action: string
  danger?: boolean
  /** The button that backs out. */
  cancel?: string
}
type Ask = (question: Question) => Promise<boolean>

const ConfirmContext = createContext<Ask>(async () => false)

/** Asks before doing something, and resolves to true only if the person goes ahead. */
export const useConfirm = () => useContext(ConfirmContext)

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<(Question & { answer: (yes: boolean) => void }) | null>(null)

  const ask: Ask = (question) => new Promise((answer) => setOpen({ ...question, answer }))
  const finish = (yes: boolean) => {
    open?.answer(yes)
    setOpen(null)
  }

  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      {open && (
        <Modal title={open.title} onClose={() => finish(false)}>
          <div className="confirm">
            {open.figure && <p className="figure">{open.figure}</p>}
            <p>{open.detail}</p>
            {open.rows && (
              <ul className="rows">
                {open.rows.map(([label, value], i) => (
                  <li key={i}>
                    <span>{label}</span>
                    <span className="money">{value}</span>
                  </li>
                ))}
              </ul>
            )}
            {open.warning && <p className="warning-note">{open.warning}</p>}
          </div>
          <div className="actions">
            <button autoFocus onClick={() => finish(false)}>{open.cancel ?? 'Cancel'}</button>
            <button className={open.danger ? 'primary destructive' : 'primary'} onClick={() => finish(true)}>
              {open.action}
            </button>
          </div>
        </Modal>
      )}
    </ConfirmContext.Provider>
  )
}
