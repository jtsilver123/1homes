import 'server-only';
import { homeOf } from '../site.ts';
import { follow, type RateRule } from '../advice.ts';
import { usd } from '../format.ts';
import { officialRooms, propertyOf } from '../properties.ts';
import { pricesMoved } from './email.ts';
import { add, nights, season, today } from '../pricing.ts';
import type { HomeRow, Official, Settings } from '../types.ts';
import { db, env, refused, reply, runs } from './db.ts';

// Reads what the building itself asks for a home of the same size, from the prices on its own booking page. The owner says the building agreed to this.
// Few and slow on purpose: once a week for each home, up to three dates for each of the owner's seasons.
const round = (n: number) => Math.round(n * 100) / 100;
const FEED = 'https://1hotels.dolli.cloud/api', AGENT = 'CaboPrivateStays-RateCheck/1.0';
export interface Dates { checkin: string; checkout: string }
export interface Price { /** Which of their homes. */ room: string; nightly: number; /** Their service charge a night. */ service: number; /** All a guest pays a night, tax included. */ full: number; /** The same two for their lowest price a guest can still cancel, when there is one. */ flex?: number; flexService?: number }
export interface Found extends Dates, Price {}
interface Rate { roomTypeCode?: string; rates?: { /** One with a day to cancel by can be cancelled. */ cancelPolicies?: { deadline?: unknown }[]; total?: { amountBeforeTax?: number; amountAfterTax?: number; currencyCode?: string; decimals?: number; taxes?: { tax?: { type?: string; amount?: number; effectiveDate?: string; expireDate?: string }[] } } }[] }

/** Dates to ask about: up to three stays inside each of the owner's seasons, over the next year. */
export function toAsk(S: Settings, now: string): Dates[][] {
  const at = (d: string) => season(S, d)?.name ?? 'Standard', by = new Map<string, Dates[]>();
  for (let i = 14; i < 380; i++) {
    const checkin = add(now, i), name = at(checkin), least = Math.min(7, Math.max(4, season(S, checkin)?.minNights ?? S.minNights));
    if (Array.from({ length: least }, (_, n) => at(add(checkin, n))).some(x => x !== name)) continue;
    by.set(name, [...by.get(name) ?? [], { checkin, checkout: add(checkin, least) }]);
  }
  const each = Math.min(3, Math.max(1, Math.floor(36 / by.size))); // our host allows 50 requests in one go
  return [...by.values()].map(l => [...new Set([.5, .2, .8].slice(0, each).map(p => l[Math.floor(p * (l.length - 1))]))]);
}

/** Their code for a service charge, which is listed among the taxes. */
const SERVICE = '14';
/** The lowest price a night before tax, in US dollars, for the first of these rooms that is free, with what they add to it. Null when none is.
    Each tax is an amount a night, for the nights from its first date to its last, so a stay with two prices has two of each. */
export function lowest(answer: unknown, rooms: readonly string[], n: number): Price | null {
  const list = (Array.isArray(answer) ? answer : []).flatMap(x => (x as { roomRates?: Rate[] })?.roomRates ?? []);
  for (const room of rooms) {
    const l = list.filter(r => r.roomTypeCode === room).flatMap(r => r.rates ?? []).flatMap(({ total: t, cancelPolicies: c }) => t?.currencyCode === 'USD' && Number(t.amountBeforeTax) > 0 ? [((unit: number) => ({ flex: !!c?.some(x => x.deadline), nightly: round(Number(t.amountBeforeTax) / unit / n), service: round((t.taxes?.tax ?? []).reduce((a, x) => a + (x.type === SERVICE ? (Number(x.amount) || 0) * (x.effectiveDate && x.expireDate ? nights(x.effectiveDate, x.expireDate) + 1 : n) : 0), 0) / unit / n), full: round(Math.max(Number(t.amountAfterTax) || 0, Number(t.amountBeforeTax)) / unit / n) }))(10 ** (t.decimals ?? 2))] : []);
    if (l.length) { const [{ flex: _, ...low }] = l.sort((a, b) => a.nightly - b.nightly), f = l.find(x => x.flex); return { room, ...low, ...(f && { flex: f.nightly, flexService: f.service }) }; }
  }
  return null;
}

