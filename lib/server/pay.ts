import 'server-only';
import { GuestError, UUID, db, failed, reply, row } from './db.ts';
import { cardKept } from './deposit.ts';
import { stayUrl } from './email.ts';
import { people } from '../format.ts';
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
    const b = (await db<(Booking & { open_session: string | null })[]>(`bookings?guest_key=eq.${key}&select=*`, 'GET'))[0], home = await row<HomeRow>('homes', b.home), due = Math.round((Number(b.total) - Number(b.paid)) * 100);
    // One payment page per stay: pressing again returns to the one already open.
    if (b.open_session) {
      const s = await stripe<{ status: string; url: string | null; amount_total: number; payment_status: string }>(`checkout/sessions/${b.open_session}`);
      if (s.status === 'complete') throw new GuestError('Your payment is already on its way. Please refresh the page in a minute.');
      if (s.status === 'open' && s.url && s.amount_total === due) return reply({ url: s.url });
      if (s.status === 'open') await stripe(`checkout/sessions/${b.open_session}/expire`, {});
    }
    if (b.status === 'hold') throw new GuestError('This payment page has closed. Please choose your dates again.');
    const slot = Math.floor(Date.now() / 1000 / HALF);
    const r = await stripe<{ id: string; url: string }>('checkout/sessions', {
      mode: 'payment', ...(b.email && { customer_email: b.email }), client_reference_id: b.id, success_url: `${stayUrl(b.guest_key)}?paid=1`, cancel_url: stayUrl(b.guest_key),
      ...cardKept(Number(b.deposit)), expires_at: String((slot + 1) * HALF + 31 * 60), 'payment_method_types[0]': 'card', 'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': 'usd', 'line_items[0][price_data][unit_amount]': String(due),
      'line_items[0][price_data][product_data][name]': `${homeOf(home!.data).name}, ${b.checkin} to ${b.checkout}`,
      'line_items[0][price_data][product_data][description]': [b.guests && `${people(b.guests)}.`, b.terms || s.cancellation].filter(Boolean).join(' ') || 'Your stay',
    }, `pay-${b.id}-${due}-${slot}-${b.open_session ?? 'first'}${Number(b.deposit) > 0 ? '-kept' : ''}` /* `slot`, because Stripe refuses a key reused with another closing time */);
    await db(`bookings?id=eq.${b.id}`, 'PATCH', { open_session: r.id });
    return reply({ url: r.url });
  } catch (e) { return failed(e, 'Card payment is not available right now. You have not been charged.'); }
}
