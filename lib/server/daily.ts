import 'server-only';
import { db, env, reply } from './db.ts';
import { forget } from './deposit.ts';
import { automatic, nudge, type Nudge } from './email.ts';

/** Each morning in Cabo: the emails owners turned on, reminders to owners, and cards we no longer need. */
export async function handler(req: Request) {
  if (!env('SYNC_KEY') || req.headers.get('x-sync-key') !== env('SYNC_KEY')) return reply({ error: 'Not allowed.' }, 403);
  let sent = 0, nudges = 0, cards = 0, ok = true;
  // Without email set up nothing is taken, so nothing is lost.
  if (env('EMAIL_FROM') && env('RESEND_API_KEY')) try {
    for (const m of await db<{ booking: string; kind: 'arrival' | 'leaving'; body: string }[]>('rpc/take_mails', 'POST', {}) ?? []) {
      try { await automatic(m); sent++; } catch (e) { console.error('Guest email not sent:', (e as Error).message); await db('rpc/mail_failed', 'POST', { p_booking: m.booking, p_kind: m.kind }).catch(x => console.error((x as Error).message)); }
    }
  } catch (e) { ok = false; console.error('Guest emails:', (e as Error).message); }
  if (env('EMAIL_FROM') && env('RESEND_API_KEY')) try {
    for (const n of await db<{ booking: string; kind: Nudge }[]>('rpc/take_nudges', 'POST', {}) ?? []) {
      try { await nudge(n.booking, n.kind); nudges++; } catch (e) { console.error('Reminder not sent:', (e as Error).message); await db('rpc/nudge_failed', 'POST', { p_booking: n.booking, p_kind: n.kind }).catch(x => console.error((x as Error).message)); }
    }
  } catch (e) { ok = false; console.error('Reminders:', (e as Error).message); }
  if (env('STRIPE_SECRET_KEY')) try { cards = await forget(); } catch (e) { ok = false; console.error('Cards:', (e as Error).message); }
  return reply({ sent, nudges, cards }, ok ? 200 : 502);
}
