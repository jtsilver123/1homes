import 'server-only';

/** Server secrets, read while running. */
export const env = (k: string) => process.env[k] ?? '';
/** Public values are written in at build time, which only works when they are named in full. */
export const supabase = () => ({ url: process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '' });
export const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

/** Is this request from a signed-in owner? Asked with their own token, never the service role key. */
export async function isOwner(req: Request) {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer /, '');
  if (!token) return false;
  const r = await fetch(`${supabase().url}/rest/v1/rpc/is_admin`, {
    method: 'POST', cache: 'no-store', body: '{}',
    headers: { apikey: supabase().key, authorization: `Bearer ${token}`, 'content-type': 'application/json' },
  });
  return r.ok && (await r.json()) === true;
}

/** An error whose message is safe to show a guest: our own `raise exception` in the database. */
export class GuestError extends Error {}

/** Calls Supabase with the service role key, which skips every access rule. Server only. */
export async function db<T>(path: string, method: 'GET' | 'POST' | 'PATCH', body?: unknown): Promise<T> {
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  const r = await fetch(`${supabase().url}/rest/v1/${path}`, {
    method, cache: 'no-store',
    headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const t = await r.text(), d = t ? JSON.parse(t) : null;
  if (!r.ok) throw d?.code === 'P0001' ? new GuestError(d.message) : new Error(d?.message ?? 'Database error');
  return d as T;
}

export const failed = (e: unknown, message: string) => {
  if (e instanceof GuestError) return reply({ error: e.message }, 409);
  console.error(e);
  return reply({ error: message }, 502);
};
