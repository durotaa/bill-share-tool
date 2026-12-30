import { useEffect, useState } from 'react'
import type { CardRow } from '../lib/card'
import { loadShared } from '../lib/cloud'
import type { SharedCard } from '../lib/links'
import { Avatar } from './Avatar'
import { ThemeToggle } from './ThemeToggle'

const showTime = (time: Date) =>
  time.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

function Row({ row, shared }: { row: CardRow; shared: SharedCard }) {
  return (
    <li className={row.kind}>
      <span className="person">
        {row.people && (
          <span className="flow" aria-hidden="true">
            {row.people.map((id, i) => [
              i > 0 && <svg key="arrow" viewBox="0 0 24 24"><path d="M3 12h17m-6-6 6 6-6 6" /></svg>,
              <Avatar key={id} state={shared} id={id} />,
            ])}
          </span>
        )}
        <span>
          {row.text}
          {row.detail && <span className="muted detail">{row.detail}</span>}
        </span>
      </span>
      <span className={`money ${row.tone ?? ''}`}>{row.amount}</span>
    </li>
  )
}

/** What someone sees after opening a link: the settlement as it is now, and nothing to edit. */
export function SharedView({ token }: { token: string }) {
  const [shown, setShown] = useState<{ shared: SharedCard; at: Date } | null>(null)
  const [problem, setProblem] = useState<'gone' | 'offline' | null>(null)

  const load = () =>
    loadShared(token).then(
      (shared) => {
        setShown(shared && { shared, at: new Date() })
        setProblem(shared ? null : 'gone')
      },
      () => setProblem('offline'),
    )

  useEffect(() => {
    const refresh = () => document.visibilityState === 'visible' && void load()
    refresh()
    const timer = setInterval(refresh, 30_000)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('online', refresh)
    }
  }, [token])

  if (!shown)
    return (
      <div className="app">
        <main className="opening">
          <section>
            <h1>Bill Share</h1>
            {problem === 'gone' ? (
              <p role="alert">This link is no longer active. Ask whoever sent it for a new one.</p>
            ) : problem === 'offline' ? (
              <>
                <p role="alert">The settlement could not be loaded. Check your connection and try again.</p>
                <button className="primary" onClick={load}>Try again</button>
              </>
            ) : (
              <p role="status">Loading the latest settlement</p>
            )}
          </section>
        </main>
      </div>
    )

  const { shared, at } = shown
  return (
    <div className="app shared">
      <header>
        <div className="brand">
          <h1>Bill Share</h1>
          <div className="brand-actions"><ThemeToggle /></div>
        </div>
        <div className="total">
          <div>
            <p>{shared.card.label}</p>
            <strong>{shared.card.total}</strong>
            <p>
              {problem ? 'Could not refresh. This is from ' : 'Up to date as of '}
              {showTime(at)}
            </p>
          </div>
        </div>
      </header>
      <main>
        {shared.card.sections.map((section) => (
          <section key={section.heading}>
            <h2>{section.heading}</h2>
            <ul className="rows">
              {section.rows.map((row, i) => <Row key={i} row={row} shared={shared} />)}
            </ul>
          </section>
        ))}
        {!shared.card.sections.length && <section><h2>All settled</h2><p>There is nothing to pay right now.</p></section>}
      </main>
    </div>
  )
}
