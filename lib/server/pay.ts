import 'server-only';
import { GuestError, UUID, db, failed, reply, row } from './db.ts';
import { stayUrl } from './email.ts';
import { stripe } from './stripe.ts';
import { homeOf } from '../site.ts';
import type { Booking, GuestStay, HomeRow } from '../types.ts';

const HALF = 1800;

/** A guest pays for a stay the owners approved, from their own private page. The database decides whether and how much. */
export async function handler(req: Request) {
  try {
    const { key } = await req.json() as { key?: string };
    const s = UUID.test(String(key)) ? await db<GuestStay | null>('rpc/guest_stay', 'POST', { p_key: key }) : null;
    if (!s?.payable) throw new GuestError('There is nothing to pay here. Refresh the page to see where things stand.');
    const b = (await db<Booking[]>(`bookings?guest_key=eq.${key}&select=*`, 'GET'))[0], home = await row<HomeRow>('homes', b.home), due = Math.round((Number(b.total) - Number(b.paid)) * 100);
    // Pressing twice within the half hour opens the same payment, so one stay is not paid twice.
    const now = Math.floor(Date.now() / 1000), slot = Math.floor(now / HALF);
    const r = await stripe<{ url: string }>('checkout/sessions', {
      mode: 'payment', customer_email: b.email, client_reference_id: b.id, success_url: `${stayUrl(b.guest_key)}?paid=1`, cancel_url: stayUrl(b.guest_key),
      expires_at: String((slot + 1) * HALF + 31 * 60), 'payment_method_types[0]': 'card', 'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': 'usd', 'line_items[0][price_data][unit_amount]': String(due),
      'line_items[0][price_data][product_data][name]': `${homeOf(home!.data).name}, ${b.checkin} to ${b.checkout}`,
      'line_items[0][price_data][product_data][description]': `${b.guests} guests. ${home!.data.cancellation}`,
    }, `pay-${b.id}-${due}-${slot}`);
    return reply({ url: r.url });
  } catch (e) { return failed(e, 'Card payment is not available right now. You have not been charged.'); }
}
