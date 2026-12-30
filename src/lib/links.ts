import type { Card } from './card.js'

/** How many links can work at once. The database enforces this too. */
export const MAX_LINKS = 5

/** An address that shows the latest settlement to anyone who has it. */
export interface ShareLink {
  token: string
  /** Whose card it opens, or null for the whole group. */
  personId: string | null
  active: boolean
  createdAt: string
}

/** What a link reveals: the finished card, and ids to draw faces from. Never the whole ledger. */
export interface SharedCard {
  card: Card
  friends: { id: string }[]
}

export const isToken = (text: unknown): text is string => typeof text === 'string' && /^[\w-]{22}$/.test(text)

/** The token when the page was opened from a link, or null in the app itself. */
export const tokenIn = (path: string) => path.match(/^\/s\/([^/]+)\/?$/)?.[1] ?? null

export const linkFor = (token: string, origin: string) => `${origin}/s/${token}`
