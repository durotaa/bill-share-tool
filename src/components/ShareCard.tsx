import { useEffect, useState } from 'react'
import { groupCard, personCard } from '../lib/card'
import { netBalances, simplify } from '../lib/debts'
import { drawCard } from '../lib/drawCard'
import { nameOf } from '../lib/friends'
import { today } from '../lib/storage'
import { personText, summaryText } from '../lib/summary'
import type { AppState } from '../lib/types'
import { Modal } from './Modal'

export function ShareCard({ state, onClose }: { state: AppState; onClose: () => void }) {
  const payers = [...new Set(simplify(netBalances(state)).map((d) => d.fromId))]
  const [chosen, setChosen] = useState('')
  const personId = payers.includes(chosen) ? chosen : '' // They may have settled while this was open.
  const [format, setFormat] = useState<'picture' | 'message'>('picture')
  const [image, setImage] = useState<{ file: File; url: string } | null>(null)
  const [message, setMessage] = useState('')

  // Drawn ahead of time, because phones only allow sharing straight after a tap.
  useEffect(() => {
    let current = true
    let url = ''
    setImage(null)
    drawCard(personId ? personCard(state, personId) : groupCard(state), state).then(
      (blob) => {
        if (!current) return
        const who = personId ? nameOf(state, personId).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-') : 'group'
        const file = new File([blob], `bill-share-${who}-${today()}.png`, { type: 'image/png' })
        url = URL.createObjectURL(file)
        setImage({ file, url })
      },
      () => current && setMessage('The picture could not be made in this browser. Send a message instead.'),
    )
    return () => {
      current = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [state, personId])

  const text = personId ? personText(state, personId) : summaryText(state)
  const asPicture = format === 'picture'
  const canSharePicture = Boolean(image && navigator.canShare?.({ files: [image.file] }))
  const canShare = asPicture ? canSharePicture : Boolean(navigator.share)
  const canCopyPicture = typeof ClipboardItem !== 'undefined' && Boolean(navigator.clipboard?.write)

  /** Changes what is being sent, clearing any note about the last thing sent. */
  const choose = (change: () => void) => {
    setMessage('')
    change()
  }

  const share = async () => {
    try {
      await navigator.share(asPicture ? { files: [image!.file] } : { text })
    } catch (error) {
      if ((error as Error).name !== 'AbortError') setMessage('Sharing did not work. Try copying it instead.')
    }
  }
  const copy = async () => {
    try {
      if (asPicture) await navigator.clipboard.write([new ClipboardItem({ 'image/png': image!.file })])
      else await navigator.clipboard.writeText(text)
      setMessage('Copied. Paste it into your chat.')
    } catch {
      setMessage(
        asPicture ? 'Copying did not work. Download the picture instead.' : 'Copying did not work. Select the message above and copy it.',
      )
    }
  }

  return (
    <Modal title="Share card" onClose={onClose} closable>
      <div className="stack share-card">
        {payers.length > 0 && (
          <label>
            Who is it for?
            <select value={personId} onChange={(e) => choose(() => setChosen(e.target.value))}>
              <option value="">The whole group</option>
              {payers.map((id) => <option key={id} value={id}>{nameOf(state, id)}, who needs to pay</option>)}
            </select>
          </label>
        )}
        <fieldset className="split">
          <legend>Send as</legend>
          <label className="check">
            <input type="radio" name="format" checked={asPicture} onChange={() => choose(() => setFormat('picture'))} />
            Picture
          </label>
          <label className="check">
            <input type="radio" name="format" checked={!asPicture} onChange={() => choose(() => setFormat('message'))} />
            Message
          </label>
        </fieldset>
        <div className="preview" tabIndex={0} role="group" aria-label={asPicture ? 'Picture preview' : 'Message preview'}>
          {!asPicture ? (
            <p className="message">{text}</p>
          ) : image ? (
            <img src={image.url} alt={personId ? `Card for ${nameOf(state, personId)}` : summaryText(state)} />
          ) : (
            !message && <p className="muted waiting">Making the picture</p>
          )}
        </div>
        {message && <p role="status">{message}</p>}
      </div>
      <div className="actions">
        {asPicture && image && <a className="button" href={image.url} download={image.file.name}>Download</a>}
        {(!asPicture || canCopyPicture) && (
          <button className={canShare ? undefined : 'primary'} disabled={asPicture && !image} onClick={copy}>Copy</button>
        )}
        {canShare && <button className="primary" onClick={share}>Share</button>}
      </div>
    </Modal>
  )
}