async function ask(path: string, init: RequestInit = {}) {
  const r = await fetch(`${FEED}/${path}`, { ...init, cache: 'no-store', signal: AbortSignal.timeout(15000), headers: { 'user-agent': AGENT, 'content-type': 'application/json', ...init.headers } });
  if (!r.ok) throw new Error(`The building's prices answered ${r.status}`);
  return r.json() as Promise<unknown>;
}

async function look(S: Settings, o: NonNullable<ReturnType<typeof officialRooms>>): Promise<Found[]> {
  const { accessToken } = await ask('tokens?dolliversion=v2', { method: 'POST', body: '{}' }) as { accessToken?: string };
  if (!accessToken) throw new Error('The building’s prices did not open');
  const out: Found[] = [], todo = toAsk(S, today()); let failed: Error | undefined;
  const one = async () => {
    for (let l = todo.shift(); l; l = todo.shift()) for (const d of l) {
      const q = new URLSearchParams({ dolliversion: 'v2', start: d.checkin, end: d.checkout, adult: '2', child: '0', hotelCode: o.hotel, primaryLangId: 'en', exactMatchOnly: 'false' });
      const answer = await ask(`hotel/room-stays?${q}`, { headers: { authorization: `Bearer ${accessToken}` } }).catch((e: Error) => { failed = e; }), price = lowest(answer, o.rooms, nights(d.checkin, d.checkout)); // one date that fails does not lose the rest
      if (price) out.push({ ...d, ...price });
    }
  };
  await Promise.all([one(), one()]);
  if (!out.length && failed) throw failed;
  return out;
}

/** For an owner who asked us to stay a set % below the building: moves their prices, and emails them what changed. */
async function move(h: HomeRow) {
  const rule = (await db<RateRule[]>(`rate_rules?home=eq.${h.id}&keep=is.true&select=under,keep,floor`, 'GET'))[0]; if (!rule) return 0;
  const rows = await db<Official[]>(`official_rates?home=eq.${h.id}&auto=is.true&order=created_at.desc&limit=60&select=*`, 'GET'), f = follow(h.data, rows, today(), { ...rule, under: Number(rule.under) });
  if (!f.moved.length || !(await db<boolean>('rpc/follow_rates', 'POST', { p_home: h.id, p_base: f.base, p_seasons: f.seasons }))) return 0;
  await pricesMoved(h.id, f.moved.map(x => `${x.season ?? 'Usual price'}: ${usd(x.was)} is now ${usd(x.now)}`), Number(rule.under), propertyOf(homeOf(h.data).property)?.name ?? 'the building');
  return f.moved.length;
}

/** The schedule looks for one home that is due; an owner's button looks for theirs, at most once an hour. */
export async function handler(req: Request) {
  const scheduled = !!env('SYNC_KEY') && req.headers.get('x-sync-key') === env('SYNC_KEY');
  const home = scheduled ? null : (await req.json().catch(() => null) as { home?: string } | null)?.home;
  if (!scheduled && !(await runs(req, home))) return refused();
  try {
    for (const h of await db<HomeRow[]>(`homes?${home ? `id=eq.${home}` : 'status=eq.live'}&select=id,data`, 'GET')) {
      const o = officialRooms(homeOf(h.data));
      if (!o) { if (home) return reply({ error: 'We cannot look up prices for this home. You can type one in.' }, 409); continue; }
      const last = (await db<{ created_at: string }[]>(`official_rates?home=eq.${h.id}&auto=is.true&order=created_at.desc&limit=1&select=created_at`, 'GET'))[0];
      if (last && Date.now() - Date.parse(last.created_at) < (home ? 36e5 : 6.5 * 864e5)) { if (home) return reply({ found: 0, recent: true }); continue; }
      const found = await look(h.data, o);
      if (found.length) await db('rpc/save_official', 'POST', { p_home: h.id, p_rows: found });
      return reply({ found: found.length, moved: found.length ? await move(h) : 0 });
    }
    return reply({ found: 0 });
  } catch (e) { console.error('Official rate:', (e as Error).message); return reply({ error: 'We could not read the building’s prices just now. Please try again later, or type one in.' }, 502); }
}
