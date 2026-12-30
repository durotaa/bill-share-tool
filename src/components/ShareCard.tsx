import { useEffect, useState } from 'react'
import { groupCard, personCard } from '../lib/card'
import { netBalances, simplify } from '../lib/debts'
import { drawCard } from '../lib/drawCard'
import { createLink } from '../lib/cloud'
import { nameOf } from '../lib/friends'
import { linkFor, MAX_LINKS } from '../lib/links'
import { today } from '../lib/storage'
import { personText, summaryText } from '../lib/summary'
import type { AppState } from '../lib/types'
import { Modal } from './Modal'
import { useLinks } from './useLinks'

interface Props {
  state: AppState
  signedIn: boolean
  canSignIn: boolean
  onClose: () => void
}

const COPIED = 'Copied. Paste it into your chat.'

export function ShareCard({ state, signedIn, canSignIn, onClose }: Props) {
  const payers = [...new Set(simplify(netBalances(state)).map((d) => d.fromId))]
  const [chosen, setChosen] = useState('')
  const personId = payers.includes(chosen) ? chosen : '' // They may have settled while this was open.
  // Links read the online copy, so they need someone signed in.
  const [picked, setFormat] = useState<'link' | 'picture' | 'message'>(signedIn ? 'link' : 'picture')
  const format = picked === 'link' && !signedIn ? 'picture' : picked
  const { links, busy, error, run, reload } = useLinks(signedIn)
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
  const asLink = format === 'link'
  const link = links?.find((l) => l.active && l.personId === (personId || null))
  const address = link && linkFor(link.token, location.origin)
  const full = (links?.filter((l) => l.active).length ?? 0) >= MAX_LINKS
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
      await navigator.share(asPicture ? { files: [image!.file] } : asLink ? { title: 'Bill Share', url: address } : { text })
    } catch (error) {
      if ((error as Error).name !== 'AbortError') setMessage('Sharing did not work. Try copying it instead.')
    }
  }
  const copy = async () => {
    try {
      if (asPicture) await navigator.clipboard.write([new ClipboardItem({ 'image/png': image!.file })])
      else await navigator.clipboard.writeText(asLink ? address! : text)
      setMessage(COPIED)
    } catch {
      setMessage(
        asPicture ? 'Copying did not work. Download the picture instead.' : `Copying did not work. Select the ${format} above and copy it.`,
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
          {signedIn && (
            <label className="check">
              <input type="radio" name="format" checked={asLink} onChange={() => choose(() => setFormat('link'))} />
              Link
            </label>
          )}
          <label className="check">
            <input type="radio" name="format" checked={asPicture} onChange={() => choose(() => setFormat('picture'))} />
            Picture
          </label>
          <label className="check">
            <input type="radio" name="format" checked={format === 'message'} onChange={() => choose(() => setFormat('message'))} />
            Message
          </label>
        </fieldset>
        {!signedIn && canSignIn && (
          <p className="muted">Sign in from Settings to share a link that always shows the latest settlement.</p>
        )}
        {asLink ? (
          <div className="link-box">
            {address ? (
              <>
                <div className="address">
                  <span>{address}</span>
                  <button aria-label="Copy link" title="Copy link" onClick={copy}>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      {message === COPIED ? (
                        <path d="m5 12.5 4.5 4.5L19 7.5" />
                      ) : (
                        <path d="M9 9h11v11H9zM5 15H4V4h11v1" />
                      )}
                    </svg>
                  </button>
                </div>
                <p className="muted">
                  It always opens the latest settlement. Anyone with this link can see it, without the password. You can
                  disable it in Settings.
                </p>
              </>
            ) : !links ? (
              !error && <p className="muted" role="status">Loading links</p>
            ) : full ? (
              <p>You already have {MAX_LINKS} active links, which is the most allowed. Disable one in Settings to make another.</p>
            ) : (
              <p className="muted">
                Create a link that always opens the latest settlement. Anyone with it can see the card, without the password.
              </p>
            )}
            {error && <p className="error" role="alert">{error}</p>}
          </div>
        ) : (
          <div className="preview" tabIndex={0} role="group" aria-label={asPicture ? 'Picture preview' : 'Message preview'}>
            {!asPicture ? (
              <p className="message">{text}</p>
            ) : image ? (
              <img src={image.url} alt={personId ? `Card for ${nameOf(state, personId)}` : summaryText(state)} />
            ) : (
              !message && <p className="muted waiting">Making the picture</p>
            )}
          </div>
        )}
        {message && <p role="status">{message}</p>}
      </div>
      <div className="actions">
        {asPicture && image && <a className="button" href={image.url} download={image.file.name}>Download</a>}
        {asLink && !address && (links ? !full : error) && (
          <button className="primary" disabled={busy} onClick={links ? () => run(() => createLink(personId || null)) : reload}>
            {links ? 'Create link' : 'Try again'}
          </button>
        )}
        {(asLink ? address : !asPicture || canCopyPicture) && (
          <button className={canShare ? undefined : 'primary'} disabled={asPicture && !image} onClick={copy}>Copy</button>
        )}
        {canShare && (!asLink || address) && <button className="primary" onClick={share}>Share</button>}
      </div>
    </Modal>
  )
}
