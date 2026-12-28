import { PGlite } from '@electric-sql/pglite'
import { beforeEach, expect, test, vi } from 'vitest'
import { initialState } from '../src/lib/storage'

const pg = new PGlite() // A real Postgres engine, in memory.
vi.mock('@neondatabase/serverless', () => ({
  neon: () => async (parts: TemplateStringsArray, ...values: unknown[]) =>
    (await pg.query(parts.reduce((text, part, i) => `${text}$${i}${part}`), values)).rows,
}))
const session = await import('../api/session')
const ledger = await import('../api/ledger')

const PASSWORD = 'jollof-and-suya'
const ask = (method = 'GET', body?: unknown, cookie = '', ip = '1.1.1.1') =>
  new Request('https://x.test/api', {
    method,
    headers: { cookie, 'x-real-ip': ip },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
const signIn = async () =>
  (await session.POST(ask('POST', { password: PASSWORD }))).headers.get('set-cookie')!.split(';')[0]

beforeEach(async () => {
  vi.stubEnv('DATABASE_URL', 'postgres://test')
  vi.stubEnv('APP_PASSWORD', PASSWORD)
  await pg.exec('drop table if exists login_attempts, ledger')
  await pg.exec(`create table ledger (id integer primary key check (id = 1), data jsonb not null, revision integer not null, updated_at timestamptz not null default now());
    create table login_attempts (visitor text primary key, failures integer not null, since timestamptz not null default now())`)
})

test('off until both the database and a long enough password are set', async () => {
  vi.stubEnv('APP_PASSWORD', 'short')
  expect(await (await session.GET(ask())).json()).toEqual({ configured: false, signedIn: false })
  expect((await session.POST(ask('POST', { password: 'short' }))).status).toBe(503)
  vi.stubEnv('APP_PASSWORD', PASSWORD)
  vi.stubEnv('DATABASE_URL', '')
  expect(await (await session.GET(ask())).json()).toMatchObject({ configured: false })
})

test('nothing is readable or writable without signing in', async () => {
  for (const cookie of ['', 'bill-share-session=', 'bill-share-session=99999999999999.forged']) {
    expect((await ledger.GET(ask('GET', undefined, cookie))).status).toBe(401)
    expect((await ledger.PUT(ask('PUT', { data: initialState(), revision: 0 }, cookie))).status).toBe(401)
  }
})

test('the password opens a session, and changing it ends the session', async () => {
  const response = await session.POST(ask('POST', { password: PASSWORD }))
  expect(response.headers.get('set-cookie')).toMatch(/HttpOnly; Secure; SameSite=Strict/)
  const cookie = await signIn()
  expect((await ledger.GET(ask('GET', undefined, cookie))).status).toBe(200)
  vi.stubEnv('APP_PASSWORD', 'a-new-password')
  expect((await ledger.GET(ask('GET', undefined, cookie))).status).toBe(401)
})

test('sessions expire', async () => {
  const cookie = await signIn()
  vi.useFakeTimers({ now: Date.now() + 91 * 86_400_000, toFake: ['Date'] })
  expect((await ledger.GET(ask('GET', undefined, cookie))).status).toBe(401)
  vi.useRealTimers()
})

test('repeated wrong guesses are blocked for that visitor only', async () => {
  const codes = await Promise.all(
    Array.from({ length: 12 }, async () => (await session.POST(ask('POST', { password: 'wrong' }))).status),
  )
  expect(codes.filter((c) => c === 401)).toHaveLength(10)
  expect((await session.POST(ask('POST', { password: PASSWORD }))).status).toBe(429)
  expect((await session.POST(ask('POST', { password: PASSWORD }, '', '2.2.2.2'))).status).toBe(200)
  await pg.exec("update login_attempts set since = now() - interval '16 minutes'")
  expect((await session.POST(ask('POST', { password: PASSWORD }))).status).toBe(200)
})

test('saves, refuses outdated saves and rejects bad data', async () => {
  const cookie = await signIn()
  const put = async (body: unknown) => (await ledger.PUT(ask('PUT', body, cookie))).status
  const data = initialState()
  expect(await (await ledger.GET(ask('GET', undefined, cookie))).json()).toEqual({ ledger: null })
  expect(await put({ data, revision: 0 })).toBe(200)
  expect(await put({ data, revision: 0 })).toBe(409)
  expect(await put({ data: { ...data, currency: 'USD' }, revision: 1 })).toBe(200)
  expect(await put({ data, revision: 1 })).toBe(409)
  expect(await put({ data: { version: 1 }, revision: 2 })).toBe(400)
  const { ledger: row } = await (await ledger.GET(ask('GET', undefined, cookie))).json()
  expect(row.revision).toBe(2)
  expect(row.data.currency).toBe('USD')
})
