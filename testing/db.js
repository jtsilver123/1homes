// A real Postgres in memory with every migration applied, plus the parts Supabase normally provides.
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';

export const id = n => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const dir = new URL('../supabase/migrations/', import.meta.url);
export const migrate = async (db, from = '0', to = '9') => { for (const f of fs.readdirSync(dir).sort()) if (f >= from && f < to) await db.exec(fs.readFileSync(new URL(f, dir), 'utf8')); };

/** people: { name: [id, email, confirmed?] }. `as(role, uid, sql, args)` runs a query the way that person's browser would. */
export async function database({ people = {}, team = [], upTo = '9' } = {}) {
  const db = new PGlite({ extensions: { btree_gist } });
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create schema extensions;
    create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
    grant usage on schema auth, public, extensions to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`);
  await migrate(db, '0', upTo);
  for (const [uid, email, confirmed = true] of Object.values(people)) await db.query('insert into auth.users values ($1, $2, $3)', [uid, email, confirmed ? new Date() : null]);
  for (const uid of team) await db.query('insert into admins values ($1)', [uid]);
  const as = async (role, uid, sql, args) => {
    await db.exec(`set role ${role}; set app.uid = '${uid ?? ''}'`);
    try { return (await db.query(sql, args)).rows; } finally { await db.exec(`reset role; set app.uid = ''`); }
  };
  return { db, as };
}
