import { isSignedIn, json } from '../server/auth.js'
import { database } from '../server/db.js'
import { parseState } from '../src/lib/storage.js'

const MAX_LENGTH = 2_000_000

export async function GET(request: Request) {
  if (!isSignedIn(request)) return json({ error: 'Sign in first.' }, 401)
  try {
    const sql = await database()
    const [row] = await sql`select data, revision from ledger where id = 1`
    return json({ ledger: row ?? null })
  } catch (error) {
    console.error('Loading failed', error)
    return json({ error: 'Could not load.' }, 500)
  }
}

/** Saves only if nobody else has saved since `revision`; 0 means nothing is saved yet. */
export async function PUT(request: Request) {
  if (!isSignedIn(request)) return json({ error: 'Sign in first.' }, 401)
  const text = await request.text()
  if (text.length > MAX_LENGTH) return json({ error: 'Too much data.' }, 413)

  let data: string
  let revision: number
  try {
    const body = JSON.parse(text)
    revision = body.revision
    if (!Number.isInteger(revision) || revision < 0) throw new Error('Bad revision')
    data = JSON.stringify(parseState(JSON.stringify(body.data)))
  } catch {
    return json({ error: 'That data is not valid.' }, 400)
  }

  try {
    const sql = await database()
    const rows = revision
      ? await sql`update ledger set data = ${data}::jsonb, revision = revision + 1, updated_at = now()
                  where id = 1 and revision = ${revision} returning revision`
      : await sql`insert into ledger (id, data, revision) values (1, ${data}::jsonb, 1)
                  on conflict (id) do nothing returning revision`
    return rows.length ? json({ revision: rows[0].revision }) : json({ error: 'Someone else saved first.' }, 409)
  } catch (error) {
    console.error('Saving failed', error)
    return json({ error: 'Could not save.' }, 500)
  }
}
