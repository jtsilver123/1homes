// What an owner might change, worked out only from this home's own calendar, rates and seasons. It suggests; the owner decides.
import { YEAR } from './cabo.ts';
import { add, nights, season } from './pricing.ts';
import type { Booking, Channel, HomeRow, Official, Season, Settings } from './types.ts';

type Stay = Pick<Booking, 'status' | 'checkin' | 'checkout' | 'hold_until' | 'gift'>;
/** Dates kept for someone whose time has run out are free again. */
export const lapsed = (b: Pick<Booking, 'status' | 'hold_until'>) => b.status === 'hold' && !!b.hold_until && Date.parse(b.hold_until) < Date.now();
export interface Advice { key: string; name: string; from: number; to: number; why: string; when: [string, string] | null; settings: Settings }
/** `short`: fewer nights than the home's minimum, so no guest can book it. */
export interface Open { key: string; from: string; to: string; nights: number; /** The lowest and highest night in it. */ rate: number; top: number; short: boolean; why: string }

/** Weeks when travel to Cabo usually changes. `by` is our own starting point, not a market figure. */
const EVENTS: { name: string; from: string; to: string; by: number; min: number; why: string }[] = [
  { name: 'Christmas and New Year', from: '12-20', to: '01-04', by: .5, min: 7, why: 'These are usually the most sought-after nights of the year.' },
  { name: 'Presidents’ week', from: '02-12', to: '02-22', by: .15, min: 4, why: 'Many US schools close, Canada has a long weekend, and the whales are here.' },
  { name: 'Spring break', from: '03-08', to: '04-05', by: .15, min: 4, why: 'US and Canadian school holidays fall across these weeks.' },
  { name: 'Thanksgiving week', from: '11-20', to: '11-30', by: .2, min: 4, why: 'US families travel, and the hot season has passed.' },
  { name: 'Late summer', from: '08-15', to: '10-10', by: -.15, min: 0, why: 'The hottest weeks, with the most rain, are usually the quietest.' },
];
const near = (n: number) => Math.round(n / 25) * 25;
const inside = (s: { from: string; to: string }, d: string) => { const m = d.slice(5); return s.from <= s.to ? m >= s.from && m <= s.to : m >= s.from || m <= s.to; };
const span = (s: { from: string; to: string }) => { const n = nights(`2027-${s.from}`, `2027-${s.to}`); return n < 0 ? n + 365 : n; };
/** Nights nobody else should be offered: sold, closed, held, asked for or double booked. */
const TAKEN = ['confirmed', 'blocked', 'hold', 'request', 'conflict'];
const covers = (l: Stay[], d: string) => l.some(b => d >= b.checkin && d < b.checkout);
const nameAt = (S: Settings, d: string) => season(S, d)?.name ?? 'Standard';

/** Up to three rates worth a look, soonest first. `hushed` holds what the owner already dealt with. */
export function rateAdvice(S: Settings, bookings: Stay[], hushed: string[], now: string): Advice[] {
  const out: (Advice & { at: number })[] = [], sold = bookings.filter(b => b.status === 'confirmed' && !b.gift?.from), ours = bookings.filter(b => b.status === 'blocked' || b.gift?.from || (b.status === 'hold' && !lapsed(b)));
  const days = (n: number) => Array.from({ length: n }, (_, i) => add(now, i + 1)).filter(d => !covers(ours, d));
  for (const name of new Set(days(120).map(d => nameAt(S, d)))) {
    const ahead = days(120).filter(d => nameAt(S, d) === name), soon = days(45).filter(d => nameAt(S, d) === name), got = (l: string[]) => l.filter(d => covers(sold, d)).length;
    const from = S.seasons.find(s => s.name === name)?.rate ?? S.baseRate, full = ahead.length >= 14 && got(ahead) / ahead.length >= .7, thin = soon.length >= 14 && got(soon) / soon.length < .2;
    const to = near(from * (full ? 1.1 : .92));
    if ((!full && !thin) || to === from) continue;
    out.push({ key: `rate:${name}`, name: name === 'Standard' ? 'Standard rate' : name, from, to, when: null, at: 0,
      why: full ? `${got(ahead)} of the next ${ahead.length} open ${name === 'Standard' ? 'standard' : name} nights are already booked. There may be room to ask a little more for the rest.`
        : `Only ${got(soon)} of ${soon.length} nights in the next six weeks are booked. A slightly lower rate may help, or keep yours and invite someone you know.`,
      settings: name === 'Standard' ? { ...S, baseRate: to } : { ...S, seasons: S.seasons.map(s => s.name === name ? { ...s, rate: to } : s) } });
  }
  for (const e of EVENTS) {
    let start = `${now.slice(0, 4)}-${e.from}`; if (start < now) start = `${Number(now.slice(0, 4)) + 1}-${e.from}`;
    const mid = add(start, Math.round(span(e) / 2));
    if (S.seasons.some(s => span(s) <= 60 && inside(s, mid))) continue; // the owner already has a rate for it
    const was = season(S, mid), from = was?.rate ?? S.baseRate, to = near(from * (1 + e.by));
    if (to === from) continue;
    const s: Season = { name: e.name, from: e.from, to: e.to, rate: to, minNights: Math.max(e.min, was?.minNights ?? 0, S.minNights) };
    out.push({ key: `week:${e.name}`, name: e.name, from, to, why: `${e.why} This home has no rate of its own for them.`, when: [start, add(start, span(e))], at: nights(now, start), settings: { ...S, seasons: [s, ...S.seasons] } });
  }
  return out.filter(a => !hushed.includes(a.key)).sort((a, b) => a.at - b.at).slice(0, 3).map(({ at: _, ...a }) => a);
}

