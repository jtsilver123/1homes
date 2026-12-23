import 'server-only';
import { db, failed, reply } from './db.ts';
import type { StayRequest } from '../types.ts';

/** Saves a guest's request. It holds no dates until an owner approves it. */
export async function handler(req: Request) {
  try {
    const b = await req.json() as StayRequest;
    return reply(await db('rpc/request_stay', 'POST', {
      p_in: b.checkin, p_out: b.checkout, p_guests: b.guests,
      p_name: b.name, p_email: b.email, p_phone: b.phone ?? '', p_message: b.message ?? '',
    }));
  } catch (e) { return failed(e, 'Your request did not go through. Please try again.'); }
}
