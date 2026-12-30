import { neon } from '@neondatabase/serverless'

export const databaseUrl = () => process.env.DATABASE_URL || process.env.POSTGRES_URL

let setup: Promise<unknown> | undefined

/** Connects, creating the tables the first time so there is no manual setup step. */
export async function database() {
  const url = databaseUrl()
  if (!url) throw new Error('No database is connected.')
  const sql = neon(url)
  setup ??= (async () => {
    await sql`create table if not exists ledger (
      id integer primary key check (id = 1),
      data jsonb not null,
      revision integer not null,
      updated_at timestamptz not null default now()
    )`
    await sql`create table if not exists login_attempts (
      visitor text primary key,
      failures integer not null,
      since timestamptz not null default now()
    )`
    // An active link holds one of five slots, so there can never be more than five. Disabled links hold none.
    await sql`create table if not exists share_links (
      token text primary key,
      person_id text,
      slot integer unique check (slot between 1 and 5),
      created_at timestamptz not null default now()
    )`
    await sql`create table if not exists feedback (
      id integer generated always as identity primary key,
      message text not null,
      signed_in boolean not null,
      visitor text not null,
      created_at timestamptz not null default now()
    )`
  })().catch((error) => {
    setup = undefined
    throw error
  })
  await setup
  return sql
}
