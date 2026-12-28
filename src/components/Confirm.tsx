import { createContext, useContext, useState, type ReactNode } from 'react'
import { Modal } from './Modal'

interface Question {
  title: string
  detail: string
  /** The button that goes ahead, named after what it does. */
  action: string
  danger?: boolean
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
          <p className="confirm-detail">{open.detail}</p>
          <div className="actions">
            <button autoFocus onClick={() => finish(false)}>Cancel</button>
            <button className={open.danger ? 'primary destructive' : 'primary'} onClick={() => finish(true)}>
              {open.action}
            </button>
          </div>
        </Modal>
      )}
    </ConfirmContext.Provider>
  )
}
