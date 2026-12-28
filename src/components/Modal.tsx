import { useEffect, useRef, type ReactNode } from 'react'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
  /** Puts a Close button beside the title, for windows with nothing to cancel. */
  closable?: boolean
}

export function Modal({ title, onClose, children, closable }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    if (!dialog.open) dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      <div className="heading">
        <h2>{title}</h2>
        {closable && <button onClick={onClose}>Close</button>}
      </div>
      {children}
    </dialog>
  )
}
