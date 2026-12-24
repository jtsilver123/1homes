import 'server-only';
import { db, env, row } from './db.ts';
import type { Booking } from '../types.ts';
import { push } from './direct.ts';
import { keep } from './deposit.ts';
import { clashes, paid, stray } from './email.ts';

async function signed(raw: string, header: string) {
  const parts = header.split(',').map(p => p.split('=') as [string, string]);
  const t = parts.find(([k]) => k === 't')?.[1] ?? '', secret = env('STRIPE_WEBHOOK_SECRET');
  if (!secret || !(Math.abs(Date.now() / 1000 - Number(t)) <= 300)) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  for (const [k, v] of parts) {
    if (k !== 'v1' || !/^[0-9a-f]{64}$/.test(v)) continue;
    const sig = Uint8Array.from(v.match(/../g)!, h => parseInt(h, 16));
    if (await crypto.subtle.verify('HMAC', key, sig, enc.encode(`${t}.${raw}`))) return true;
  }
  return false;
}

/** Stripe tells us a stay was paid; the booking becomes confirmed. */
export async function handler(req: Request) {
  const raw = await req.text();
  if (!(await signed(raw, req.headers.get('stripe-signature') ?? ''))) return new Response('Bad signature', { status: 400 });
  const { type, data } = JSON.parse(raw), s = data.object;
  // The card kept for damage, saved alone or while paying. If this fails, Stripe tells us again.
  if (type === 'checkout.session.completed' && s.client_reference_id && s.customer && s.metadata?.deposit) {
    try { await keep(s); } catch (e) { console.error('Card not kept:', (e as Error).message); return new Response('Card not kept', { status: 500 }); }
  }
  if (type === 'checkout.session.completed' && s.payment_status === 'paid' && s.client_reference_id) {
    let r: string | null = null;
    try {
      r = await db<string | null>('rpc/confirm_payment', 'POST', { p_id: s.client_reference_id, p_session: s.id, p_amount: s.amount_total / 100 });
    } catch (e) {
      console.error(e);
      return new Response('Database error', { status: 500 }); // Stripe retries
    }
    if (r === null || r === 'twice') await stray(s.client_reference_id, s.amount_total / 100, r === 'twice');
    await paid(s.client_reference_id);
    const stay = await row<Booking>('bookings', s.client_reference_id).catch(() => undefined); if (stay) await push(stay.home);
    await clashes();
  }
  return new Response('ok');
}
