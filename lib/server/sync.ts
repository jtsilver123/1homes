import 'server-only';
import { db, env, reply } from './db.ts';
import type { Channel, SyncResult } from '../types.ts';

export interface CalendarEvent { uid: string; start: string; end: string; block: boolean; name: string }

export function parse(text: string): CalendarEvent[] {
  if (!/BEGIN:VCALENDAR/.test(text) || !/END:VCALENDAR/.test(text)) throw new Error('That link did not return a calendar.');
  const out: CalendarEvent[] = [];
  let e: Record<string, string> | null = null;
  for (const l of text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    if (l === 'BEGIN:VEVENT') e = {};
    else if (l === 'END:VEVENT') {
      if (e?.start && e.status !== 'CANCELLED') {
        const end = e.end > e.start ? e.end : new Date(Date.parse(e.start) + 864e5).toISOString().slice(0, 10), s = e.summary ?? '';
        out.push({ uid: e.uid || `${e.start}_${end}`, start: e.start, end, block: /not available|blocked|unavailable/i.test(s), name: s });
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

/** The schedule sends SYNC_KEY; the Sync button sends the signed-in owner's token. */
async function allowed(req: Request) {
  if (env('SYNC_KEY') && req.headers.get('x-sync-key') === env('SYNC_KEY')) return true;
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer /, '');
  if (!token) return false;
  const r = await fetch(`${env('NEXT_PUBLIC_SUPABASE_URL')}/rest/v1/rpc/is_admin`, {
    method: 'POST', cache: 'no-store', body: '{}',
    headers: { apikey: env('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'), authorization: `Bearer ${token}`, 'content-type': 'application/json' },
  });
  return r.ok && (await r.json()) === true;
}

/** Reads each channel's iCal link into the bookings table. */
export async function handler(req: Request) {
  if (!(await allowed(req))) return reply({ error: 'Sign in as an owner to sync.' }, 403);
  let list: Pick<Channel, 'id' | 'name' | 'import_url'>[];
  try { list = await db('channels?import_url=neq.&select=id,name,import_url', 'GET'); }
  catch (e) { console.error(e); return reply({ error: 'The channel list did not load. Please try again.' }, 502); }
  const results: SyncResult[] = [];
  for (const c of list) {
    try {
      if (!c.import_url.startsWith('https://')) throw new Error('The calendar link must start with https.');
      const f = await fetch(c.import_url, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
      if (!f.ok) throw new Error(`The calendar link answered ${f.status}.`);
      await db('rpc/sync_channel', 'POST', { p_id: c.id, p_events: parse(await f.text()) });
      results.push({ name: c.name, ok: true });
    } catch (e) { // Keep the dates we already have; show the owner what went wrong.
      const error = (e as Error).message;
      await db(`channels?id=eq.${c.id}`, 'PATCH', { last_error: error }).catch(console.error);
      results.push({ name: c.name, ok: false, error });
    }
  }
  return reply(results);
}
