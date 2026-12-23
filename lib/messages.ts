import { dated, people, usd } from './format.ts';
import type { Booking } from './types.ts';

const long = (d: string) => dated(d, { weekday: 'long', month: 'long', day: 'numeric' });
type Stay = Pick<Booking, 'checkin' | 'checkout'> & Partial<Booking>;

export const mailto = (to: string, subject: string, body: string) => `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
export const confirmedSubject = (home: string) => `Your stay at ${home} is confirmed`;

/** The email a guest gets once their stay is confirmed. Another site takes its own payment, so money is only for stays booked here. `arrival` is the home's own check-in line; `page` is their private page, and `payHere` means it says how to pay: by card, or for an owner's own guest, in the owner's words. */
export function confirmation(b: Stay, home: string, arrival = '', page = '', payHere = false, taxed = true) {
  const total = Number(b.total ?? 0), due = total - Number(b.paid ?? 0);
  return `Hi ${(b.advisor?.name || b.name || '').split(' ')[0]},\n\nYour ${b.advisor?.name ? 'client’s stay' : 'stay'} at ${home} is confirmed: ${long(b.checkin)} to ${long(b.checkout)}${b.guests ? `, ${people(b.guests)}` : ''}.\n\n${b.channel ? '' : `Total: ${usd(total)}${taxed ? '' : ', taxes not included'}${due > 0 ? `\nStill to pay: ${usd(due)}. ${!payHere || !page ? 'Reply to this email to ask how to pay.' : b.sent ? 'You pay the owners directly. How to pay is on your private page, below.' : 'You can pay by card on your private page, below.'}` : '\nPaid in full.'}\n\n`}${arrival ? `${arrival} ` : ''}${page ? `Your private page has everything for your stay. Please open it to tell the owners when you land and if you need anything:\n${page}\n\nOnly share this link with your group. Any questions? Reply to this email.` : 'Reply here with your flight details and any questions.'}`;
}

/** Sent as soon as a guest asks. It repeats nothing they typed, so the form cannot be used to send someone else a message. */
export const received = (b: Stay, home: string, page = '', taxed = true) =>
  `Hello,\n\nWe have your request for ${home}: ${long(b.checkin)} to ${long(b.checkout)}, ${people(b.guests)}, ${usd(Number(b.total ?? 0))}${taxed ? '' : ', taxes not included'}.\n\nThe owners will reply by email. If they say yes, the dates are held for you. Nothing has been charged.${page ? `\n\nCheck your request at any time:\n${page}` : ''}\n\nIf this was not you, please ignore this email.`;

/** Sent when the owners cannot take a stay. Kind, short, and with a way back. */
export const declined = (b: Stay, home: string, page = '') =>
  `Hi ${(b.advisor?.name || b.name || '').split(' ')[0]},\n\nThank you for asking about ${home}. We are sorry, but we cannot take ${long(b.checkin)} to ${long(b.checkout)}. Nothing was charged.\n\nIf other dates would work, we would love to hear from you${page ? `:\n${page}` : '.'}`;

/** Sent when a confirmed stay is called off. */
export const cancelled = (b: Stay, home: string, page = '') =>
  `Hi ${(b.advisor?.name || b.name || '').split(' ')[0]},\n\nWe are sorry. Your stay at ${home}, ${long(b.checkin)} to ${long(b.checkout)}, has been cancelled.${Number(b.paid ?? 0) > 0 ? ` You paid ${usd(Number(b.paid))}. ${b.sent ? 'You paid the owners directly, so they will write to you about it.' : 'We will write to you about your payment.'}` : ''}\n\nReply to this email if you have a question${page ? `, or see your page:\n${page}` : '.'}`;

/** A thank-you after a stay booked direct, for the owner to send in their own words. */
export const thanks = (b: Stay, home: string, page: string) =>
  `Hi ${(b.name ?? '').split(' ')[0]},\n\nThank you for staying at ${home}. It was a pleasure to have you.\n\n${!b.typed && !b.channel && !b.gift?.from && !b.advisor?.name ? 'If you have a minute, a few words about your stay would help other guests. You can write them on your private page, and book again or tell a friend there too:' : 'You can use your private page to book again or tell a friend about the home:'}\n${page}\n\nWe hope to see you again.`;
/** What a guest who stayed sends a friend. */
export const inviteText = (i: { name: string; sender: string; home: string; link: string }) => `Hi ${i.name}, we stayed at ${i.home} in Cabo and thought of you. Have a look:\n\n${i.link}\n\n${i.sender}`;
