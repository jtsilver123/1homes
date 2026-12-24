import 'server-only';
import { db, failed, reply } from '../../lib/server/db.ts';
import { applied, viaInvite } from '../../lib/server/email.ts';
import type { Application } from '../../lib/types.ts';

/** An owner would like to list a home or join the community. */
export async function handler(req: Request) {
  try {
    const a = await req.json() as Partial<Application> & { invite?: string };
    const id = await db<string>('rpc/apply', 'POST', { p_name: a.name ?? '', p_email: a.email ?? '', p_place: a.place ?? '', p_wants: a.wants ?? '', p_note: a.note ?? '' });
    await viaInvite(a.invite, { p_application: id });
    await applied(a);
    return reply({ sent: true });
  } catch (e) { return failed(e, 'That did not go through. Please try again.'); }
}
