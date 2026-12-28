import { canonical, merge } from './merge'
import { initialState, loadSaved, parseSaved, parseState, removeSaved, storageKey, writeSaved, type Place } from './storage'
import type { AppState } from './types'

export class SessionEnded extends Error {}

export interface Remote {
  load(): Promise<{ data: unknown; revision: number } | null>
  /** False if someone else saved after `revision`. Use 0 for the first save. */
  save(data: AppState, revision: number): Promise<boolean>
}

export type Status = 'local' | 'syncing' | 'saved' | 'offline'

export interface Snapshot {
  state: AppState
  place: Place
  status: Status
  /** False while a new sign-in is waiting for the online copy. */
  ready: boolean
  problem?: string
}

/**
 * Holds the ledger. Changes are saved in this browser first, then online when
 * signed in, so the app keeps working without a connection.
 */
export class LedgerStore {
  private listeners = new Set<() => void>()
  private revision = 0
  private base: AppState | null = null
  private running = false
  private again = false
  private snap: Snapshot

  constructor(private remote: Remote) {
    const { saved, problem } = loadSaved('browser')
    this.snap = { state: saved?.state ?? initialState(), place: 'browser', status: 'local', ready: true, problem }
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }
  getSnapshot = () => this.snap

  private set(change: Partial<Snapshot>) {
    this.snap = { ...this.snap, ...change }
    this.listeners.forEach((l) => l())
  }

  private persist() {
    const { place, state } = this.snap
    if (!writeSaved(place, { state, revision: this.revision, base: this.base }) && !this.snap.problem)
      this.set({ problem: 'Your browser could not save that change. Export a backup in Settings now.' })
  }

  /** True when there are changes that have not reached the online copy. */
  get hasUnsentChanges() {
    return this.snap.place === 'online' && this.snap.ready && canonical(this.snap.state) !== canonical(this.base)
  }

  dismissProblem = () => this.set({ problem: undefined })

  commit = (state: AppState) => {
    try {
      parseState(JSON.stringify(state))
    } catch {
      // For example, someone else removed a friend while this form was open.
      this.set({ problem: 'That was not saved, because someone in it is no longer on the list. Please try again.' })
      return
    }
    this.set({ state, status: this.snap.place === 'online' ? 'syncing' : 'local' })
    this.persist()
    void this.sync()
  }

  /** Switches between the online ledger and this browser's own one. */
  open(place: Place) {
    if (place === this.snap.place) return
    const { saved, problem } = loadSaved(place)
    this.revision = saved?.revision ?? 0
    this.base = saved?.base ?? null
    this.set({
      place,
      state: saved?.state ?? initialState(),
      status: place === 'online' ? 'syncing' : 'local',
      ready: place === 'browser' || saved !== null,
      problem,
    })
    void this.sync()
  }

  /** Leaves the online ledger, removing its copy from this browser unless it holds unsent changes. */
  close = () => {
    if (this.snap.place !== 'online') return
    if (!this.hasUnsentChanges) removeSaved('online')
    this.open('browser')
  }

  sessionEnded() {
    if (this.snap.place !== 'online') return
    this.close()
    this.set({ problem: 'You have been signed out. Sign in again in Settings to see the shared purchases.' })
  }

  sync = async (): Promise<void> => {
    if (this.snap.place !== 'online') return
    if (this.running) {
      this.again = true
      return
    }
    this.running = true
    try {
      do {
        this.again = false
        await this.syncOnce()
      } while (this.again && this.snap.place === 'online')
    } catch (error) {
      if (error instanceof SessionEnded) this.sessionEnded()
      else if (this.snap.place === 'online') this.set({ status: 'offline' })
    } finally {
      this.running = false
    }
  }

  private async syncOnce() {
    const left = () => this.snap.place !== 'online'
    const online = await this.remote.load()
    if (left()) return

    if (!online) {
      const firstTime = !this.snap.ready
      // The very first sign-in moves whatever was logged in this browser online.
      const state = firstTime ? (loadSaved('browser').saved?.state ?? this.snap.state) : this.snap.state
      const created = await this.remote.save(state, 0)
      if (left()) return
      if (!created) return void (this.again = true)
      if (firstTime) this.set({ state })
      this.recorded(state, 1)
      if (firstTime) removeSaved('browser')
      return
    }

    const theirs = parseState(JSON.stringify(online.data))
    if (!this.snap.ready || !this.hasUnsentChanges) {
      if (online.revision !== this.revision) this.set({ state: theirs })
      return this.recorded(theirs, online.revision)
    }
    if (online.revision !== this.revision) {
      const merged = parseState(JSON.stringify(merge(this.base!, this.snap.state, theirs)))
      if (canonical(merged) !== canonical(this.snap.state)) this.set({ state: merged })
      this.recorded(theirs, online.revision)
      if (!this.hasUnsentChanges) return
    }

    this.set({ status: 'syncing' })
    const sent = this.snap.state
    const saved = await this.remote.save(sent, online.revision)
    if (left()) return
    if (saved) this.recorded(sent, online.revision + 1)
    else this.again = true
  }

  /** Notes what is now online. */
  private recorded(online: AppState, revision: number) {
    this.base = online
    this.revision = revision
    this.set({ ready: true })
    const unsent = this.hasUnsentChanges
    if (unsent) this.again = true
    this.set({ status: unsent ? 'syncing' : 'saved' })
    this.persist()
  }

  /** Picks up a change made in another tab of this browser. */
  onStorage = (e: StorageEvent) => {
    const { place, state, ready } = this.snap
    if (e.key !== storageKey(place) || !e.newValue || !ready) return
    try {
      const saved = parseSaved(e.newValue, place)
      this.revision = saved.revision
      this.base = saved.base
      if (canonical(saved.state) !== canonical(state)) this.set({ state: saved.state })
    } catch {
      /* Keep what is on screen. */
    }
  }
}
