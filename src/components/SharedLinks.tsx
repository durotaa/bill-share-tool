import { useState } from 'react'
import { deleteLink, setLinkActive } from '../lib/cloud'
import { nameOf } from '../lib/friends'
import { linkFor, MAX_LINKS, type ShareLink } from '../lib/links'
import type { AppState } from '../lib/types'
import { useConfirm } from './Confirm'
import { useLinks } from './useLinks'

const showTime = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

export function SharedLinks({ state }: { state: AppState }) {
  const confirm = useConfirm()
  const { links, busy, error, run, reload } = useLinks(true)
  const [copied, setCopied] = useState<{ token: string; ok: boolean } | null>(null)
  const active = links?.filter((l) => l.active).length ?? 0

  const copy = (token: string) =>
    navigator.clipboard.writeText(linkFor(token, location.origin)).then(
      () => setCopied({ token, ok: true }),
      () => setCopied({ token, ok: false }),
    )

  const remove = async (link: ShareLink, who: string) => {
    const yes = await confirm({
      title: 'Delete this link?',
      detail: `The link for ${who} will be removed for good and can't be turned back on. Your purchases are not affected.`,
      action: 'Delete link',
      danger: true,
    })
    if (yes) void run(() => deleteLink(link.token))
  }

  return (
    <section>
      <h2>Shared links</h2>
      <p className="muted">
        Anyone with an active link can see the latest settlement without the password. They can't change anything.
      </p>
      {error && <p className="error" role="alert">{error}</p>}
      {!links ? (
        error ? <button onClick={reload}>Try again</button> : <p className="muted" role="status">Loading links</p>
      ) : links.length === 0 ? (
        <p>No links yet. To make one, tap Share card in Settle up.</p>
      ) : (
        <>
          <p role="status">{active} of {MAX_LINKS} active</p>
          <ul className="links">
            {links.map((link) => {
              const who = link.personId ? nameOf(state, link.personId) : 'the whole group'
              const label = `link for ${who}, created ${showTime(link.createdAt)}`
              return (
                <li key={link.token}>
                  <div>
                    <b>{link.personId ? who : 'The whole group'}</b>
                    <p className="muted">
                      <span className={link.active ? 'credit' : undefined}>{link.active ? 'Active' : 'Disabled'}</span>
                      , created {showTime(link.createdAt)}
                    </p>
                    {copied?.token === link.token && !copied.ok && (
                      <p>Copying did not work. Select this instead: {linkFor(link.token, location.origin)}</p>
                    )}
                  </div>
                  <div className="buttons">
                    {link.active ? (
                      <>
                        <button aria-label={`Copy ${label}`} onClick={() => copy(link.token)}>
                          {copied?.token === link.token && copied.ok ? 'Copied' : 'Copy'}
                        </button>
                        <button aria-label={`Disable ${label}`} disabled={busy} onClick={() => run(() => setLinkActive(link.token, false))}>
                          Disable
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          aria-label={`Enable ${label}`}
                          disabled={busy || active >= MAX_LINKS}
                          onClick={() => run(() => setLinkActive(link.token, true))}
                        >
                          Enable
                        </button>
                        <button className="danger" aria-label={`Delete ${label}`} disabled={busy} onClick={() => remove(link, who)}>
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}
