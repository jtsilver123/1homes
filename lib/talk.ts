import { sentAmount } from './howtopay.ts';
import type { Booking, GuestStay, Letter } from './types.ts';

/** One message as either side reads it, oldest first. */
export interface Line { body: string; at: string; /** Written by whoever is looking. */ mine: boolean; team?: boolean }

/** What guests wrote that nobody has answered, newest first. “I have sent $500.” has its own card on Today, so it does not count here. */
export const unanswered = (letters: Letter[], booking?: string) => letters.filter(l => l.from_guest && !l.to_team && !l.seen_at && !sentAmount(l.body) && (!booking || l.booking === booking)).toSorted((a, b) => b.sent_at < a.sent_at ? -1 : 1);

/** The words a guest sent with their request come first. */
const first = (body: string | undefined, at: string | undefined, mine: boolean): Line[] => body?.trim() && at ? [{ body, at, mine }] : [];
const inOrder = (l: Line[]) => l.toSorted((a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : 0);
export const ownerSees = (b: Partial<Booking>, letters: Letter[]) => inOrder([...first(b.typed ? '' : b.message, b.created_at, false), ...letters.map(l => ({ body: l.body, at: l.sent_at, mine: !l.from_guest, team: l.to_team }))]);
export const guestSees = (s: Pick<GuestStay, 'asked' | 'said'>) => inOrder([...first(s.asked?.body, s.asked?.at, true), ...s.said.map(x => ({ body: x.body, at: x.at, mine: !x.ours, team: x.team }))]);

/** Every conversation here, the newest first. */
export const talks = (bookings: Booking[], letters: Letter[]) => bookings.filter(b => !b.channel && b.status !== 'blocked').map(b => { const l = ownerSees(b, letters.filter(x => x.booking === b.id && !x.to_team)); return { b, last: l.at(-1)!, fresh: unanswered(letters, b.id).length }; })
  .filter(t => t.last).toSorted((a, b) => Number(b.fresh > 0) - Number(a.fresh > 0) || (b.last.at < a.last.at ? -1 : 1));
