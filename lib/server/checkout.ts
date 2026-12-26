import 'server-only';
import { UUID, db, failed, reply, row } from './db.ts';
import { cardKept } from './deposit.ts';
import { requested, stayUrl, viaAdvisor, viaInvite, viaOwner, viaPartner } from './email.ts';
import { people } from '../format.ts';
import { stripe } from './stripe.ts';
import { NO_REFUND, homeOf } from '../site.ts';
import type { Booking, HomeRow, StayRequest } from '../types.ts';

/** Holds the dates, then sends the guest to Stripe. Only runs when "Take payment online" is on in the admin. An owner's own guest is asked for no card. */
export async function handler(req: Request) {
  try {
    const b = await req.json() as StayRequest, home = await row<HomeRow>('homes', b.home), settings = home?.data;
    if (!settings?.instantBook || settings.sample) return reply({ error: 'Online payment is not open yet.' }, 503);
    const stay = await db<Booking>('rpc/add_stay', 'POST', {
      p_home: b.home, p_status: 'hold', p_in: b.checkin, p_out: b.checkout, p_guests: b.guests,
      p_name: b.name, p_email: b.email, p_phone: b.phone ?? '', p_message: b.message ?? '',
      p_invite: UUID.test(String(b.invite)) ? b.invite : null, p_no_refund: b.noRefund === true,
    });
    await viaInvite(b.invite, { p_booking: stay.id });
    await viaOwner(b.sent, stay.id);
    await viaAdvisor(b.advisor, stay.id);
    await viaPartner(b.partner, stay.id);
    // Known only now that their link has been counted. An owner's own guest asks, and pays the owner once they say yes.
    if ((await row<Booking>('bookings', stay.id))?.sent) {
      // Ending the hold first puts back any dates the owner was keeping for this guest.
      for (const x of [{ status: 'expired' }, { status: 'request', hold_until: null }]) await db(`bookings?id=eq.${stay.id}`, 'PATCH', x);
      await requested(stay.id);
      return reply({ id: stay.id, total: Number(stay.total), key: stay.guest_key });
    }
    try {
      const s = await stripe<{ id: string; url: string }>('checkout/sessions', {
        mode: 'payment', customer_email: stay.email, client_reference_id: stay.id,
        success_url: `${stayUrl(stay.guest_key)}?paid=1`, cancel_url: stayUrl(stay.guest_key), // where they can carry on, since these dates are now held for them
        ...cardKept(Number(stay.deposit)),
        expires_at: String(Math.floor(Date.now() / 1000) + 31 * 60),
        'payment_method_types[0]': 'card',
        'line_items[0][quantity]': '1',
        'line_items[0][price_data][currency]': 'usd',
        'line_items[0][price_data][unit_amount]': String(Math.round(Number(stay.total) * 100)),
        'line_items[0][price_data][product_data][name]': `${homeOf(settings).name}, ${stay.checkin} to ${stay.checkout}`,
        'line_items[0][price_data][product_data][description]': `${people(stay.guests)}. ${stay.no_refund ? NO_REFUND : settings.cancellation}`,
      }, stay.id);
      await db(`bookings?id=eq.${stay.id}`, 'PATCH', { open_session: s.id });
      return reply({ url: s.url });
    } catch (e) {
      await db(`bookings?id=eq.${stay.id}`, 'PATCH', { status: 'expired' });
      throw e;
    }
  } catch (e) { return failed(e, 'You cannot book online right now. You have not been charged. Please try again later.'); }
}
