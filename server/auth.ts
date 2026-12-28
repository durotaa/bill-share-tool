import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { databaseUrl } from './db.js'

const COOKIE = 'bill-share-session'
const DAYS = 90
export const MIN_PASSWORD = 10

export const isConfigured = () => Boolean(databaseUrl()) && (process.env.APP_PASSWORD ?? '').length >= MIN_PASSWORD

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } })

const digest = (text: string) => createHash('sha256').update(text).digest()

/** Compares without revealing through timing how much of the text matched. */
const matches = (a: string, b: string) => timingSafeEqual(digest(a), digest(b))

export const isPassword = (guess: string) => matches(guess, process.env.APP_PASSWORD!)

/** Keyed by the password, so changing it signs everyone out. */
export const sign = (text: string) =>
  createHmac('sha256', `${databaseUrl()}\n${process.env.APP_PASSWORD}`).update(text).digest('base64url')

const cookie = (value: string, maxAge: number) =>
  `${COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`

export function sessionCookie() {
  const expires = String(Date.now() + DAYS * 86_400_000)
  return cookie(`${expires}.${sign(`session:${expires}`)}`, DAYS * 86_400)
}

export const clearedCookie = () => cookie('', 0)

export function isSignedIn(request: Request): boolean {
  if (!isConfigured()) return false
  const pairs = (request.headers.get('cookie') ?? '').split(';').map((c) => c.trim())
  const value = pairs.find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1)
  const [expires, signature] = value?.split('.') ?? []
  return Boolean(expires && signature) && matches(signature, sign(`session:${expires}`)) && Number(expires) > Date.now()
}
