import 'server-only';
import { UUID, db, failed, reply, row } from './db.ts';
import { stayUrl, viaAdvisor, viaInvite, viaOwner } from './email.ts';
import { people } from '../format.ts';
import { stripe } from './stripe.ts';
import { homeOf } from '../site.ts';
import type { Booking, HomeRow, StayRequest } from '../types.ts';

/** Holds the dates, then sends the guest to Stripe. Only runs when "Take payment online" is on in the admin. */
export async function handler(req: Request) {
  try {
    const b = await req.json() as StayRequest, home = await row<HomeRow>('homes', b.home), settings = home?.data;
    if (!settings?.instantBook || settings.sample) return reply({ error: 'Online payment is not open yet.' }, 503);
    const stay = await db<Booking>('rpc/add_stay', 'POST', {
      p_home: b.home, p_status: 'hold', p_in: b.checkin, p_out: b.checkout, p_guests: b.guests,
      p_name: b.name, p_email: b.email, p_phone: b.phone ?? '', p_message: b.message ?? '',
      p_invite: UUID.test(String(b.invite)) ? b.invite : null,
    });
    await viaInvite(b.invite, { p_booking: stay.id });
    await viaOwner(b.sent, stay.id);
    await viaAdvisor(b.advisor, stay.id);
    try {
      const s = await stripe<{ id: string; url: string }>('checkout/sessions', {
        mode: 'payment', customer_email: stay.email, client_reference_id: stay.id,
        success_url: `${stayUrl(stay.guest_key)}?paid=1`, cancel_url: stayUrl(stay.guest_key), // where they can carry on, since these dates are now held for them
        expires_at: String(Math.floor(Date.now() / 1000) + 31 * 60),
        'payment_method_types[0]': 'card',
        'line_items[0][quantity]': '1',
        'line_items[0][price_data][currency]': 'usd',
        'line_items[0][price_data][unit_amount]': String(Math.round(Number(stay.total) * 100)),
        'line_items[0][price_data][product_data][name]': `${homeOf(settings).name}, ${stay.checkin} to ${stay.checkout}`,
        'line_items[0][price_data][product_data][description]': `${people(stay.guests)}. ${settings.cancellation}`,
      }, stay.id);
      await db(`bookings?id=eq.${stay.id}`, 'PATCH', { open_session: s.id });
      return reply({ url: s.url });
    } catch (e) {
      await db(`bookings?id=eq.${stay.id}`, 'PATCH', { status: 'expired' });
      throw e;
    }
  } catch (e) { return failed(e, 'You cannot book online right now. You have not been charged. Please try again later.'); }
}
