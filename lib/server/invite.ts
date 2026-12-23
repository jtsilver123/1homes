import 'server-only';
import { GuestError, db, isTeam, leads, reply } from './db.ts';
import { invited } from './email.ts';

/** Adds an owner to a home and emails them. A Superadmin may add anyone; a main owner may add one other person. They can sign in even if the email fails. */
export async function handler(req: Request) {
  const { home, email } = await req.json().catch(() => ({})) as { home?: string; email?: string };
  if (!(await leads(req, home))) return reply({ error: 'Only the main owner or a Superadmin can add an owner.' }, 403);
  const to = String(email ?? '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return reply({ error: 'Add a valid email address.' }, 400);
  try { await db('rpc/add_owner', 'POST', { p_home: home, p_email: to, p_team: await isTeam(req) }); }
  catch (e) {
    if (e instanceof GuestError) return reply({ error: e.message }, 409);
    const known = /owners_pkey/.test((e as Error).message);
    if (!known) console.error(e);
    return reply({ error: known ? 'That person is already an owner of this home.' : 'The owner was not added. Please try again.' }, known ? 409 : 502);
  }
  return reply({ sent: await invited(home!, to) });
}
