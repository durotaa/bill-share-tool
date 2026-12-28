import { clearedCookie, isConfigured, isPassword, isSignedIn, json, sessionCookie, sign } from '../server/auth.js'
import { database } from '../server/db.js'

const MAX_FAILURES = 10

export function GET(request: Request) {
  return json({ configured: isConfigured(), signedIn: isSignedIn(request) })
}

/** Signs in with the shared password. */
export async function POST(request: Request) {
  if (!isConfigured()) return json({ error: 'Sign-in is not set up yet.' }, 503)
  const body = (await request.json().catch(() => null)) as { password?: unknown } | null
  const password = body?.password
  if (typeof password !== 'string' || password.length > 500) return json({ error: 'Enter the password.' }, 400)

  try {
    const sql = await database()
    // Stored as a keyed hash, so the database never holds anyone's IP address.
    const visitor = sign(`visitor:${request.headers.get('x-real-ip') ?? 'unknown'}`)
    // Counted before checking, so many guesses at the same moment can't slip through.
    const [attempt] = await sql`
      insert into login_attempts (visitor, failures) values (${visitor}, 1)
      on conflict (visitor) do update set
        failures = case when login_attempts.since < now() - interval '15 minutes' then 1 else login_attempts.failures + 1 end,
        since = case when login_attempts.since < now() - interval '15 minutes' then now() else login_attempts.since end
      returning failures`
    if (attempt.failures > MAX_FAILURES)
      return json({ error: 'Too many wrong attempts. Try again in 15 minutes.' }, 429)
    if (!isPassword(password)) return json({ error: 'That password is not right.' }, 401)
    await sql`delete from login_attempts where visitor = ${visitor} or since < now() - interval '1 day'`
    return json({ signedIn: true }, 200, { 'Set-Cookie': sessionCookie() })
  } catch (error) {
    console.error('Sign-in failed', error)
    return json({ error: 'Could not reach the database. Try again shortly.' }, 500)
  }
}

export function DELETE() {
  return json({ signedIn: false }, 200, { 'Set-Cookie': clearedCookie() })
}
