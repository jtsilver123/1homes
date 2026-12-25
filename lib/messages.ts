import { dated, people, usd } from './format.ts';
import { we } from './voice.ts';
import type { AutoMail, Booking } from './types.ts';

const long = (d: string) => dated(d, { weekday: 'long', month: 'long', day: 'numeric' });
type Stay = Pick<Booking, 'checkin' | 'checkout'> & Partial<Booking>;

export const mailto = (to: string, subject: string, body: string) => `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
/** With something still to pay, it is a yes but not finished. */
export const confirmedSubject = (home: string, due = 0, asked = false) => asked && due > 0 ? `Your price for ${home}, and your dates are held` : due > 0 ? `It’s a yes: your stay at ${home}` : `Your stay at ${home} is confirmed`;

/** The email a guest gets once their stay is confirmed. Another site takes its own payment, so money is only for stays booked here. `arrival` is the home's own check-in line; `page` is their private page, and `payHere` means it says how to pay: by card, or for an owner's own guest, in the owner's words. */
export function confirmation(b: Stay, home: string, arrival = '', page = '', payHere = false, asked = false) {
  const total = Number(b.total ?? 0), due = total - Number(b.paid ?? 0);
  // Paid directly, with the way to pay on their page: the steps in order, so nobody has to ask what comes next. Where the money goes is never in an email.
  if (!b.channel && b.sent && payHere && page && due > 0) return we([
    `Hi ${(b.advisor?.name || b.name || '').split(' ')[0]},`,
    asked ? `Good news: ${home} is free for your dates, and we are holding them for ${b.advisor?.name ? 'your client' : 'you'}. ${long(b.checkin)} to ${long(b.checkout)}${b.guests ? `, ${people(b.guests)}` : ''}.` : `It is a yes. ${home} is held for ${b.advisor?.name ? 'your client' : 'you'}: ${long(b.checkin)} to ${long(b.checkout)}${b.guests ? `, ${people(b.guests)}` : ''}.`,
    `${asked ? 'Your price for the whole stay' : 'Total'}: ${usd(total)}${b.no_refund ? '. Once you have paid, it is non-refundable. If the owners have to cancel, you get everything back.' : ''}${due < total ? `\nStill to pay: ${usd(due)}` : ''}`,
    `What to do next, all on your private page:\n${page}`,
    [...b.needs_sign ? ['Read and sign the rental agreement.'] : [], `Pay the owners directly: ${usd(due)}${b.pay_by ? ` by ${long(b.pay_by)}` : ''}. How to pay is on the page.`, 'Tap “I have sent it” there. The owners email you when it arrives.', 'Tell the owners when you land and if you need anything. How to get in shows there from a week before you arrive.'].map((t, i) => `${i + 1}. ${t}`).join('\n'),
    `${arrival ? `${arrival} ` : ''}Only share the link with your group. Any questions? ${b.advisor?.name && !b.hidden ? 'Reply to this email.' : 'Write to the owners there.'}${asked ? ' If you would rather not stay, tell the owners and you owe nothing.' : ''}`].join('\n\n'));
  return we(`Hi ${(b.advisor?.name || b.name || '').split(' ')[0]},\n\nYour ${b.advisor?.name ? 'client’s stay' : 'stay'} at ${home} is confirmed: ${long(b.checkin)} to ${long(b.checkout)}${b.guests ? `, ${people(b.guests)}` : ''}.\n\n${b.channel ? '' : `Total: ${usd(total)}${b.needs_sign && page ? '\nFirst, please read and sign the rental agreement on your private page, below.' : ''}${due > 0 ? `\nStill to pay: ${usd(due)}${b.pay_by ? `, by ${long(b.pay_by)}` : ''}. ${!payHere || !page ? b.hidden && page ? 'Write to the owners on your private page to ask how to pay.' : 'Reply to this email to ask how to pay.' : b.sent ? 'You pay the owners directly. How to pay is on your private page, below.' : 'You can pay by card on your private page, below. Please never pay for it any other way.'}` : '\nPaid in full.'}\n\n`}${arrival ? `${arrival} ` : ''}${page ? `Your private page has everything for your stay. Please open it to tell the owners when you land and if you need anything:\n${page}\n\nOnly share this link with your group. Any questions? ${b.advisor?.name && !b.hidden ? 'Reply to this email.' : 'Write to the owners there.'}` : 'Reply here with your flight details and any questions.'}`);
}

/** Sent as soon as a guest asks. It repeats nothing they typed, so the form cannot be used to send someone else a message. */
export const received = (b: Stay, home: string, page = '', asked = false) =>
  we(`Hello,\n\nWe have your request for ${home}: ${long(b.checkin)} to ${long(b.checkout)}, ${people(b.guests)}${asked ? '' : `, ${usd(Number(b.total ?? 0))}`}${b.no_refund && !asked ? ', non-refundable once you have paid' : ''}.\n\nThe owners will reply by email${asked ? ' with your price and the cancellation terms. If your dates are free, they are held for you.' : '. If it is a yes, the dates are held for you.'} Nothing has been charged.${page ? `\n\n${b.advisor?.name && !b.hidden ? 'Any questions? Reply to this email. See the request at any time' : 'Check your request, or write to the owners, at any time'}:\n${page}` : ' Any questions? Reply to this email.'}\n\nIf this was not you, please ignore this email.`);

/** Sent when an owner marks a direct payment as arrived. */
export const arrived = (b: Pick<Booking, 'name'>, amount: number, page: string) => `Hi ${b.name.split(' ')[0]},\n\nThank you. Your payment of ${usd(amount)} has arrived, and your stay is paid in full.\n\nYour private page has everything for your stay. How to get in shows there from a week before you arrive:\n${page}`;

/** Sent when an owner marks part of a direct payment as arrived. */
export const partly = (b: Pick<Booking, 'name'>, amount: number, left: number, page: string) => `Hi ${b.name.split(' ')[0]},\n\nThank you. We have your ${usd(amount)}. ${usd(left)} is still to pay.\n\nWhen you have sent the rest, please tell us on your private page:\n${page}`;

/** Sent when the owners cannot take a stay. Kind, short, and with a way back. */
export const declined = (b: Stay, home: string, page = '') =>
  `Hi ${(b.advisor?.name || b.name || '').split(' ')[0]},\n\nThank you for asking about ${home}. We are sorry, but we cannot take ${long(b.checkin)} to ${long(b.checkout)}. Nothing was charged.\n\nIf other dates would work, we would love to hear from you${page ? `:\n${page}` : '.'}`;

/** Sent when a confirmed stay is called off. */
export const cancelled = (b: Stay, home: string, page = '') =>
  `Hi ${(b.advisor?.name || b.name || '').split(' ')[0]},\n\nWe are sorry. Your stay at ${home}, ${long(b.checkin)} to ${long(b.checkout)}, has been cancelled.${Number(b.paid ?? 0) > 0 ? ` You paid ${usd(Number(b.paid))}. ${b.sent ? 'You paid the owners directly, so they will write to you about it.' : 'We will write to you about your payment.'}` : ''}\n\n${page && !b.advisor?.name ? `If you have a question, write to the owners on your page:\n${page}` : `Reply to this email if you have a question${page ? `, or see your page:\n${page}` : '.'}`}`;

/** What the emails that go by themselves start as. The owner changes them, and nothing goes until they turn them on. */
export const AUTO: Record<AutoMail['kind'], string> = {
  arrival: 'We are looking forward to having you. Your private page now has the address, the Wi-Fi and whom to call.\n\nPlease tell us there when you land, so we are ready for you.',
  leaving: 'We hope you have loved your stay. Before you go, please close the terrace doors and leave the keys where you found them.\n\nIf you need anything before you leave, write to us on your page.',
};
/** One of those emails, exactly as the guest gets it. `left`: what is still to do before they can get in. */
export const auto = (kind: AutoMail['kind'], b: Stay, home: string, body: string, page: string, arrival = '', left = '') =>
  `Hi ${(b.advisor?.name || b.name || '').split(' ')[0]},\n\n${kind === 'arrival' ? `${b.advisor?.name ? 'Your client’s stay' : 'Your stay'} at ${home} starts on ${long(b.checkin)}.` : `${b.advisor?.name ? 'Your client leaves' : 'You leave'} ${home} on ${long(b.checkout)}.`}${arrival ? ` ${arrival}` : ''}\n\n${body.trim()}${b.advisor?.name && !b.hidden ? '\n\nTo reach us, reply to this email.' : ''}${left ? `\n\n${left}` : ''}\n\n${page}`;
export const autoSubject = (kind: AutoMail['kind'], home: string) => kind === 'arrival' ? `Getting ready for your stay at ${home}` : `Before you leave ${home}`;

/** A thank-you after a stay booked direct, for the owner to send in their own words. */
export const thanks = (b: Stay, home: string, page: string) =>
  `Hi ${(b.name ?? '').split(' ')[0]},\n\nThank you for staying at ${home}. It was a pleasure to have you.\n\n${!b.typed && !b.channel && !b.gift?.from && !b.advisor?.name ? 'If you have a minute, a few words about your stay would help other guests. You can write them on your private page, and book again or tell a friend there too:' : 'You can use your private page to book again or tell a friend about the home:'}\n${page}\n\nWe hope to see you again.`;
/** What a guest who stayed sends a friend. */
export const inviteText = (i: { name: string; sender: string; home: string; link: string }) => `Hi ${i.name}, we stayed at ${i.home} in Cabo and thought of you. Have a look:\n\n${i.link}\n\n${i.sender}`;
