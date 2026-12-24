import 'server-only';
import { UUID, db, failed, reply } from './db.ts';
import { guestWrote } from './email.ts';

/** A guest writes from their stay page. `team` sends it to us and not to the owners. */
export async function handler(req: Request) {
  if (Number(req.headers.get('content-length')) > 20000) return reply({ error: 'Please write up to 2,000 letters.' }, 413);
  const { key, text, team } = await req.json().catch(() => null) as { key?: unknown; text?: unknown; team?: unknown } | null ?? {};
  if (typeof key !== 'string' || !UUID.test(key)) return reply({ error: 'This link does not open a stay.' }, 404);
  try {
    const m = await db<{ id: string; body: string }>('rpc/guest_write', 'POST', { p_key: key, p_body: String(text ?? ''), p_team: team === true });
    await guestWrote(m.id, m.body, team === true); // it is on their stay even if this email fails
    return reply({ sent: true });
  } catch (e) { return failed(e, 'That did not send. Please try again.'); }
}
