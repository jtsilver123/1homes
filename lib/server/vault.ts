import 'server-only';
import { GuestError, UUID, reply, supabase } from './db.ts';

/** The private bucket. Nothing else reads it, and it has no public address. */
export interface Vault {
  put(key: string, body: ArrayBuffer, o: { httpMetadata: { contentType: string } }): Promise<unknown>;
  get(key: string): Promise<{ body: ReadableStream | null } | null>;
  delete(key: string): Promise<unknown>;
}
export const signedOut = () => reply({ error: 'Please sign in first.' }, 401);
export const known = (req: Request) => /^Bearer .+/.test(req.headers.get('authorization') ?? '');

/** Asks as the signed-in person, so the database decides what they may do. */
export async function ask<T>(req: Request, fn: string, body: object = {}): Promise<T> {
  const r = await fetch(`${supabase().url}/rest/v1/rpc/${fn}`, { method: 'POST', cache: 'no-store', body: JSON.stringify(body), headers: { apikey: supabase().key, authorization: req.headers.get('authorization') ?? '', 'content-type': 'application/json' } });
  const t = await r.text(), d = t ? JSON.parse(t) : null;
  if (!r.ok) throw d?.code === 'P0001' ? new GuestError(d.message) : new Error(d?.message ?? 'Database error');
  return d as T;
}
export const idOf = (req: Request) => { const id = new URL(req.url).searchParams.get('id') ?? ''; return UUID.test(id) ? id : undefined; };
