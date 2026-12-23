import { fmt, usd } from './format.ts';
import type { Booking } from './types.ts';

const long = (d: string) => fmt(d, { weekday: 'long', month: 'long', day: 'numeric' });
type Stay = Pick<Booking, 'checkin' | 'checkout'> & Partial<Booking>;

export const mailto = (to: string, subject: string, body: string) => `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
export const confirmedSubject = (home: string) => `Your stay at ${home} is confirmed`;

/** The email a guest gets once their stay is confirmed. `arrival` is the home's own check-in line; `page` is their private page. */
export function confirmation(b: Stay, home: string, arrival = '', page = '', payOnline = false) {
  const total = Number(b.total ?? 0), due = total - Number(b.paid ?? 0);
  return `Hi ${(b.advisor?.name || b.name || '').split(' ')[0]},\n\nYour stay at ${home} is confirmed: ${long(b.checkin)} to ${long(b.checkout)}${b.guests ? `, ${b.guests} guests` : ''}.\n\nTotal: ${usd(total)}${due > 0 ? `\nStill due: ${usd(due)}${payOnline && page ? '. You can pay by card on your page.' : ''}` : '\nPaid in full.'}\n\n${arrival ? `${arrival} ` : ''}${page ? `Your own page has everything for your stay, and is where to tell us when you land and what would make it special:\n${page}\n\nPlease keep that link to yourself and your group. Reply here with any questions.` : 'Reply here with your flight details and any questions.'}`;
}

/** Sent as soon as a guest asks. It repeats nothing they typed, so the form cannot be used to send someone else a message. */
export const received = (b: Stay, home: string, page = '') =>
  `Hello,\n\nWe have your request for ${home}: ${long(b.checkin)} to ${long(b.checkout)}, ${b.guests} guests, ${usd(Number(b.total ?? 0))}.\n\nThe owners will reply by email. Nothing has been charged, and the dates are held once they approve.${page ? `\n\nSee where things stand at any time:\n${page}` : ''}\n\nIf you did not ask for this, you can ignore it.`;

/** Sent when the owners cannot take a stay. Kind, short, and with a way back. */
export const declined = (b: Stay, home: string, page = '') =>
  `Hi ${(b.advisor?.name || b.name || '').split(' ')[0]},\n\nThank you for asking about ${home}. We are sorry, but we cannot take ${long(b.checkin)} to ${long(b.checkout)}. Nothing was charged.\n\nIf other dates would work, we would love to hear from you${page ? `:\n${page}` : '.'}`;

/** A thank-you after a stay booked direct, for the owner to send in their own words. */
export const thanks = (b: Stay, home: string, page: string) =>
  `Hi ${(b.name ?? '').split(' ')[0]},\n\nThank you for staying at ${home}. It was a pleasure to have you.\n\nYour page is still yours. If you would like to come back, or have a friend who would love it here, you can do both from there:\n${page}\n\nWe hope to see you again.`;
/** What a guest who stayed sends a friend. */
export const inviteText = (i: { name: string; sender: string; home: string; link: string }) => `Hi ${i.name}, we stayed at ${i.home} in Cabo and thought of you. Have a look:\n\n${i.link}\n\n${i.sender}`;
