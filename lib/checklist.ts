import { add } from './pricing.ts';
import type { Booking, Done, Task } from './types.ts';

/** When a job can fall due, as offered in the admin. The key is "anchor:days". */
export const WHEN: Record<string, string> = {
  'checkin:-14': 'Two weeks before arrival', 'checkin:-7': 'A week before arrival', 'checkin:-3': 'Three days before arrival', 'checkin:-1': 'The day before arrival',
  'checkin:0': 'Arrival day', 'checkin:1': 'The day after arrival', 'checkout:-1': 'The day before departure', 'checkout:0': 'Departure day', 'checkout:1': 'The day after departure',
};
export const whenKey = (t: Pick<Task, 'anchor' | 'days'>) => `${t.anchor}:${t.days}`;
export const whenLabel = (t: Task) => WHEN[whenKey(t)] ?? `${Math.abs(t.days)} days ${t.days < 0 ? 'before' : 'after'} ${t.anchor === 'checkin' ? 'arrival' : 'departure'}`;

export interface Job { task: Task; booking: Booking; due: string; done: boolean; nextArrival: boolean }

/** Every job for the given sold stays, soonest first. Owner blocks have no guest, so they have no jobs. */
export function jobs(bookings: Booking[], tasks: Task[], done: Done[]): Job[] {
  const ticked = new Set(done.map(d => d.booking + d.task)), sold = bookings.filter(b => b.status === 'confirmed');
  const arrivals = new Set(sold.map(b => b.home + b.checkin));
  return sold.flatMap(b => tasks.filter(t => t.home === b.home).map(t => ({
    task: t, booking: b, due: add(t.anchor === 'checkin' ? b.checkin : b.checkout, t.days), done: ticked.has(b.id + t.id),
    nextArrival: t.anchor === 'checkout' && t.days === 0 && arrivals.has(b.home + b.checkout), // a guest arrives the same day
  }))).sort((a, b) => a.due < b.due ? -1 : a.due > b.due ? 1 : a.task.sort - b.task.sort);
}

/** Getting ready is over once the guest is there, and tidying up after one guest is over once the next has moved in, so those jobs are no longer asked for. Booking someone for the day they leave still is, until then. */
const over = (j: Job, now: string, last: Map<string, string>) => { const { checkin, checkout, home } = j.booking, t = j.task;
  return t.anchor === 'checkin' || t.days < 0 ? checkout <= now || (checkin < now && t.anchor === 'checkin' && t.days < 0 && !/^book/i.test(t.name)) : (last.get(home) ?? '') >= checkout && !/^thank/i.test(t.name); };
/** Jobs still to do that were due by today, for stays that ended in the last two weeks or are still ahead. */
export const dueNow = (list: Job[], now: string) => {
  const last = new Map<string, string>(); // the latest guest to have arrived before today, for each home
  for (const { booking: b } of list) if (b.checkin < now && b.checkin > (last.get(b.home) ?? '')) last.set(b.home, b.checkin);
  return list.filter(j => !j.done && j.due <= now && j.booking.checkout >= add(now, -14) && !over(j, now, last));
};
/** The same jobs under each stay, keeping their order. */
export function byStay(list: Job[]) {
  const by = new Map<string, Job[]>();
  for (const j of list) by.set(j.booking.id, [...by.get(j.booking.id) ?? [], j]);
  return [...by.values()];
}
