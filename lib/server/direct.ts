import 'server-only';
import { add, overlaps, season, today } from '../pricing.ts';
import { db, env } from './db.ts';
import { calendarDown } from './email.ts';
import type { Block, HomeRow, Link, Settings, SyncResult } from '../types.ts';

const API = 'https://api.beds24.com/v2/', SITES: Record<string, string> = { airbnb: 'Airbnb', vrbo: 'Vrbo', booking: 'Booking.com' }, HOURS = 36e5;
/** Ours to show. Anything else may repeat private details, so it is only logged. */
class Told extends Error {}

async function call<T>(path: string, token: Record<string, string>, body?: unknown): Promise<T> {
  const r = await fetch(API + path, { method: body ? 'POST' : 'GET', headers: { accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}), ...token }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(20000) });
  if (r.status === 429) throw new Told('Beds24 asked us to slow down. We will try again in 15 minutes.');
  const d = await r.json().catch(() => null) as { success?: boolean; code?: number } | null;
  if (!r.ok || !d || d.success === false) { console.error('Beds24', path.split('?')[0], r.status, d?.code); throw new Told(r.status === 401 ? 'Beds24 did not accept our key. Our team needs to add a new one.' : 'Beds24 did not answer as expected. We will try again in 15 minutes.'); }
  return d as T;
}

interface Theirs { id: number; roomId: number; status: string; channel?: string; arrival: string; departure: string; numAdult?: number; numChild?: number; firstName?: string; lastName?: string; phone?: string; mobile?: string; price?: number; commission?: number }
/** Stays the booking sites sold or cancelled. Requests and notes made in Beds24 itself are not sold stays. */
export const stays = (list: Theirs[], link: Pick<Link, 'room' | 'sites'>) => list.flatMap(b => {
  const site = SITES[b.channel ?? ''], sold = b.status === 'confirmed' || b.status === 'new', price = Number(b.price) || 0;
  if (!site || !link.sites.includes(site) || Number(b.roomId) !== Number(link.room) || !(sold || b.status === 'cancelled')) return [];
  return [{ id: b.id, site, gone: !sold, start: b.arrival, end: b.departure, guests: (b.numAdult ?? 0) + (b.numChild ?? 0) || null, name: [b.firstName, b.lastName].filter(Boolean).join(' '), phone: b.phone || b.mobile || '',
    total: price, fee: price && b.commission != null && b.commission >= 0 && b.commission <= price ? Math.round(b.commission / price * 1e4) / 100 : null }];
});

/** Every night ahead as one word: closed, or its price and minimum stay. */
export function plan(S: Settings, taken: Block[], from = today()) {
  const out: Record<string, string> = {};
  for (let i = 0; i < Math.min(S.maxAdvanceDays, 365); i++) {
    const d = add(from, i), s = season(S, d);
    out[d] = overlaps(d, add(d, 1), taken) ? 'closed' : `${s?.rate ?? S.baseRate}/${s?.minNights ?? S.minNights}`;
  }
  return out;
}
/** Only what changed, with equal nights in a row sent as one. `to` is the last night. */
export function changes(now: Record<string, string>, sent: Record<string, string>) {
  const out: { from: string; to: string; v: string }[] = [];
  for (const [d, v] of Object.entries(now)) {
    if (sent[d] === v) continue;
    const last = out.at(-1);
    if (last && last.v === v && add(last.to, 1) === d) last.to = d; else out.push({ from: d, to: d, v });
  }
  return out;
}

