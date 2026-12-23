import 'server-only';
import { db, env, failed, reply } from './db.ts';
import type { Booking, SiteData, StayRequest } from '../types.ts';

/** Holds the dates, then sends the guest to Stripe. Only runs when "Take payment online" is on in the admin. */
export async function handler(req: Request) {
  try {
    const { settings } = await db<SiteData>('rpc/get_site', 'POST', {});
    if (!settings.instantBook || settings.sample) return reply({ error: 'Online payment is not open yet.' }, 503);
    const b = await req.json() as StayRequest;
    const stay = await db<Booking>('rpc/add_stay', 'POST', {
      p_status: 'hold', p_in: b.checkin, p_out: b.checkout, p_guests: b.guests,
      p_name: b.name, p_email: b.email, p_phone: b.phone ?? '', p_message: b.message ?? '',
    });
    const site = env('SITE_URL').replace(/\/$/, '');
    const r = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: { authorization: `Bearer ${env('STRIPE_SECRET_KEY')}`, 'content-type': 'application/x-www-form-urlencoded', 'idempotency-key': stay.id },
      body: new URLSearchParams({
        mode: 'payment', customer_email: stay.email, client_reference_id: stay.id,
        success_url: `${site}/#booked`, cancel_url: `${site}/#book`,
        expires_at: String(Math.floor(Date.now() / 1000) + 31 * 60),
        'payment_method_types[0]': 'card',
        'line_items[0][quantity]': '1',
        'line_items[0][price_data][currency]': 'usd',
        'line_items[0][price_data][unit_amount]': String(Math.round(Number(stay.total) * 100)),
        'line_items[0][price_data][product_data][name]': `Cabo home, ${stay.checkin} to ${stay.checkout}`,
        'line_items[0][price_data][product_data][description]': `${stay.guests} guests. ${settings.cancellation}`,
      }),
    });
    const s = await r.json() as { url?: string; error?: { message?: string } };
    if (!r.ok) {
      await db(`bookings?id=eq.${stay.id}`, 'PATCH', { status: 'expired' });
      throw new Error(s.error?.message);
    }
    return reply({ url: s.url });
  } catch (e) { return failed(e, 'Booking is temporarily offline. You have not been charged.'); }
}
