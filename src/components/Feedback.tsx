import { useState, type FormEvent } from 'react'
import { sendFeedback } from '../lib/cloud'
import { MAX_FEEDBACK } from '../lib/feedback'
import { Modal } from './Modal'

export function Feedback({ onClose }: { onClose: () => void }) {
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (!message.trim()) return setError('Write something first.')
    setBusy(true)
    setError('')
    try {
      await sendFeedback(message)
      setSent(true)
    } catch (err) {
      setError((err as Error).message)
    }
    setBusy(false)
  }

  if (sent)
    return (
      <Modal title="Thank you" onClose={onClose}>
        <p className="sent" role="status">Your feedback has been sent.</p>
        <div className="actions">
          <button className="primary" autoFocus onClick={onClose}>Done</button>
        </div>
      </Modal>
    )

  return (
    <Modal title="Send feedback" onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <label>
          Description
          <textarea
            rows={5}
            autoFocus
            value={message}
            maxLength={MAX_FEEDBACK}
            aria-describedby="feedback-note"
            onChange={(e) => setMessage(e.target.value)}
          />
          <span id="feedback-note" className="muted">Tell us what is wrong, or what would make the app better.</span>
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          <button type="button" onClick={onClose}>Cancel</button>
          <button className="primary" disabled={busy}>{busy ? 'Sending' : 'Send'}</button>
        </div>
      </form>
    </Modal>
  )
}
