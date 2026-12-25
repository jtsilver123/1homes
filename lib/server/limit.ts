import 'server-only';
import { db, reply } from './db.ts';

/** The AI the site uses. A small, very cheap one (a fraction of a cent a question): it only suggests, and an owner's tap makes every change. */
export const AI = 'claude-haiku-5-5';

/** Counts one use of AI for this home, or returns the refusal. AI help and page drafts share 60 a day. If it cannot be counted, it is refused, so costs can never run on unseen. */
export async function aiLimit(home: unknown): Promise<Response | null> {
  try {
    const room = await db<boolean>('rpc/use_ai', 'POST', { p_home: home });
    if (room === true) return null;
    if (room === false) return reply({ error: 'You have used AI help 60 times for this home today, which is the most in one day. It starts again tomorrow. Everything else works as usual.' }, 429);
  } catch (e) { console.error('AI use not counted:', (e as Error).message); }
  return reply({ error: 'AI help is not available right now. Please try again in a little while.' }, 503);
}
