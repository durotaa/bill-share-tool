import { isConfigured, isSignedIn, json, sign } from '../server/auth.js'
import { database } from '../server/db.js'
import { MAX_FEEDBACK } from '../src/lib/feedback.js'

const PER_HOUR = 5
const PER_DAY_IN_TOTAL = 200

/** Open to everyone, including people who can't sign in, so the amount each visitor can send is limited. */
export async function POST(request: Request) {
  if (!isConfigured()) return json({ error: 'Feedback is not set up yet.' }, 503)
  const text = await request.text()
  if (text.length > MAX_FEEDBACK * 7) return json({ error: 'That is too long.' }, 413)
  let message = ''
  try {
    const body = JSON.parse(text)
    if (typeof body.message === 'string') message = body.message.replaceAll('\0', '').trim()
  } catch {
    /* Reported below as empty. */
  }
  if (!message) return json({ error: 'Write something first.' }, 400)
  if (message.length > MAX_FEEDBACK) return json({ error: 'That is too long.' }, 413)

  try {
    const sql = await database()
    // Stored as a keyed hash, so the database never holds anyone's IP address.
    const visitor = sign(`visitor:${request.headers.get('x-real-ip') ?? 'unknown'}`)
    const saved = await sql`
      insert into feedback (message, signed_in, visitor)
      select ${message}::text, ${isSignedIn(request)}::boolean, ${visitor}::text
      where (select count(*) from feedback where visitor = ${visitor} and created_at > now() - interval '1 hour') < ${PER_HOUR}::int
        and (select count(*) from feedback where created_at > now() - interval '1 day') < ${PER_DAY_IN_TOTAL}::int
      returning id`
    return saved.length
      ? json({ sent: true })
      : json({ error: 'A lot of feedback has been sent recently. Try again later.' }, 429)
  } catch (error) {
    console.error('Feedback failed', error)
    return json({ error: 'Your feedback was not sent. Try again shortly.' }, 500)
  }
}
