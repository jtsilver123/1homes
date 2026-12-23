import 'server-only';
import { db, failed, reply } from './db.ts';
import { requested } from './email.ts';
import type { StayRequest } from '../types.ts';

/** Saves a guest's request. It holds no dates until an owner approves it. */
export async function handler(req: Request) {
  try {
    const b = await req.json() as StayRequest;
    const r = await db<{ id: string; total: number }>('rpc/request_stay', 'POST', {
      p_in: b.checkin, p_out: b.checkout, p_guests: b.guests,
      p_name: b.name, p_email: b.email, p_phone: b.phone ?? '', p_message: b.message ?? '',
    });
    await requested(r.id);
    return reply(r);
  } catch (e) { return failed(e, 'Your request did not go through. Please try again.'); }
}
