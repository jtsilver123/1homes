import 'server-only';
import { GuestError, db, refused, reply, row, runs } from './db.ts';
import { letter } from './email.ts';
import type { Booking } from '../types.ts';

/** Sends a guest the reply an owner has read and approved. The words may have been drafted by AI; the tap is always the owner's. */
export async function handler(req: Request) {
  const { id, text } = await req.json().catch(() => ({})) as { id?: string; text?: string }, b = await row<Booking>('bookings', id), words = String(text ?? '').trim();
  if (!b || !(await runs(req, b.home))) return refused();
  try {
    const saved = await db<string>('rpc/write_letter', 'POST', { p_booking: b.id, p_body: words });
    await letter(b, words);
    // It has gone, so a record that fails to update must not invite them to send it twice.
    await db(`letters?id=eq.${saved}`, 'PATCH', { sent_at: new Date().toISOString() }).catch(e => console.error('Letter not marked as sent:', (e as Error).message));
    return reply({ sent: true });
  } catch (e) {
    if (e instanceof GuestError) return reply({ error: e.message }, 409);
    console.error('Reply not sent:', (e as Error).message);
    return reply({ error: /contact email/.test((e as Error).message) ? (e as Error).message : 'The email was not sent. Please try again, or use your own email.' }, 502);
  }
}
