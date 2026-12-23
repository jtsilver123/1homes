import { fmt, usd } from './format.ts';
import type { Booking } from './types.ts';

const long = (d: string) => fmt(d, { weekday: 'long', month: 'long', day: 'numeric' });
type Stay = Pick<Booking, 'checkin' | 'checkout'> & Partial<Booking>;

export const mailto = (to: string, subject: string, body: string) => `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
export const confirmedSubject = (home: string) => `Your stay at ${home} is confirmed`;

/** The email a guest gets once their stay is confirmed. */
export function confirmation(b: Stay, home: string) {
  const total = Number(b.total ?? 0), due = total - Number(b.paid ?? 0);
  return `Hi ${(b.name ?? '').split(' ')[0]},\n\nYour stay at ${home} is confirmed: ${long(b.checkin)} to ${long(b.checkout)}${b.guests ? `, ${b.guests} guests` : ''}.\n\nTotal: ${usd(total)}${due > 0 ? `\nStill due: ${usd(due)}` : '\nPaid in full.'}\n\nCheck-in is from 3 pm and check-out is by 12 pm. Reply here with your flight details and any questions.`;
}

/** Sent as soon as a guest asks. It repeats nothing they typed, so the form cannot be used to send someone else a message. */
export const received = (b: Stay, home: string) =>
  `Hello,\n\nWe have your request for ${home}: ${long(b.checkin)} to ${long(b.checkout)}, ${b.guests} guests, ${usd(Number(b.total ?? 0))}.\n\nThe owners will reply by email. Nothing has been charged, and the dates are held once they approve.\n\nIf you did not ask for this, you can ignore it.`;