type Row = Link & { sent: Record<string, string>; alerted_at: string | null };
/** Reads new stays first, then sends prices and closed nights. In that order, or a night just sold there could be opened again. */
async function one(l: Row, token: string) {
  const t = { token }, from = add(today(), -1), found: Theirs[] = [];
  for (let page = 1; ; page++) {
    const r = await call<{ data: Theirs[]; pages?: { nextPageExists?: boolean } }>(`bookings?propertyId=${l.property}&roomId=${l.room}&departureFrom=${from}&${['confirmed', 'new', 'cancelled'].map(s => `status=${s}`).join('&')}&page=${page}`, t);
    if (!Array.isArray(r.data)) throw new Told('Beds24 did not answer as expected. We will try again in 15 minutes.');
    found.push(...r.data);
    if (!r.pages?.nextPageExists) break;
    if (page >= 20) throw new Told('There are too many stays in Beds24 to read at once. Our team needs to look.');
  }
  await db('rpc/save_direct', 'POST', { p_home: l.home, p_stays: stays(found, l) });
  const [h] = await db<HomeRow[]>(`homes?id=eq.${l.home}&select=data`, 'GET');
  if (h.data.sample) throw new Told('Your prices are not confirmed yet, so none were sent. Switch on “My prices are right” under Booking rules.');
  const held = await db<{ checkin: string; checkout: string; status: string; channel: string | null; hold_until: string | null }[]>(`bookings?home=eq.${l.home}&checkout=gt.${today()}&status=in.(confirmed,blocked,conflict,hold)&select=checkin,checkout,status,channel,hold_until`, 'GET');
  const taken = held.filter(b => b.status === 'conflict' ? b.channel : b.status !== 'hold' || Date.parse(b.hold_until ?? '') > Date.now()).map(b => ({ start: b.checkin, end: b.checkout }));
  const now = plan(h.data, taken), list = changes(now, l.sent);
  if (list.length) {
    const r = await call<{ success?: boolean; errors?: unknown[] }[]>('inventory/rooms/calendar', t, [{ roomId: Number(l.room), calendar: list.map(({ from, to, v }) => v === 'closed' ? { from, to, override: 'blackout' } : { from, to, override: 'none', price1: +v.split('/')[0], minStay: +v.split('/')[1] }) }]);
    if (!Array.isArray(r) || r.some(x => !x.success || x.errors?.length)) throw new Told('Beds24 did not take your prices and dates. We will try again in 15 minutes.');
    // Look again rather than trust it: a night we closed but it still sells is a double booking.
    const shut = Object.keys(now).filter(d => now[d] === 'closed');
    if (shut.length) {
      const a = await call<{ data: { roomId: number; availability: Record<string, boolean> }[] }>(`inventory/rooms/availability?roomId=${l.room}&startDate=${shut[0]}&endDate=${shut.at(-1)}`, t), open = a.data?.find(x => Number(x.roomId) === Number(l.room))?.availability;
      if (!open || shut.some(d => open[d] !== false)) throw new Told('Some taken dates still look open on the booking sites. Our team needs to look at this now.');
    }
  }
  await db(`links?home=eq.${l.home}`, 'PATCH', { sent: now, last_sync: new Date().toISOString(), last_error: '', alerted_at: null });
}

/** The homes with a direct connection, or one of them. Costs nothing and does nothing without a key. */
export const linked = (home?: string | null) => db<Row[]>(`links?live=is.true${home ? `&home=eq.${home}` : ''}&select=*`, 'GET');
export async function direct(list: Row[]): Promise<SyncResult[]> {
  if (!list.length) return [];
  const out: SyncResult[] = []; let token = '', stop: unknown;
  try {
    if (!env('BEDS24_TOKEN')) throw new Told('The Beds24 key is missing, so nothing was sent. Our team needs to add it.');
    token = (await call<{ token: string }>('authentication/token', { refreshToken: env('BEDS24_TOKEN')! })).token;
  } catch (e) { stop = e; }
  for (const l of list) {
    const name = l.sites.join(' and ');
    try { if (stop) throw stop; await one(l, token); out.push({ name, ok: true }); }
    catch (e) {
      if (!(e instanceof Told)) console.error('Direct link', l.home, (e as Error).name);
      const error = e instanceof Told ? e.message : 'The booking sites could not be reached. We will try again in 15 minutes.';
      await db(`links?home=eq.${l.home}`, 'PATCH', { last_error: error }).catch(console.error);
      if (!l.alerted_at && (!l.last_sync || Date.now() - Date.parse(l.last_sync) > HOURS)) await calendarDown({ id: l.home, home: l.home, name }, error, 'links');
      out.push({ name, ok: false, error });
    }
  }
  return out;
}
/** Right after dates change here, so the booking sites do not wait for the schedule. Never fails what called it. */
export async function push(home: string) { try { const l = await linked(home); if (l?.length) await direct(l); } catch (e) { console.error('Direct link', (e as Error).name); } }
