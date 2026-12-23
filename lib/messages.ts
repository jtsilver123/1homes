import { fmt, usd } from './format.ts';
import type { Booking } from './types.ts';

const long = (d: string) => fmt(d, { weekday: 'long', month: 'long', day: 'numeric' });
type Stay = Pick<Booking, 'checkin' | 'checkout'> & Partial<Booking>;

export const mailto = (to: string, subject: string, body: string) => `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
export const confirmedSubject = (home: string) => `Your stay at ${home} is confirmed`;

/** The email a guest gets once their stay is confirmed. `arrival` is the home's own check-in line; `page` is their private page. */
export function confirmation(b: Stay, home: string, arrival = '', page = '') {
  const total = Number(b.total ?? 0), due = total - Number(b.paid ?? 0);
  return `Hi ${(b.name ?? '').split(' ')[0]},\n\nYour stay at ${home} is confirmed: ${long(b.checkin)} to ${long(b.checkout)}${b.guests ? `, ${b.guests} guests` : ''}.\n\nTotal: ${usd(total)}${due > 0 ? `\nStill due: ${usd(due)}` : '\nPaid in full.'}\n\n${arrival ? `${arrival} ` : ''}${page ? `Your own page has everything for your stay, and is where to tell us when you land and what would make it special:\n${page}\n\nPlease keep that link to yourself and your group. Reply here with any questions.` : 'Reply here with your flight details and any questions.'}`;
}

/** Sent as soon as a guest asks. It repeats nothing they typed, so the form cannot be used to send someone else a message. */
export const received = (b: Stay, home: string, page = '') =>
  `Hello,\n\nWe have your request for ${home}: ${long(b.checkin)} to ${long(b.checkout)}, ${b.guests} guests, ${usd(Number(b.total ?? 0))}.\n\nThe owners will reply by email. Nothing has been charged, and the dates are held once they approve.${page ? `\n\nSee where things stand at any time:\n${page}` : ''}\n\nIf you did not ask for this, you can ignore it.`;
