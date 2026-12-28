import { beforeEach, expect, test, vi } from 'vitest'
import { initialState } from './storage'
import { LedgerStore, SessionEnded, type Remote } from './store'
import type { AppState } from './types'

/** Hands back data with reversed keys, since the database does not keep key order. */
const shuffle = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(shuffle)
    : v && typeof v === 'object'
      ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, shuffle(x)]))
      : v

class FakeRemote implements Remote {
  row: { data: AppState; revision: number } | null = null
  saves = 0
  offline = false
  loseReply = false
  ended = false
  private check() {
    if (this.offline) throw new Error('offline')
    if (this.ended) throw new SessionEnded()
  }
  async load() {
    this.check()
    return this.row && { data: shuffle(this.row.data), revision: this.row.revision }
  }
  async save(data: AppState, revision: number) {
    this.check()
    if ((this.row?.revision ?? 0) !== revision) return false
    this.row = { data, revision: revision + 1 }
    this.saves++
    if (this.loseReply) throw new Error('reply lost')
    return true
  }
}

const device = () => {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    keys: () => [...m.keys()],
  }
}
const use = (d: ReturnType<typeof device>) => vi.stubGlobal('localStorage', d)
const settle = () => new Promise((r) => setTimeout(r, 5))
const withFriend = (s: AppState, name: string): AppState => ({
  ...s,
  friends: [...s.friends, { id: name, name, archived: false }],
})
const names = (s: AppState) => s.friends.map((f) => f.name)
const add = (s: LedgerStore, name: string) => s.commit(withFriend(s.getSnapshot().state, name))

let remote: FakeRemote
let phone: ReturnType<typeof device>
beforeEach(() => {
  remote = new FakeRemote()
  phone = device()
  use(phone)
})
const signedIn = async () => {
  const s = new LedgerStore(remote)
  s.open('online')
  await settle()
  return s
}

test('signed out: saved in this browser only', async () => {
  const a = new LedgerStore(remote)
  add(a, 'Kemi')
  await settle()
  expect(remote.row).toBeNull()
  expect(names(new LedgerStore(remote).getSnapshot().state)).toContain('Kemi')
})

test('first sign-in moves browser data online, and another device sees it', async () => {
  const a = new LedgerStore(remote)
  add(a, 'Kemi')
  a.open('online')
  expect(a.getSnapshot().ready).toBe(false)
  await settle()
  expect(a.getSnapshot()).toMatchObject({ ready: true, status: 'saved' })
  use(device())
  expect(names((await signedIn()).getSnapshot().state)).toContain('Kemi')
})

test('later sign-ins overwrite neither the online nor the browser data', async () => {
  remote.row = { data: withFriend(initialState(), 'Online'), revision: 4 }
  const a = new LedgerStore(remote)
  add(a, 'Guest')
  a.open('online')
  await settle()
  expect(names(a.getSnapshot().state)).toContain('Online')
  expect(remote.saves).toBe(0)
  a.close()
  expect(names(a.getSnapshot().state)).toContain('Guest')
  expect(phone.keys()).toEqual(['bill-share'])
})

test('two people logging at once both keep their changes', async () => {
  const a = await signedIn()
  const b = await signedIn()
  add(a, 'FromA')
  add(b, 'FromB')
  await settle()
  await a.sync()
  await b.sync()
  for (const s of [remote.row!.data, a.getSnapshot().state, b.getSnapshot().state]) {
    expect(names(s)).toContain('FromA')
    expect(names(s)).toContain('FromB')
    expect(s.friends).toHaveLength(7)
  }
})

test('quick successive changes all arrive, and idle checks save nothing', async () => {
  const a = await signedIn()
  for (const n of ['A', 'B', 'C']) add(a, n)
  await settle()
  expect(names(remote.row!.data).slice(-3)).toEqual(['A', 'B', 'C'])
  const { saves } = remote
  const { state } = a.getSnapshot()
  await a.sync()
  expect(remote.saves).toBe(saves)
  expect(a.getSnapshot().state).toBe(state)
})

test('offline changes survive a restart and are sent later', async () => {
  const a = await signedIn()
  remote.offline = true
  add(a, 'Kemi')
  await settle()
  expect(a.getSnapshot().status).toBe('offline')
  const b = await signedIn()
  expect(b.getSnapshot().ready).toBe(true)
  remote.offline = false
  await b.sync()
  expect(names(remote.row!.data)).toContain('Kemi')
})

test('an ended session keeps changes that were never sent', async () => {
  const a = await signedIn()
  remote.ended = true
  add(a, 'Kemi')
  await settle()
  expect(a.getSnapshot()).toMatchObject({ place: 'browser' })
  expect(a.getSnapshot().problem).toBeTruthy()
  remote.ended = false
  a.open('online')
  await settle()
  expect(names(remote.row!.data)).toContain('Kemi')
})

test('a lost reply does not duplicate anything', async () => {
  const a = await signedIn()
  remote.loseReply = true
  add(a, 'Kemi')
  await settle()
  remote.loseReply = false
  await a.sync()
  expect(a.getSnapshot().status).toBe('saved')
  expect(a.getSnapshot().state.friends).toHaveLength(6)
})

test('unreadable online data is never overwritten', async () => {
  remote.row = { data: { version: 99 } as unknown as AppState, revision: 1 }
  const a = await signedIn()
  expect(a.getSnapshot()).toMatchObject({ ready: false, status: 'offline' })
  expect(remote.saves).toBe(0)
})

test('a change that refers to someone missing is refused', () => {
  const a = new LedgerStore(remote)
  const s = a.getSnapshot().state
  a.commit({ ...s, payments: [{ id: 'x', date: '2026-01-01', fromId: 'gone', toId: s.friends[0].id, amount: 5 }] })
  expect(a.getSnapshot().state).toBe(s)
  expect(a.getSnapshot().problem).toBeTruthy()
})

test('never claims to be saved before a change has been sent', async () => {
  const a = await signedIn()
  add(a, 'Kemi')
  expect(a.getSnapshot().status).toBe('syncing')
  await settle()
  expect(a.getSnapshot().status).toBe('saved')
})
