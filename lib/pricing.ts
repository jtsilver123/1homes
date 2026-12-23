// The estimate a guest sees. The database recalculates it with the same rules:
// quote() in supabase/migrations/0001_booking.sql. Change the two together.
import type { Block, Settings, Season } from './types.ts';

export interface RateGroup { name: string; rate: number; nights: number }
export interface Quote { nights: number; groups: RateGroup[]; room: number; cleaning: number; tax: number; total: number; error?: undefined }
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

/** `deal`: an owner chose these dates on a personal link, so any length is agreed, and may have set their own nightly rate. */
export function quote(S: Settings, checkin: string, checkout: string, guests: number, now = today(), deal?: { rate?: number | null }): Quote | QuoteError {
  if (!ok(checkin) || !ok(checkout)) return { error: 'Choose an arrival and a departure date.' };
  const n = nights(checkin, checkout);
  if (n < 1) return { error: 'Departure must be after arrival.' };
  if (checkin < now) return { error: 'Arrival is in the past.' };
  if (nights(now, checkout) > S.maxAdvanceDays) return { error: 'Those dates are too far ahead to book online.' };
  if (!(guests >= 1 && guests <= S.maxGuests)) return { error: `The home sleeps up to ${S.maxGuests}.` };
  const groups: RateGroup[] = [];
  let min = S.minNights, room = 0;
  for (let i = 0; i < n; i++) {
    const s = season(S, add(checkin, i)), rate = deal?.rate ?? s?.rate ?? S.baseRate, name = deal?.rate ? 'Your rate' : s?.name ?? 'Standard';
    min = Math.max(min, s?.minNights ?? 0);
    room += rate;
    const g = groups.find(g => g.name === name);
    if (g) g.nights++; else groups.push({ name, rate, nights: 1 });
  }
  if (n < min && !deal) return { error: `These dates have a ${min}-night minimum.` };
  const cents = Math.round((room + S.cleaningFee) * (1 + S.taxRate) * 100 + 1e-6);
  return { nights: n, groups, room, cleaning: S.cleaningFee, tax: cents / 100 - room - S.cleaningFee, total: cents / 100 };
}
/** The first day of a date's year. */
export const yearOf = (d: string) => d.slice(0, 4) + '-01-01';
