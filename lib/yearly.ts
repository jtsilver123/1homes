// One year of a home's money, for the owner's accountant. Pure, and in cents until the end, so nothing drifts.
//
// The rule: a stay counts, whole, in the year its guest arrives, once that day has come, at the price saved on the stay.
// Only confirmed stays count. A cancelled stay counts only when its money had already been sent to the owner and was not refunded;
// any other money on a stay that did not go ahead is listed as not counted, because nobody has settled whose it is.
import { advisorFee, channelFee, ourFee } from './money.ts';
import type { Booking, Channel, Cost, Payout } from './types.ts';

export const KINDS = ['Cleaning', 'Repairs', 'Building fees', 'Electricity and water', 'Supplies', 'Insurance', 'Property tax', 'Other'];

const cents = (n: unknown) => Math.round(Number(n || 0) * 100), money = (c: number) => c / 100;
const gift = (b: Booking) => !!b.gift?.from;

export interface YearStay {
  id: string; checkin: string; checkout: string; source: string; cancelled: boolean;
  income: number; refund: number; siteFee: number; ourFee: number; /** null: paid by card here, and the charge is known only once we have paid it out. */ cardFee: number | null; advisor: number;
  /** Less every fee known so far. */ left: number;
  /** Booked and confirmed, with no amount typed in. */ missing: boolean; /** Of the price, not marked as paid. */ unpaid: number;
}
export interface Yearly {
  year: string; stays: YearStay[]; costs: Cost[]; bySource: { source: string; stays: number; income: number }[]; byKind: { kind: string; amount: number }[];
  totals: { income: number; refund: number; siteFee: number; ourFee: number; cardFee: number; advisor: number; costs: number; left: number };
  /** How many stays leave these totals short, or still to change. */ missing: number; cardUnknown: number; unpaid: number; gifts: number; ahead: number;
  /** Money on stays that did not go ahead. In no total. */ uncounted: { id: string; checkin: string; checkout: string; source: string; amount: number; why: string }[];
}
interface Input { bookings: Booking[]; payouts: Payout[]; costs: Cost[]; channels: Pick<Channel, 'id' | 'name'>[] }

const guests = (l: Booking[]) => l.filter(b => b.status !== 'blocked');
/** Years with anything in them, newest first. This year is always there. */
export const yearsOf = ({ bookings, costs }: Pick<Input, 'bookings' | 'costs'>, now: string) => {
  const from = guests(bookings).filter(b => b.checkin <= now && (b.status === 'confirmed' || cents(b.paid) > 0 || cents(b.card_paid) > 0)).map(b => b.checkin);
  return [...new Set([now, ...from, ...costs.map(c => c.paid_on)].map(d => d.slice(0, 4)))].sort().reverse();
};

export function yearly({ bookings, payouts, costs, channels }: Input, year: string, now: string): Yearly {
  const here = guests(bookings).filter(b => b.checkin.slice(0, 4) === year).sort((a, b) => a.checkin < b.checkin ? -1 : a.checkin > b.checkin ? 1 : 0);
  const source = (b: Booking) => b.channel ? channels.find(c => c.id === b.channel)?.name ?? 'Another site' : 'Direct', payout = (b: Booking) => payouts.find(p => p.booking === b.id);
  const stays: YearStay[] = [], uncounted: Yearly['uncounted'] = []; let gifts = 0, ahead = 0;
  for (const b of here) {
    const p = payout(b), sure = b.status === 'confirmed', at = { id: b.id, checkin: b.checkin, checkout: b.checkout, source: source(b) };
    if (sure && b.checkin > now) { ahead++; continue; }
    if (sure && gift(b)) { gifts++; continue; }
    if (!sure && (!p || b.refunded_at)) {
      const held = Math.max(cents(b.card_paid), cents(b.paid));
      if (held) uncounted.push({ ...at, amount: money(held), why: b.refunded_at ? 'Did not go ahead, and refunded' : 'Did not go ahead, and not marked as refunded' });
      continue;
    }
    const price = sure ? cents(b.total) : cents(b.card_paid), refund = p ? Math.max(cents(b.card_paid) - cents(p.gross), 0) : 0;
    const site = b.channel ? cents(channelFee(b)) : 0, ours = p ? cents(p.our_fee) : b.channel ? 0 : cents(ourFee(b)), card = p ? cents(p.card_fee) : cents(b.card_paid) ? null : 0, agent = sure ? cents(advisorFee(b)) : 0;
    stays.push({ ...at, cancelled: !sure, income: money(price), refund: money(refund), siteFee: money(site), ourFee: money(ours), cardFee: card === null ? null : money(card), advisor: money(agent), left: money(price - refund - site - ours - (card ?? 0) - agent),
      missing: sure && !price, unpaid: sure && !b.channel ? money(Math.max(price - Math.max(cents(b.paid), cents(b.card_paid)), 0)) : 0 });
  }
  const spent = costs.filter(c => c.paid_on.slice(0, 4) === year).sort((a, b) => a.paid_on < b.paid_on ? -1 : a.paid_on > b.paid_on ? 1 : 0);
  const add = <T,>(l: T[], f: (x: T) => number | null) => money(l.reduce((n, x) => n + cents(f(x)), 0)), out = add(spent, c => c.amount);
  const group = <T,>(l: T[], f: (x: T) => string) => [...new Set(l.map(f))].map(k => [k, l.filter(x => f(x) === k)] as const);
  return {
    year, stays, costs: spent, uncounted, gifts, ahead,
    bySource: group(stays, s => s.source).map(([k, l]) => ({ source: k, stays: l.length, income: add(l, s => s.income) })).sort((a, b) => b.income - a.income),
    byKind: group(spent, c => c.kind).map(([kind, l]) => ({ kind, amount: add(l, c => c.amount) })).sort((a, b) => b.amount - a.amount),
    totals: { income: add(stays, s => s.income), refund: add(stays, s => s.refund), siteFee: add(stays, s => s.siteFee), ourFee: add(stays, s => s.ourFee), cardFee: add(stays, s => s.cardFee), advisor: add(stays, s => s.advisor), costs: out, left: money(cents(add(stays, s => s.left)) - cents(out)) },
    missing: stays.filter(s => s.missing).length, cardUnknown: stays.filter(s => s.cardFee === null).length, unpaid: stays.filter(s => s.unpaid > 0).length,
  };
}

