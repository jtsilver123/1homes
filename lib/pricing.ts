// The estimate a guest sees. The database recalculates it with the same rules:
// quote() in supabase/migrations/0038_on_time.sql. Change the two together.
import type { Block, Settings, Season } from './types.ts';

export interface RateGroup { name: string; rate: number; nights: number }
export interface Quote { nights: number; groups: RateGroup[]; /** The nights, after `off`. */ room: number; /** Taken off for giving up a refund. */ off: number; cleaning: number; tax: number; total: number; error?: undefined }
export interface QuoteError { error: string; total?: undefined }

const DAY = 864e5;
export const ok = (s: string) => /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
export const add = (s: string, n: number) => new Date(Date.parse(s) + n * DAY).toISOString().slice(0, 10);
export const addMonths = (s: string, n: number) => { const d = new Date(s); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };
export const nights = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
export const today = () => new Date(Date.now() - 7 * 36e5).toISOString().slice(0, 10); // Cabo is UTC-7 all year
export const overlaps = (a: string, b: string, blocks: Block[]) => blocks.some(x => a < x.end && b > x.start);

export function season(S: Settings, d: string): Season | undefined {
  const m = d.slice(5);
  return S.seasons.find(s => s.from <= s.to ? m >= s.from && m <= s.to : m >= s.from || m <= s.to);
}

const day = (md: string) => Math.round((Date.parse('2024-' + md) - Date.parse('2024-01-01')) / DAY), long = (s: Season) => (day(s.to) - day(s.from) + 366) % 366 + 1;
const holds = (s: Season, md: string) => s.from <= s.to ? md >= s.from && md <= s.to : md >= s.from || md <= s.to;
/** Two seasons share a day. */
export const meet = (a: Season, b: Season) => holds(a, b.from) || holds(b, a.from);
/** The first season that covers a night sets its price, so a new one goes above any longer season it shares days with. Without this, a holiday added inside high season would never apply. */
export function placed(old: Season[], fresh: Season[]): Season[] {
  return fresh.reduce((l, s) => { const i = l.findIndex(x => meet(x, s) && long(x) > long(s)); return i < 0 ? [...l, s] : [...l.slice(0, i), s, ...l.slice(i)]; }, old);
}

/** `deal`: an owner chose these dates on a personal link, so any length is agreed, and may have set their own nightly rate. `noRefund`: the guest gives up their refund for the owner's % off the nights. */
export function quote(S: Settings, checkin: string, checkout: string, guests: number, now = today(), deal?: { rate?: number | null }, noRefund = false): Quote | QuoteError {
  if (!ok(checkin) || !ok(checkout)) return { error: 'Choose an arrival and a departure date.' };
  const n = nights(checkin, checkout);
  if (n < 1) return { error: 'Choose a day to leave that is after you arrive.' };
  if (checkin < now) return { error: 'That day has passed. Choose a later day to arrive.' };
  if (!deal && checkin < add(now, S.notice ?? 0)) return { error: `We need ${S.notice === 1 ? '1 day' : `${S.notice} days`} of notice. Please choose a later day to arrive.` };
  if (nights(now, checkout) > S.maxAdvanceDays) return { error: 'Those dates are too far ahead to book yet. Please choose earlier dates.' };
  if (!(guests >= 1 && guests <= S.maxGuests)) return { error: `This home has room for up to ${S.maxGuests} guests.` };
  const groups: RateGroup[] = [];
  let min = S.minNights, room = 0;
  for (let i = 0; i < n; i++) {
    const s = season(S, add(checkin, i)), rate = deal?.rate ?? s?.rate ?? S.baseRate, name = deal?.rate ? 'Your rate' : s?.name ?? 'Standard';
    min = Math.max(min, s?.minNights ?? 0);
    room += rate;
    const g = groups.find(g => g.name === name && g.rate === rate);
    if (g) g.nights++; else groups.push({ name, rate, nights: 1 });
  }
  if (n < min && !deal) return { error: `For these dates, please stay ${min} nights or more.` };
  const full = room; if (noRefund && !deal?.rate) room = Math.round(room * (100 - (S.noRefund ?? 0)) + 1e-6) / 100;
  const cents = Math.round((room + S.cleaningFee) * (1 + S.taxRate) * 100 + 1e-6);
  return { nights: n, groups, room, off: full - room, cleaning: S.cleaningFee, tax: cents / 100 - room - S.cleaningFee, total: cents / 100 };
}
/** The first day of a date's year. */
export const yearOf = (d: string) => d.slice(0, 4) + '-01-01';
