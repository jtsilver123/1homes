import 'server-only';
import { refused, reply, row, runs } from './db.ts';
import { push } from './direct.ts';
import { confirmed } from './email.ts';
import type { Booking } from '../types.ts';

/** An owner approved or declined a stay: email the guest. */
export async function handler(req: Request) {
  const { id } = await req.json() as { id?: string };
  if (!(await runs(req, (await row<Booking>('bookings', id))?.home))) return refused();
  const b = await row<Booking>('bookings', id); if (b) await push(b.home);
  try { await confirmed(id!); return reply({ sent: true }); }
  catch (e) { console.error(e); return reply({ error: (e as Error).message }, 502); }
}