const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
/** What the totals leave out, in plain words. Shown on the page and written in the file. */
export const notesOf = (y: Yearly) => [
  y.missing > 0 && `${n(y.missing, 'stay has', 'stays have')} no amount typed in yet, so this total is too low.`,
  y.cardUnknown > 0 && `The card charge on ${n(y.cardUnknown, 'stay', 'stays')} is not known until it is paid out, so it is not taken off yet.`,
  y.unpaid > 0 && `${n(y.unpaid, 'direct stay is', 'direct stays are')} not marked as fully paid. The full price is counted.`,
  y.uncounted.length > 0 && `${n(y.uncounted.length, 'stay', 'stays')} that did not go ahead had money on it that is not counted here. Please check ${y.uncounted.length === 1 ? 'it' : 'them'}.`,
  y.ahead > 0 && `${n(y.ahead, 'stay is', 'stays are')} still to come this year and not counted yet.`,
  y.gifts > 0 && `${n(y.gifts, 'gifted stay', 'gifted stays')} brought in no money.`,
].filter(x => typeof x === 'string');
export const RULES = [
  'A stay counts in the year the guest arrives, once they have arrived.',
  'All amounts are in US dollars. Stays from booking sites show the amounts the owner typed in.',
  'This is a record of what is saved here. It is not tax advice.',
];

type Cell = string | number;
const HEAD = ['Date', 'Until', 'Type', 'Where or what', 'Note', 'Income', 'Refunded', 'Booking site fee', 'Our fee', 'Card charge', 'Travel advisor', 'Cost', 'Left'];
/** The file, row by row. No guest names or contact details: an accountant does not need them. */
export function gridOf(y: Yearly, home: string): Cell[][] {
  const t = y.totals;
  return [
    [`${home}, ${y.year}`], HEAD,
    ...y.stays.map((s): Cell[] => [s.checkin, s.checkout, s.cancelled ? 'Cancelled stay' : 'Stay', s.source, [s.missing && 'No amount yet', s.unpaid > 0 && `$${s.unpaid.toFixed(2)} not marked as paid`].filter(Boolean).join('. '), s.income, s.refund, s.siteFee, s.ourFee, s.cardFee ?? 'Not known yet', s.advisor, 0, s.left]),
    ...y.costs.map((c): Cell[] => [c.paid_on, '', 'Cost', c.kind, c.what, 0, 0, 0, 0, 0, 0, Number(c.amount), -Number(c.amount)]),
    ['', '', 'Total', '', '', t.income, t.refund, t.siteFee, t.ourFee, t.cardFee, t.advisor, t.costs, t.left],
    ...y.uncounted.map((u): Cell[] => [u.checkin, u.checkout, 'Not counted', u.source, `${u.why}: $${u.amount.toFixed(2)}`]),
    [], ...[...notesOf(y), ...RULES].map(x => [x]),
  ];
}
/** A spreadsheet runs a cell that starts like a formula, so typed-in words are marked as text. */
const text = (s: string) => /^\s*[=+\-@\uFF1D\uFF0B\uFF0D\uFF20]/.test(s) || /^[\t\r\n]/.test(s) ? `'${s}` : s;
const cell = (c: Cell) => typeof c === 'number' ? c.toFixed(2) : text(c);
export const csvOf = (g: Cell[][]) => '\uFEFF' + g.map(r => r.map(c => { const s = cell(c); return /[",\r\n\t]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\r\n') + '\r\n';
/** For pasting straight into a spreadsheet. */
export const pasteOf = (g: Cell[][]) => g.map(r => r.map(c => cell(c).replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n');
