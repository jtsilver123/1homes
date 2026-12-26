import 'server-only';
import { GuestError, UUID, db, failed, reply } from './db.ts';
import { requested, viaAdvisor, viaInvite, viaOwner, viaPartner } from './email.ts';
import type { StayRequest } from '../types.ts';

/** Saves a guest's request. It holds no dates until an owner approves it. */
export async function handler(req: Request) {
  try {
    const b = await req.json() as StayRequest;
    if (String(b.phone ?? '').replace(/\D/g, '').length < 7) throw new GuestError('Please add a phone number, so the owners can reach you.');
    const r = await db<{ id: string; total?: number; key: string; again?: boolean }>('rpc/request_stay', 'POST', {
      p_home: b.home, p_in: b.checkin, p_out: b.checkout, p_guests: b.guests,
      p_name: b.name, p_email: b.email, p_phone: b.phone ?? '', p_message: b.message ?? '',
      p_invite: UUID.test(String(b.invite)) ? b.invite : null, p_no_refund: b.noRefund === true,
    });
    if (r.again) return reply(r); // pressed twice: already saved, and the owners already know
    await viaInvite(b.invite, { p_booking: r.id });
    await viaOwner(b.sent, r.id);
    await viaAdvisor(b.advisor, r.id);
    await viaPartner(b.partner, r.id);
    await requested(r.id);
    return reply(r);
  } catch (e) { return failed(e, 'Your request did not go through. Please try again.'); }
}
