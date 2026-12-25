import { add } from './pricing.ts';
import type { Booking } from './types.ts';

/* The rules for guests who found a home here. The database decides (supabase/migrations/0026_around.sql); these say the same for the preview and our emails, and test/around.test.js compares them. */

type Stay = Pick<Booking, 'status' | 'checkin' | 'channel' | 'card_paid'> & Partial<Booking> & { real_in?: string | null };

/** They found the home here by themselves. */
export const foundHere = (b: Stay) => !b.channel && !b.sent && !b.typed && !b.held && b.status !== 'blocked' && !b.claim;
/** They pay the owner directly: the owner's own guest, or anyone who books our own home while card payment is off (phase 1A). */
export const paysOwner = (b: Pick<Booking, 'channel' | 'sent' | 'our_pct' | 'card_paid'>, payOnline?: boolean) => !b.channel && (!!b.sent || (!payOnline && !Number(b.our_pct) && !Number(b.card_paid)));
/** Owners do not see how to reach a guest we found until they have paid. Where we take no card, that is once the owner says yes. With no fee on the stay there is nothing to protect. */
export const hidesContact = (b: Stay, payOnline: boolean | undefined, today: string) => {
  const in_ = b.real_in && b.real_in > b.checkin ? b.real_in : b.checkin;
  return Number(b.our_pct) > 0 && !b.channel && !b.sent && !b.typed && !b.held && b.status !== 'blocked' && !(Number(b.card_paid) > 0) && !(b.status === 'confirmed' && (in_ <= today || !payOnline));
};
/** Leaves out emails and phone numbers. Dates such as 2027-04-10 stay. */
export const noContacts = (t: string) => t.replace(/[^\s@]+@[^\s@]+/g, '[email left out]').replace(/(\d{4})-(\d\d)-(\d\d)/g, '$1‧$2‧$3').replace(/\+?\d([\s().-]*\d){9,}/g, '[number left out]').replaceAll('‧', '-');

const digits = (p?: string) => (p ?? '').replace(/\D/g, ''), plain = (n?: string) => (n ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
export const sameGuest = (a: Partial<Booking>, b: Partial<Booking>): 'email' | 'phone' | 'name' | undefined => {
  const own = !a.advisor?.name && !b.advisor?.name; // an advisor sends many different guests
  if (own && a.email?.trim() && plain(a.email) === plain(b.email)) return 'email';
  if (own && digits(a.phone).length >= 10 && digits(a.phone).slice(-10) === digits(b.phone).slice(-10)) return 'phone';
  if (/\S\s+\S/.test(a.name?.trim() ?? '') && plain(a.name) === plain(b.name)) return 'name';
};
/** Whether we introduced this guest in the last year, for a stay that would otherwise be the owner's own. */
export function whoseGuest(b: Booking, all: Booking[], today: string): Booking['claim'] {
  const list = all.filter(x => x.home === b.home && x.id !== b.id), year = add(today, -365), on = (x: Booking) => x.created_at.slice(0, 10);
  const f = list.filter(x => foundHere(x) && on(x) > year && sameGuest(x, b)).sort((x, y) => x.created_at < y.created_at ? -1 : 1)[0];
  const claim = (x: Booking, why: NonNullable<Booking['claim']>['why'], flag?: boolean) => ({ why, since: on(x), until: add(on(x), 365), ...(flag && { flag }) });
  if (f) return list.some(x => x.status === 'confirmed' && sameGuest(x, b) && ((x.sent && !x.channel && x.created_at < f.created_at) || (foundHere(x) && x.checkout <= today && on(x) <= year))) ? null : claim(f, sameGuest(f, b)!, !!b.channel);
  const same = list.find(x => foundHere(x) && ['request', 'declined', 'cancelled'].includes(x.status) && x.checkin === b.checkin && x.checkout === b.checkout && on(x) > add(today, -90));
  return same && b.typed ? claim(same, 'dates', true) : null;
}
/** For us to look at: a guest we think we found, or one who was marked as paid without paying here. */
export const toCheck = (b: Booking, payOnline?: boolean) => b.claim_ok || !['request', 'confirmed'].includes(b.status) ? undefined : b.claim ? 'claim' as const : payOnline && foundHere(b) && b.status === 'confirmed' && Number(b.paid) > Number(b.card_paid) ? 'paid' as const : undefined;
