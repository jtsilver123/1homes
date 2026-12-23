import 'server-only';
import { db, env, reply } from './db.ts';

interface Listed { objects: { key: string; uploaded: Date }[]; truncated: boolean; cursor?: string }
interface Bucket { list(o: { cursor?: string }): Promise<Listed>; delete(keys: string[]): Promise<unknown> }
const DAY = 864e5, OURS = /^(people|[0-9a-f-]{36})\/[0-9a-f-]{36}\.jpg$/;

/** Deletes photos that no home or profile has used for a week, so a removed photo does not stay online. Runs once a day. */
export async function handler(req: Request, bucket: Bucket) {
  if (!env('SYNC_KEY') || req.headers.get('x-sync-key') !== env('SYNC_KEY')) return reply({ error: 'Not allowed.' }, 403);
  try {
    const old: string[] = [];
    for (let cursor: string | undefined, more = true; more;) {
      const l = await bucket.list({ cursor });
      old.push(...l.objects.filter(o => OURS.test(o.key) && Date.now() - +o.uploaded > 7 * DAY).map(o => o.key));
      cursor = l.cursor; more = l.truncated && !!cursor;
    }
    // Read after listing, so a photo saved meanwhile counts as used.
    const [homes, people] = await Promise.all([db<object[]>('homes?select=data', 'GET'), db<object[]>('profiles?select=photo', 'GET')]);
    // The database answers with 1,000 rows at most. A cut-off list would make used photos look unused.
    if (!homes.length || homes.length >= 1000 || people.length >= 1000) throw new Error('The list of photos in use may not be complete.');
    const used = JSON.stringify([homes, people]), drop = old.filter(k => !used.includes(k)).slice(0, 1000);
    if (drop.length) await bucket.delete(drop);
    return reply({ deleted: drop.length });
  } catch (e) { console.error('Photos not tidied:', (e as Error).message); return reply({ error: 'Photos were not tidied.' }, 502); }
}
