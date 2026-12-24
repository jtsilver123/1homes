import 'server-only';
import { db, env, refused, reply, runs } from './db.ts';
import { direct, linked } from './direct.ts';
import { calendarDown, clashes } from './email.ts';
import type { Channel, SyncResult } from '../types.ts';

export interface CalendarEvent { uid: string; start: string; end: string; block: boolean; name: string }

/** Something we wrote for the owner. Any other error may repeat their private link, so it is never shown, saved or emailed. */
class Told extends Error {}

export function parse(text: string): CalendarEvent[] {
  if (!/BEGIN:VCALENDAR/.test(text) || !/END:VCALENDAR/.test(text)) throw new Told('That link is not a calendar link. Copy it again from the booking site and save it here.');
  const out: CalendarEvent[] = [];
  let e: Record<string, string> | null = null;
  for (const l of text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    if (l === 'BEGIN:VEVENT') e = {};
    else if (l === 'END:VEVENT') {
      if (e?.start && e.status !== 'CANCELLED') {
        const end = e.end > e.start ? e.end : new Date(Date.parse(e.start) + 864e5).toISOString().slice(0, 10), s = e.summary ?? '';
        // Booking.com labels its real bookings "CLOSED - Not available". Skipping them would let someone else book the same dates.
        const closed = /^closed\b/i.test(s);
        out.push({ uid: e.uid || `${e.start}_${end}`, start: e.start, end, block: !closed && /not available|blocked|unavailable/i.test(s), name: closed ? 'Channel guest' : s });
      }
      e = null;
    } else if (e) {
      const m = /^([A-Z]+)[^:]*:(.*)$/.exec(l);
      if (!m) continue;
      const d = /^(\d{4})(\d\d)(\d\d)/.exec(m[2]);
      if (m[1] === 'DTSTART' && d) e.start = `${d[1]}-${d[2]}-${d[3]}`;
      else if (m[1] === 'DTEND' && d) e.end = `${d[1]}-${d[2]}-${d[3]}`;
      else if (['UID', 'SUMMARY', 'STATUS'].includes(m[1])) e[m[1].toLowerCase()] = m[2].trim();
    }
  }
  return [...new Map(out.map(x => [x.uid, x])).values()];
}

const HOURS = 36e5, EMPTY = 'Its calendar came back empty, so we kept your bookings. We will check once more before we change anything.';

/** A calendar is a few hundred KB at most. Anything far bigger must not hold up the others. */
async function read(f: Response) {
  if (!f.body) return f.text();
  const r = f.body.getReader(), d = new TextDecoder(); let n = 0, s = '';
  for (;;) {
    const { done, value } = await r.read(); if (done) return s + d.decode();
    if ((n += value.length) > 2e6) { await r.cancel().catch(() => {}); throw new Told('That link is too large to be a calendar. Copy it again from the booking site and save it here.'); }
    s += d.decode(value, { stream: true });
  }
}

/** Reads channels' iCal links into the bookings table. The schedule sends SYNC_KEY and covers every home; an owner's Sync button covers theirs. */
export async function handler(req: Request) {
  const scheduled = !!env('SYNC_KEY') && req.headers.get('x-sync-key') === env('SYNC_KEY');
  const home = scheduled ? null : (await req.json().catch(() => null) as { home?: string } | null)?.home;
  if (!scheduled && !(await runs(req, home))) return refused();
  let list: Pick<Channel, 'id' | 'home' | 'name' | 'import_url' | 'last_sync' | 'last_error' | 'alerted_at'>[];
  try { list = await db(`channels?import_url=neq.${home ? `&home=eq.${home}` : ''}&select=id,home,name,import_url,last_sync,last_error,alerted_at`, 'GET'); }
  catch (e) { console.error(e); return reply({ error: 'The channel list did not load. Please try again.' }, 502); }
  // A fault here must not stop the calendars.
  const links = await linked(home).then(x => x ?? [], e => { console.error('Direct links:', (e as Error).message); return []; });
  const results: SyncResult[] = [];
  for (const c of list) {
    if (links.some(l => l.home === c.home && l.sites.includes(c.name))) continue; // connected directly, so its calendar would only repeat it
    try {
      if (!c.import_url.startsWith('https://')) throw new Told('The calendar link must start with https.');
      const f = await fetch(c.import_url, { cache: 'no-store', signal: AbortSignal.timeout(15000) }).catch(() => { throw new Told('We could not reach that link. If this goes on, copy it again from the booking site and save it here.'); });
      if (!f.ok) throw new Told('That link did not work. Copy it again from the booking site and save it here.');
      const events = parse(await read(f));
      // A calendar that suddenly comes back empty is more likely a fault than cancellations. Believe it the second time.
      if (!events.length && c.last_error !== EMPTY && (await db<{ id: string }[]>(`bookings?channel=eq.${c.id}&status=eq.confirmed&checkout=gt.${new Date().toISOString().slice(0, 10)}&select=id&limit=1`, 'GET')).length) throw new Told(EMPTY);
      await db('rpc/sync_channel', 'POST', { p_id: c.id, p_events: events });
      if (c.alerted_at) await db(`channels?id=eq.${c.id}`, 'PATCH', { alerted_at: null });
      results.push({ name: c.name, ok: true });
    } catch (e) { // Keep the dates we already have; show the owner what went wrong.
      if (!(e instanceof Told)) console.error('Calendar', c.id, (e as Error).name);
      const error = e instanceof Told ? e.message : 'This calendar could not be read. We will try again in 15 minutes.';
      await db(`channels?id=eq.${c.id}`, 'PATCH', { last_error: error }).catch(console.error);
      if (!c.alerted_at && c.last_sync && Date.now() - Date.parse(c.last_sync) > 3 * HOURS) await calendarDown(c, error);
      results.push({ name: c.name, ok: false, error });
    }
  }
  results.push(...await direct(links));
  await clashes();
  return reply(results);
}