export interface Beside {
  id: string; name: string; /** Which season it is, or null for the standard rate. */ season: string | null; auto: boolean;
  /** Their price a night, their service charge, and the two together. */ price: number; service: number; theirs: number; /** What their guest pays a night, tax included. */ full: number | null;
  /** The owner's rate, their cleaning fee spread over the same nights, and the two together. */ rate: number; cleaning: number; yours: number;
  /** Dollars a night the owner's guest saves. Below 0: the building is cheaper. */ saves: number;
  seen: string; /** Seen over a month ago. */ old: boolean; from: string; to: string; /** A rate to try that is just below theirs, or null when it is already there. */ idea: number | null;
}
/** Staying just under the building: a guest saves about this share. */
const UNDER = .05;
/** What a guest pays for the same nights with the building and with the owner, both before tax and with every fee, one line for each of the owner's rates, newest first.
    The idea is about 5% below the building. It lowers a rate as far as that takes, and raises one by at most 15% at a time. */
export function beside(S: Settings, rows: Official[], now: string): Beside[] {
  const out = new Map<string, Beside>();
  for (const o of rows.toSorted((a, b) => b.seen_on.localeCompare(a.seen_on))) {
    const s = season(S, o.checkin), name = s?.name ?? 'Standard'; if (out.has(name) || nights(o.seen_on, now) > 180) continue;
    const rate = s?.rate ?? S.baseRate, price = Number(o.nightly), service = Number(o.service ?? 0), theirs = price + service, cleaning = (S.cleaningFee || 0) / nights(o.checkin, o.checkout), yours = rate + cleaning;
    const best = Math.floor((theirs * (1 - UNDER) - cleaning) / 25) * 25, idea = best > rate ? near(Math.min(rate * 1.15, best)) : best;
    out.set(name, { id: o.id, name, season: s?.name ?? null, auto: !!o.auto, price, service, theirs, full: o.full_price ? Number(o.full_price) : null, rate, cleaning, yours, saves: Math.round(theirs - yours), seen: o.seen_on, old: nights(o.seen_on, now) > 30, from: o.checkin, to: o.checkout,
      idea: idea > 0 && idea !== rate && (yours > theirs * .98 || Math.abs(idea - rate) >= rate * .04) ? idea : null });
  }
  return [...out.values()].sort((a, b) => a.from.localeCompare(b.from));
}

/** The rate to list on each platform so the owner keeps what a direct night leaves them. */
export const matching = (rate: number, home: Pick<HomeRow, 'direct_pct'>, channels: Channel[]) => {
  const keep = rate * (1 - Number(home.direct_pct) / 100);
  return { keep, list: channels.filter(c => Number(c.fee) > 0).map(c => ({ name: c.name, fee: Number(c.fee), rate: Math.ceil(keep / (1 - Number(c.fee) / 100) / 5) * 5 })).filter(c => c.rate > 0) };
};

