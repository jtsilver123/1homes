import 'server-only';
import { isOwner, reply } from './db.ts';
import { confirmed } from './email.ts';

/** An owner approved a stay: email the guest. */
export async function handler(req: Request) {
  if (!(await isOwner(req))) return reply({ error: 'Sign in as an owner first.' }, 403);
  try { await confirmed(String((await req.json() as { id?: string }).id)); return reply({ sent: true }); }
  catch (e) { console.error(e); return reply({ error: (e as Error).message }, 502); }
}
