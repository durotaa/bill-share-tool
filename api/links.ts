import { randomBytes } from 'node:crypto'
import { isSignedIn, json } from '../server/auth.js'
import { database } from '../server/db.js'
import { isToken, MAX_LINKS } from '../src/lib/links.js'

type Sql = Awaited<ReturnType<typeof database>>

const full = () => json({ error: `Only ${MAX_LINKS} links can be active. Disable one in Settings first.` }, 409)
const invalid = () => json({ error: 'That request is not valid.' }, 400)

/** Every change answers with the whole list, so the screen always matches the database. */
async function list(sql: Sql) {
  const rows = await sql`select token, person_id, slot, created_at from share_links order by created_at desc, token`
  return json({
    links: rows.map((r) => ({
      token: r.token,
      personId: r.person_id,
      active: r.slot !== null,
      createdAt: new Date(r.created_at).toISOString(),
    })),
  })
}

async function handle(request: Request, work: (sql: Sql) => Promise<Response>) {
  if (!isSignedIn(request)) return json({ error: 'You have been signed out. Sign in again in Settings.' }, 401)
  try {
    return await work(await database())
  } catch (error) {
    console.error('Links failed', error)
    return json({ error: 'That did not work. Try again shortly.' }, 500)
  }
}

/**
 * Runs a query that takes a free slot. Two people can pick the same slot at the same moment; the
 * loser is refused by the unique slot and tries again, so there can never be more than the limit.
 */
async function takeSlot(query: () => Promise<Record<string, unknown>[]>): Promise<boolean> {
  for (let attempt = 0; attempt <= MAX_LINKS; attempt++) {
    try {
      return (await query()).length > 0
    } catch (error) {
      if ((error as { code?: string }).code !== '23505') throw error
    }
  }
  return false
}

const read = async (request: Request) => (await request.json().catch(() => null)) as Record<string, unknown> | null

export const GET = (request: Request) => handle(request, list)

/** Creates a link, or keeps the working one if that person or the group already has one. */
export const POST = (request: Request) =>
  handle(request, async (sql) => {
    const personId = (await read(request))?.personId
    if (personId !== null && (typeof personId !== 'string' || !personId || personId.length > 100)) return invalid()
    const existing = await sql`
      select 1 from share_links where slot is not null and person_id is not distinct from ${personId}::text`
    if (existing.length) return list(sql)
    const token = randomBytes(16).toString('base64url')
    const made = await takeSlot(
      () => sql`
        insert into share_links (token, person_id, slot)
        select ${token}, ${personId}::text, s from generate_series(1, ${MAX_LINKS}::int) s
        where not exists (select 1 from share_links where slot = s) order by s limit 1
        returning token`,
    )
    return made ? list(sql) : full()
  })

/** Turns a link off, or back on if there is room. */
export const PATCH = (request: Request) =>
  handle(request, async (sql) => {
    const body = await read(request)
    const token = body?.token
    if (!isToken(token) || typeof body?.active !== 'boolean') return invalid()
    if (!body.active) {
      await sql`update share_links set slot = null where token = ${token}`
      return list(sql)
    }
    const [link] = await sql`select slot from share_links where token = ${token}`
    if (!link) return json({ error: 'That link has been deleted.' }, 404)
    if (link.slot !== null) return list(sql)
    const on = await takeSlot(
      () => sql`
        update share_links set slot = free.s
        from (select s from generate_series(1, ${MAX_LINKS}::int) s
              where not exists (select 1 from share_links where slot = s) order by s limit 1) free
        where token = ${token} returning token`,
    )
    return on ? list(sql) : full()
  })

/** Only a disabled link can be deleted. */
export const DELETE = (request: Request) =>
  handle(request, async (sql) => {
    const token = new URL(request.url).searchParams.get('token')
    if (!isToken(token)) return invalid()
    await sql`delete from share_links where token = ${token} and slot is null`
    return list(sql)
  })
