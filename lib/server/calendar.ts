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
  return new Response(['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//direct//EN', ...ev, 'END:VCALENDAR', ''].join('\r\n'),
    { headers: { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'no-store' } });
}
