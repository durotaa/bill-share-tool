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
const links = await import('../api/links')
const shared = await import('../api/shared')
const feedback = await import('../api/feedback')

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
  await pg.exec('drop table if exists login_attempts, ledger, share_links, feedback')
  await pg.exec(`create table ledger (id integer primary key check (id = 1), data jsonb not null, revision integer not null, updated_at timestamptz not null default now());
    create table login_attempts (visitor text primary key, failures integer not null, since timestamptz not null default now());
    create table share_links (token text primary key, person_id text, slot integer unique check (slot between 1 and 5), created_at timestamptz not null default now());
    create table feedback (id integer generated always as identity primary key, message text not null, signed_in boolean not null, visitor text not null, created_at timestamptz not null default now())`)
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

const open = (token: string) => shared.GET(new Request(`https://x.test/api/shared?token=${token}`))
const remove = (token: string, cookie: string) =>
  links.DELETE(new Request(`https://x.test/api/links?token=${token}`, { method: 'DELETE', headers: { cookie } }))
const make = async (personId: string | null, cookie: string) => links.POST(ask('POST', { personId }, cookie))
const turn = (token: string, active: boolean, cookie: string) => links.PATCH(ask('PATCH', { token, active }, cookie))

test('links can only be managed after signing in', async () => {
  expect((await links.GET(ask())).status).toBe(401)
  expect((await make(null, '')).status).toBe(401)
  expect((await turn('a'.repeat(22), true, '')).status).toBe(401)
  expect((await remove('a'.repeat(22), '')).status).toBe(401)
})

test('a link shows the latest settlement until it is disabled', async () => {
  const cookie = await signIn()
  const data = initialState()
  const [a, b, c] = data.friends.map((f) => f.id)
  const buy = (id: string, amount: number) =>
    ({ id, description: 'Secret stew', date: '2026-12-29', amount, payerId: a, split: 'custom', shares: { [b]: amount } }) as const
  const put = (body: unknown) => ledger.PUT(ask('PUT', body, cookie))
  await put({ data: { ...data, purchases: [buy('p1', 1000)] }, revision: 0 })
  const token = (await (await make(null, cookie)).json()).links[0].token
  const personal = (await (await make(c, cookie)).json()).links.find((l: { personId: string }) => l.personId === c).token
  expect((await (await open(token)).json()).card.total).toBe('₦10')
  await put({ data: { ...data, purchases: [buy('p1', 1000), buy('p2', 2500)] }, revision: 1 })
  const body = await (await open(token)).json()
  expect(body.card.total).toBe('₦35')
  expect(Object.keys(body)).toEqual(['card', 'friends'])
  // A personal link doesn't reveal what others owe.
  expect(await (await open(personal)).text()).not.toContain('Secret stew')

  const paid = { id: 'x', date: '2026-12-30', fromId: b, toId: a, amount: 3500 }
  await put({ data: { ...data, purchases: [buy('p1', 1000), buy('p2', 2500)], payments: [paid] }, revision: 2 })
  expect((await (await open(token)).json()).card).toEqual({ label: 'Everyone is settled up', total: '₦0', sections: [] })

  await remove(token, cookie) // Ignored while the link is active.
  expect((await open(token)).status).toBe(200)
  await turn(token, false, cookie)
  expect((await open(token)).status).toBe(404)
  await turn(token, true, cookie)
  expect((await open(token)).status).toBe(200)
  await turn(token, false, cookie)
  const left = (await (await remove(token, cookie)).json()).links
  expect(left.map((l: { token: string }) => l.token)).toEqual([personal])
  expect((await turn(token, true, cookie)).status).toBe(404)
  for (const bad of ['', 'nope', "' or 1=1 --", 'a'.repeat(22)]) expect((await open(encodeURIComponent(bad))).status).toBe(404)
})

test('active links follow the settling mode, and earlier payments still count', async () => {
  const cookie = await signIn()
  const { mode: _, ...data } = initialState()
  const [a, b, c] = data.friends.map((f) => f.id)
  const buy = (id: string, payerId: string, shares: Record<string, number>) =>
    ({ id, description: id, date: '2026-12-29', amount: 6000, payerId, split: 'custom', shares }) as const
  const purchases = [buy('1', a, { [b]: 3000, [c]: 2000 }), buy('2', b, { [c]: 3000 })]
  const payments = [{ id: '3', date: '2026-12-30', fromId: c, toId: a, amount: 4000 }]
  const put = (body: unknown) => ledger.PUT(ask('PUT', body, cookie))
  await put({ data: { ...data, purchases, payments }, revision: 0 })
  const token = (await (await make(null, cookie)).json()).links[0].token
  const pays = async () =>
    (await (await open(token)).json()).card.sections[0].rows
      .filter((r: { kind: string }) => r.kind === 'main')
      .map((r: { text: string; amount: string }) => `${r.text} ${r.amount}`)
  expect(await pays()).toEqual(['Tunde pays Chinedu ₦10'])
  await put({ data: { ...data, mode: 'direct', purchases, payments }, revision: 1 })
  expect(await pays()).toEqual(['Aisha pays Chinedu ₦10', 'Tunde pays Aisha ₦10'])
})

test('never more than five active links', async () => {
  const cookie = await signIn()
  const codes = await Promise.all(Array.from({ length: 8 }, async (_, i) => (await make(`p${i}`, cookie)).status))
  expect(codes.filter((c) => c === 200)).toHaveLength(5)
  expect(codes.filter((c) => c === 409)).toHaveLength(3)
  const all = (await (await links.GET(ask('GET', undefined, cookie))).json()).links
  expect((await make(all[0].personId, cookie)).status).toBe(200) // Already has one, so it is reused.
  await turn(all[0].token, false, cookie)
  expect((await make('another', cookie)).status).toBe(200)
  expect((await turn(all[0].token, true, cookie)).status).toBe(409)
  const after = (await (await links.GET(ask('GET', undefined, cookie))).json()).links
  expect(after).toHaveLength(6)
  expect(after.filter((l: { active: boolean }) => l.active)).toHaveLength(5)
})

test('feedback is saved with or without signing in, with limits', async () => {
  const send = async (message: unknown, cookie = '', ip?: string) =>
    (await feedback.POST(ask('POST', { message }, cookie, ip))).status
  for (const bad of ['', '   ', 5, undefined]) expect(await send(bad)).toBe(400)
  expect(await send('x'.repeat(2001))).toBe(413)
  expect(await send("  Love it'); drop table feedback; -- ₦  ")).toBe(200)
  expect(await send('Signed in', await signIn())).toBe(200)
  const { rows } = await pg.query('select message, signed_in, visitor from feedback order by id')
  expect(rows).toMatchObject([
    { message: "Love it'); drop table feedback; -- ₦", signed_in: false },
    { message: 'Signed in', signed_in: true },
  ])
  expect(JSON.stringify(rows)).not.toContain('1.1.1.1')
  for (let i = 0; i < 3; i++) expect(await send('More')).toBe(200)
  expect(await send('Too many')).toBe(429)
  expect(await send('Someone else', '', '2.2.2.2')).toBe(200)
  vi.stubEnv('DATABASE_URL', '')
  expect(await send('No database')).toBe(503)
})
