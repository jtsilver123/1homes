import 'server-only';
import { reply, supabase } from '../../lib/server/db.ts';

interface Bucket { put(key: string, body: ArrayBuffer, o: { httpMetadata: { contentType: string } }): Promise<unknown> }
const MAX = 2_000_000;

/** Saves a member's profile photo. The browser has already resized it and dropped its location data. */
export async function handler(req: Request, bucket: Bucket) {
  const authorization = req.headers.get('authorization') ?? '';
  if (!/^Bearer .+/.test(authorization)) return reply({ error: 'Sign in as an owner first.' }, 403);
  if (Number(req.headers.get('content-length')) > MAX) return reply({ error: 'That photo is too large.' }, 413);
  const body = await req.arrayBuffer(), head = new Uint8Array(body, 0, Math.min(3, body.byteLength));
  if (body.byteLength > MAX) return reply({ error: 'That photo is too large.' }, 413);
  if (head[0] !== 0xff || head[1] !== 0xd8 || head[2] !== 0xff) return reply({ error: 'That file is not a photo we can use.' }, 400);
  try {
    // Asked with their own token, so the database decides: members only, and a few photos a day.
    const r = await fetch(`${supabase().url}/rest/v1/rpc/may_add_photo`, { method: 'POST', cache: 'no-store', body: '{}', headers: { apikey: supabase().key, authorization, 'content-type': 'application/json' } });
    const may = await r.json().catch(() => null) as boolean | { code?: string; message?: string } | null;
    if (typeof may === 'object' && may?.code === 'P0001') return reply({ error: may.message }, 429);
    if (!r.ok || may !== true) return reply({ error: 'Sign in as an owner first.' }, 403);
    const key = `people/${crypto.randomUUID()}.jpg`;
    await bucket.put(key, body, { httpMetadata: { contentType: 'image/jpeg' } });
    return reply({ url: `/photos/${key}` });
  } catch (e) { console.error(e); return reply({ error: 'The photo did not upload. Please try again.' }, 502); }
}
