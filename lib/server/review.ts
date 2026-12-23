import 'server-only';
import { UUID, db, failed, reply } from './db.ts';
import { reviewed } from './email.ts';

/** Saves what a guest wrote on their stay page. The database checks that they booked here and have left. */
export async function handler(req: Request) {
  if (Number(req.headers.get('content-length')) > 20000) return reply({ error: 'Please write up to 1,500 letters.' }, 413);
  const { key, first, words } = await req.json().catch(() => null) as { key?: unknown; first?: unknown; words?: unknown } | null ?? {};
  if (typeof key !== 'string' || !UUID.test(key)) return reply({ error: 'This link does not open a stay.' }, 404);
  try {
    const { booking, key: own } = await db<{ booking: string; key: string }>('rpc/leave_review', 'POST', { p_key: key, p_first: String(first ?? ''), p_words: String(words ?? '') });
    await reviewed(booking, String(first).trim(), String(words).trim(), own);
    return reply({ saved: true });
  } catch (e) { return failed(e, 'That did not save. Please try again.'); }
}
