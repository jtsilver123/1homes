import 'server-only';
import { env } from './db.ts';

/** Calls Stripe with our secret key. `once` makes a repeated call safe. Without a body it reads. */
export async function stripe<T>(path: string, body?: Record<string, string>, once?: string): Promise<T> {
  const key = env('STRIPE_SECRET_KEY');
  if (!key) throw new Error('Stripe is not connected yet.');
  const r = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(20000),
    headers: { authorization: `Bearer ${key}`, ...(body && { 'content-type': 'application/x-www-form-urlencoded' }), ...(once && { 'idempotency-key': once }) },
    body: body && new URLSearchParams(body),
  });
  const d = await r.json() as T & { error?: { message?: string } };
  if (!r.ok) throw new Error(d.error?.message ?? `Stripe answered ${r.status}`);
  return d;
}
