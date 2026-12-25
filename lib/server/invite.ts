import 'server-only';
import { GuestError, db, isTeam, leads, reply, waits } from './db.ts';
import { helping, invited } from './email.ts';

/** Adds an owner to a home and emails them. A Superadmin may add anyone; a main owner may add one other person. They can sign in even if the email fails. `again`: only sends the email once more, to an owner who has not signed in yet. `helper`: someone the owner hires instead, who sees only jobs and dates. */
export async function handler(req: Request) {
  const { home, email, helper, again } = await req.json().catch(() => ({})) as { home?: string; email?: string; helper?: boolean; again?: boolean };
  if (!(await leads(req, home))) return reply({ error: 'Only the main owner or our team can add someone.' }, 403);
  const to = String(email ?? '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return reply({ error: 'Add a valid email address.' }, 400);
  if (again === true) return await waits(req, home, to) ? reply({ sent: await invited(home!, to) }) : reply({ error: 'They have already signed in, or are no longer on the list. Refresh the page.' }, 409);
  try { if (helper === true) await db('rpc/add_helper', 'POST', { p_home: home, p_email: to }); else await db('rpc/add_owner', 'POST', { p_home: home, p_email: to, p_team: await isTeam(req) }); }
  catch (e) {
    if (e instanceof GuestError) return reply({ error: e.message }, 409);
    const known = /owners_pkey/.test((e as Error).message);
    if (!known) console.error(e);
    return reply({ error: known ? 'That person is already an owner of this home.' : 'They were not added. Please try again.' }, known ? 409 : 502);
  }
  return reply({ sent: await (helper === true ? helping : invited)(home!, to) });
}
