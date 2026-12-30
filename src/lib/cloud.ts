import type { SharedCard, ShareLink } from './links'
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

async function linkCall(method: string, body?: unknown, query = ''): Promise<ShareLink[]> {
  const response = await call(`/api/links${query}`, method, body).catch(() => {
    throw new Error('Could not connect. Check your internet and try again.')
  })
  const answer = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(answer.error ?? 'That did not work. Try again shortly.')
  return answer.links
}

export const loadLinks = () => linkCall('GET')
export const createLink = (personId: string | null) => linkCall('POST', { personId })
export const setLinkActive = (token: string, active: boolean) => linkCall('PATCH', { token, active })
export const deleteLink = (token: string) => linkCall('DELETE', undefined, `?token=${encodeURIComponent(token)}`)

/** What a link shows right now, or null if it no longer works. */
export async function loadShared(token: string): Promise<SharedCard | null> {
  const response = await call(`/api/shared?token=${encodeURIComponent(token)}`)
  if (response.status === 404) return null
  if (!response.ok) throw new Error('Could not load')
  return response.json()
}

export async function sendFeedback(message: string) {
  const response = await call('/api/feedback', 'POST', { message }).catch(() => {
    throw new Error('Could not connect. Check your internet and try again.')
  })
  if (response.ok) return
  const answer = await response.json().catch(() => ({}))
  throw new Error(answer.error ?? 'Your feedback was not sent. Try again shortly.')
}
