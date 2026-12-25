import 'server-only';

/** Server secrets, read while running. */
export const env = (k: string) => process.env[k] ?? '';
/** Public values are written in at build time, which only works when they are named in full. */
export const supabase = () => ({ url: process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '' });
export const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

/** Asks the database something as the signed-in person, with their own token and never the service role key. */
async function asThem(req: Request, fn: 'is_admin' | 'my_homes' | 'main_homes' | 'waiting_owners'): Promise<unknown> {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer /, '');
  if (!token) return null;
  const r = await fetch(`${supabase().url}/rest/v1/rpc/${fn}`, {
    method: 'POST', cache: 'no-store', body: '{}',
    headers: { apikey: supabase().key, authorization: `Bearer ${token}`, 'content-type': 'application/json' },
  });
  return r.ok ? r.json() : null;
}
/** One of us, the superadmins? */
export const isTeam = async (req: Request) => await asThem(req, 'is_admin') === true;
/** May this person run this home? Us, or one of its owners. */
export const runs = async (req: Request, home: unknown) => {
  const mine = await asThem(req, 'my_homes');
  return typeof home === 'string' && Array.isArray(mine) && mine.includes(home);
};
/** May this person look after its bank and who has access? A Superadmin, or its main owner. */
export const leads = async (req: Request, home: unknown) => {
  const mine = await asThem(req, 'main_homes');
  return typeof home === 'string' && Array.isArray(mine) && mine.includes(home);
};
/** Has this owner been added to the home without signing in yet? */
export const waits = async (req: Request, home: unknown, email: string) => {
  const list = await asThem(req, 'waiting_owners');
  return Array.isArray(list) && list.some((w: { home?: string; email?: string }) => w.home === home && w.email === email);
};
export const refused = () => reply({ error: 'Sign in as an owner of this home first.' }, 403);
export const siteUrl = () => env('SITE_URL').replace(/\/$/, '');
export const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
/** One row by id, or undefined. */
export const row = async <T>(table: 'homes' | 'bookings', id: unknown) => UUID.test(String(id)) ? (await db<T[]>(`${table}?id=eq.${id}&select=*`, 'GET'))?.[0] : undefined;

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
