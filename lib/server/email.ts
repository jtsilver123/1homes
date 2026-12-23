import 'server-only';
import { db, env } from './db.ts';
import { homeOf } from '../site.ts';
import { confirmation, confirmedSubject, received } from '../messages.ts';
import { fmt, usd } from '../format.ts';
import type { Booking, SiteData } from '../types.ts';

export interface Mail { to: string | string[]; subject: string; text: string; replyTo?: string }

/** Cloudflare Email Service. Kept on an object so tests can replace it. */
export const mailer = {
  async send(m: Mail) {
    const from = env('EMAIL_FROM');
    if (!from) throw new Error('Email is not set up yet.');
    const { env: worker } = await import('cloudflare:workers');
    await worker.EMAIL.send({ ...m, from });
  },
};

/** Alerts must never undo or block the booking they report. */
const quietly = async (what: string, f: () => Promise<unknown>) => { try { await f(); } catch (e) { console.error(`${what} email not sent:`, (e as Error).message); } };
const site = async () => { const { settings } = await db<SiteData>('rpc/get_site', 'POST', {}); return { settings, home: homeOf(settings).name }; };
const booking = async (id: string) => (await db<Booking[]>(`bookings?id=eq.${encodeURIComponent(id)}&select=*`, 'GET'))?.[0];
const dates = (b: Booking) => `${fmt(b.checkin)} to ${fmt(b.checkout, { month: 'short', day: 'numeric', year: 'numeric' })}`;
const admin = () => `${env('SITE_URL').replace(/\/$/, '')}/admin`;

async function owners(subject: string, text: string, replyTo?: string) {
  const to = await db<string[]>('rpc/owner_emails', 'POST', {});
  if (!to?.length) throw new Error('No owner has an email address.');
  await mailer.send({ to, subject, text: `${text}\n\n${admin()}`, ...(replyTo && { replyTo }) });
}

/** A guest asked for dates: tell the owners, and tell the guest it arrived. */
export async function requested(id: string) {
  await quietly('New request', async () => {
    const b = await booking(id);
    if (!b) return;
    await quietly('Owner', () => owners(`New request: ${dates(b)}`, `${b.name} would like ${dates(b)}, ${b.guests} guests, ${usd(Number(b.total))}.\nEmail: ${b.email}${b.phone ? `\nPhone: ${b.phone}` : ''}${b.message ? `\n\n“${b.message}”` : ''}\n\nApprove or decline:`, b.email));
    const { settings, home } = await site();
    if (settings.contactEmail) await mailer.send({ to: b.email, subject: `We have your request for ${home}`, text: received(b, home), replyTo: settings.contactEmail });
  });
}

/** Emails a guest that their stay is confirmed. Throws a message the owner can act on. */
export async function confirmed(id: string) {
  const b = await booking(id);
  if (!b || b.status !== 'confirmed' || !b.email) throw new Error('Only a confirmed stay with an email address can be emailed.');
  const { settings, home } = await site();
  if (!settings.contactEmail) throw new Error('Add a contact email under Rates first, so guests can reply.');
  await mailer.send({ to: b.email, subject: confirmedSubject(home), text: confirmation(b, home), replyTo: settings.contactEmail });
}

const done = (table: string, id: string) => db(`${table}?id=eq.${id}`, 'PATCH', { alerted_at: new Date().toISOString() });

/** Stripe can report one payment several times; alerted_at keeps it to one email. */
export async function paid(id: string) {
  await quietly('Payment', async () => {
    const b = await booking(id);
    if (!b || b.alerted_at || b.status !== 'confirmed') return;
    await owners(`Booked and paid: ${dates(b)}`, `${b.name} paid ${usd(Number(b.paid))} for ${dates(b)}, ${b.guests} guests. The dates are blocked.`, b.email);
    await done('bookings', id);
    await confirmed(id);
  });
}

/** Two stays on the same dates: the one alert that cannot wait. */
export async function clashes() {
  await quietly('Double booking', async () => {
    for (const b of await db<Booking[]>('bookings?status=eq.conflict&alerted_at=is.null&select=*', 'GET') ?? []) {
      await owners(`Double booked: ${dates(b)}`, `${b.name || 'A guest'} has ${dates(b)}, which overlaps another stay.${Number(b.paid) > 0 ? ` They paid ${usd(Number(b.paid))}.` : ''} Move or cancel one of them.`);
      await done('bookings', b.id);
    }
  });
}

/** A calendar that has been unreadable for hours, so new bookings there are not reaching us. */
export async function calendarDown(c: { id: string; name: string }, error: string) {
  await quietly('Calendar', async () => {
    await owners(`${c.name} calendar is not syncing`, `We have not been able to read the ${c.name} calendar for over 3 hours, so a booking there may not block your other channels.\n\nReason: ${error}\n\nCheck the link under Channels:`);
    await done('channels', c.id);
  });
}
