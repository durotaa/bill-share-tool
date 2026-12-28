import { SessionEnded, type Remote } from './store'

async function call(path: string, method = 'GET', body?: unknown): Promise<Response> {
  const response = await fetch(path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  })
  return response
}

export const remote: Remote = {
  async load() {
    const response = await call('/api/ledger')
    if (response.status === 401) throw new SessionEnded()
    if (!response.ok) throw new Error('Could not load')
    return (await response.json()).ledger
  },
  async save(data, revision) {
    const response = await call('/api/ledger', 'PUT', { data, revision })
    if (response.status === 401) throw new SessionEnded()
    if (response.status === 409) return false
    if (!response.ok) throw new Error('Could not save')
    return true
  },
}

/** Whether online saving is set up, and whether this browser is signed in. */
export async function getSession(): Promise<{ configured: boolean; signedIn: boolean }> {
  const response = await call('/api/session')
  if (!response.ok) throw new Error('Unavailable')
  return response.json()
}

/** Returns what went wrong, or null once signed in. */
export async function signIn(password: string): Promise<string | null> {
  const response = await call('/api/session', 'POST', { password })
  return response.ok ? null : ((await response.json()).error ?? 'Could not sign in.')
}

export async function signOut() {
  const response = await call('/api/session', 'DELETE')
  if (!response.ok) throw new Error('Could not sign out')
}
