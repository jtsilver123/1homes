import 'server-only';
import { db } from './db.ts';

/** The calendar link pasted into Airbnb, Vrbo and others: /calendar/<key>.ics */
export async function calendar(file: string) {
  const key = /^([0-9a-f-]{36})\.ics$/.exec(file)?.[1];
  if (!key) return new Response('Not found', { status: 404 });
  let list: { id: string; start: string; end: string }[] | null;
  // An error, never an empty calendar: an empty one would reopen booked dates.
  try { list = await db('rpc/export_calendar', 'POST', { p_key: key }); }
  catch (e) { console.error(e); return new Response('Unavailable', { status: 503 }); }
  if (!list) return new Response('Not found', { status: 404 });
  const d = (s: string) => s.replaceAll('-', ''), now = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const ev = list.flatMap(b => ['BEGIN:VEVENT', `UID:${b.id}@direct`, `DTSTAMP:${now}`,
    `DTSTART;VALUE=DATE:${d(b.start)}`, `DTEND;VALUE=DATE:${d(b.end)}`, 'SUMMARY:Not available', 'END:VEVENT']);
  return reply(ev);
}
const reply = (lines: string[]) => new Response(['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//direct//EN', ...lines, 'END:VCALENDAR', ''].join('\r\n'),
  { headers: { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });

type Entry = { id: string; start: string; end: string; kind: 'us' | 'guest' | 'gift' | 'held' | 'closed'; from: string | null };
const SAYS: Record<Entry['kind'], (from: string | null) => string> = { us: () => 'You are here', guest: from => `Guest, ${from ? `from ${from}` : 'booked direct'}`, gift: () => 'Guest, your gift', held: () => 'Held for a guest', closed: () => 'Closed' };
/** An owner's own calendar of their home: /schedule/<key>.ics. The days without an entry are open. */
export async function schedule(file: string) {
  const key = /^([0-9a-f-]{36})\.ics$/.exec(file)?.[1];
  if (!key) return new Response('Not found', { status: 404 });
  let s: { name: string; stays: Entry[] } | null;
  try { s = await db('rpc/export_schedule', 'POST', { p_key: key }); } catch (e) { console.error(e); return new Response('Unavailable', { status: 503 }); }
  if (!s) return new Response('Not found', { status: 404 });
  const text = (x: string) => x.replace(/[\\;,]/g, '\\$&').replace(/\s+/g, ' '), d = (x: string) => x.replaceAll('-', ''), now = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  return reply([`X-WR-CALNAME:${text(s.name)}`, 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H', ...s.stays.flatMap(b => ['BEGIN:VEVENT', `UID:${b.id}@schedule`, `DTSTAMP:${now}`,
    `DTSTART;VALUE=DATE:${d(b.start)}`, `DTEND;VALUE=DATE:${d(b.end)}`, `SUMMARY:${text(`${SAYS[b.kind](b.from)} · ${s.name}`)}`, 'TRANSP:TRANSPARENT', 'END:VEVENT'])]);
}