const ALSO: Record<string, string> = { 'Humpback whales': 'whale season', 'Marlin season': 'marlin season' };
/** Whether any run of nights in a gap is long enough for a guest to book. */
const fits = (S: Settings, from: string, n: number) => {
  const least = Array.from({ length: n }, (_, i) => Math.max(S.minNights, season(S, add(from, i))?.minNights ?? 0));
  return least.some((_, i) => { let m = 0; for (let j = i; j < n; j++) { m = Math.max(m, least[j]); if (j - i + 1 >= m) return true; } return false; });
};
const during = (e: { from: string; to: string }, from: string, n: number) => Array.from({ length: n }, (_, i) => add(from, i)).some(d => inside(e, d));
/** Free dates over the next three months, from three days out. Dates someone has asked for are left out. */
export function openWeeks(S: Settings, bookings: Stay[], hushed: string[], now: string, days = 90): Open[] {
  const first = add(now, 3), taken = bookings.filter(b => TAKEN.includes(b.status) && !lapsed(b)), last = add(now, days), out: Open[] = [];
  for (let d = first; d < last;) {
    if (covers(taken, d)) { d = add(d, 1); continue; }
    const from = d; while (d < last && !covers(taken, d)) d = add(d, 1);
    const n = nights(from, d), short = !fits(S, from, n), m = Number(from.slice(5, 7));
    if (n < 2 || (short && d >= last)) continue;
    const event = EVENTS.find(e => e.by > 0 && during(e, from, n)), sea = YEAR.find(y => m >= y.from && m <= y.to && ALSO[y.name]);
    const rates = Array.from({ length: n }, (_, i) => season(S, add(from, i))?.rate ?? S.baseRate);
    // Named by an end that stays put as the days pass, so what an owner leaves open stays left until a stay changes it.
    const key = d < last ? `open:to:${d}` : from > first ? `open:from:${from}` : 'open:all';
    out.push({ key, from, to: d, nights: n, rate: Math.min(...rates), top: Math.max(...rates), short, why: event ? event.name : sea ? ALSO[sea.name] : '' });
  }
  return out.filter(o => !hushed.includes(o.key));
}

export interface Week { from: string; to: string; /** What the owner would keep if a guest booked every night direct, before card charges. */ worth: number }
const worthOf = (S: Settings, pct: number, from: string, n: number) => Math.round(Array.from({ length: n }, (_, i) => season(S, add(from, i))?.rate ?? S.baseRate).reduce((a, r) => a + r, 0) * (1 - pct / 100));
const busy = (bookings: Stay[]) => bookings.filter(b => TAKEN.includes(b.status) && !lapsed(b));
const free = (taken: Stay[], from: string, to: string) => !taken.some(b => from < b.checkout && to > b.checkin);

/** Stay or rent: what an owner's own dates would bring from guests, and nearby dates of the same length that would give up less. */
export function stayOrRent(S: Settings, pct: number, bookings: Stay[], from: string, to: string, now: string): Week & { free: boolean; why: string; quieter?: Week; /** The closest free dates, when these are taken. */ nearest?: Week } {
  const n = nights(from, to), taken = busy(bookings), worth = worthOf(S, pct, from, n);
  const open = Array.from({ length: 121 }, (_, i) => add(from, i - 60)).filter(d => d > now && free(taken, d, add(d, n))).map(d => ({ from: d, to: add(d, n), worth: worthOf(S, pct, d, n) })), far = (w: Week) => Math.abs(nights(from, w.from));
  const near = open.filter(w => w.worth <= worth * .9).sort((a, b) => a.worth - b.worth || far(a) - far(b)), clear = free(taken, from, to);
  return { from, to, worth, free: clear, nearest: clear ? undefined : open.toSorted((a, b) => far(a) - far(b))[0], why: EVENTS.find(e => e.by > 0 && during(e, from, n))?.name ?? '', quieter: near[0] };
}

/** Over the next six months: the free week that costs an owner least to use, and the one worth most to rent. Nothing when they are much the same. */
export function bestWeeks(S: Settings, pct: number, bookings: Stay[], now: string): { stay: Week; rent: Week } | null {
  const taken = busy(bookings), all = Array.from({ length: 170 }, (_, i) => add(now, i + 7)).filter(d => free(taken, d, add(d, 7))).map(d => ({ from: d, to: add(d, 7), worth: worthOf(S, pct, d, 7) }));
  if (!all.length) return null;
  const stay = all.reduce((a, b) => b.worth < a.worth ? b : a), rent = all.reduce((a, b) => b.worth > a.worth ? b : a);
  return stay.worth <= rent.worth * .9 ? { stay, rent } : null;
}

/** Direct guests who left in the last three weeks. Platforms keep their own guests, and an advisor's client is the advisor's to look after. */
export const toThank = (bookings: Booking[], hushed: string[], now: string) =>
  bookings.filter(b => b.status === 'confirmed' && !b.channel && b.email && !b.advisor?.name && b.checkout <= now && b.checkout > add(now, -21) && !hushed.includes(`back:${b.id}`));
/** Commission owed to a travel advisor once their client has left. */
export const owed = (bookings: Booking[], now: string) => bookings.filter(b => b.status === 'confirmed' && Number(b.advisor_fee) > 0 && !b.advisor_paid && b.checkout <= now);
