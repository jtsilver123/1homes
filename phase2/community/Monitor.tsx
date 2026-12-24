import { useCallback, useEffect, useRef, useState } from 'react';
import { caboDay, caboTime, type FeedFilter, type FeedItem, type Monitor as All } from '@/phase2/lib/community';
import { errorText, fmt } from '@/lib/format';
import { today } from '@/lib/pricing';
import { community } from '@/phase2/store/community';
import { Sure } from '@/components/admin/shared';
import { By, type ViewProps } from './parts';

const STATE = { public: 'Public', private: 'Private', paused: 'Paused' }, PAGE = 30;
const when = (at: string) => `${fmt(caboDay(at))}, ${caboTime(at)}`;

/** For Superadmins only. The database refuses these reads to anyone else. */
export function Monitor({ club, act, say, go, active }: ViewProps) {
  const [all, setAll] = useState<All>(), [feed, setFeed] = useState<FeedItem[]>(), [more, setMore] = useState(false), [busy, setBusy] = useState(false), [room, setRoom] = useState(''), [who, setWho] = useState(''), [words, setWords] = useState(''), turn = useRef(0), open = useRef(1);
  const load = useCallback(async () => {
    const mine = ++turn.current, f: FeedFilter = { room: room && room !== 'events' ? room : undefined, events: room === 'events', profile: who || undefined, words };
    const [m, first] = await Promise.all([community.monitor(), community.feed(f)]);
    let l = first; // reads again as many pages as were open, so removing something does not jump back to the top
    for (let i = 1; i < open.current && l.length === i * PAGE; i++) l = [...l, ...await community.feed({ ...f, before: l.at(-1)!.at })];
    if (mine === turn.current) { setAll(m); setFeed(l); setMore(l.length > 0 && l.length % PAGE === 0); }
  }, [room, who, words]);
  useEffect(() => {
    if (!active) return;
    const go = () => { load().catch(e => say(errorText(e), true)); }, wait = setTimeout(go, 250), t = setInterval(() => { if (!document.hidden) load().catch(() => {}); }, 60000);
    return () => { clearTimeout(wait); clearInterval(t); };
  }, [active, load, say]);
  const change = (f: () => Promise<unknown>, done: string) => act(async () => { await f(); await load(); }, done);
  const filter = (f: () => void) => { open.current = 1; f(); };
  const next = async () => { setBusy(true); open.current++; try { await load(); } catch (e) { say(errorText(e), true); } setBusy(false); };
  const pause = (id: string, name: string, held: boolean) => id === club.profile?.id ? null : held ? <button className="link" onClick={() => change(() => community.hold(id, false), `${name} is shown again`)}>Show {name} again</button>
    : <Sure label={`Pause ${name}`} say={`Pause ${name}`} ask="Nobody will see their profile, and they cannot post." yes="Pause" go={() => change(() => community.hold(id, true), `${name} is paused`)} />;
  const remove = (x: { message: string | null; event: string | null; local?: string | null }, by: string) => <Sure label="Remove" say={`Remove what ${by} posted`} ask="For everyone? A copy stays in the log for 90 days." yes="Remove it" go={() => change(() => x.message ? community.removeMessage(x.message) : x.local ? community.removeLocal(x.local) : community.removeEvent(x.event!), `Removed what ${by} posted. A copy is in the log`)} />;

  if (!all || !feed) return <p className="c-wait" role="status">Loading…</p>;
  const now = today();
  return <div className="mon">
    <nav className="c-jump" aria-label="On this page">{[['reports', 'Reports'], ['activity', 'Activity'], ['members', 'Members'], ['log', 'Log']].map(([id, name]) => <button key={id} className="link" onClick={() => document.getElementById('mon-' + id)?.scrollIntoView({ behavior: 'smooth' })}>{name}</button>)}</nav>
    <h2 id="mon-reports">Reports</h2>
    {all.reports.length ? all.reports.map(r => <article className="c-panel c-rep" key={r.id}>
      <p className="small">{r.message ? 'Message' : r.local ? 'Local help added' : 'Event'} by {r.by && r.by !== r.name ? `${r.by}, of ${r.name}` : r.name}, reported by {r.reporter ?? 'an owner with no profile'} on {fmt(caboDay(r.at))}</p>
      <blockquote>{r.text}</blockquote>{r.reason && <p>Their note: {r.reason}</p>}
      <div className="acts">{remove(r, r.name)}{pause(r.profile, r.name, r.held)}<Sure label="Nothing wrong, close it" say={`Close the report about ${r.name}`} ask="The post stays up, and the log notes that you closed this." yes="Close it" go={() => change(() => community.clearReport(r.id), 'Report closed')} /></div>
    </article>) : <p className="empty">Nothing reported.</p>}

    <h2 id="mon-activity">Latest activity</h2>
    <div className="c-filters"><label>Room<select value={room} onChange={e => filter(() => setRoom(e.target.value))}><option value="">Everywhere</option>{club.rooms.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}<option value="events">Events</option></select></label>
      <label>Person<select value={who} onChange={e => filter(() => setWho(e.target.value))}><option value="">Everyone</option>{all.members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
      <label>Words<input type="search" maxLength={100} placeholder="Search posts" value={words} onChange={e => filter(() => setWords(e.target.value))} /></label></div>
    {feed.length ? <ul className="c-feed">{feed.map(x => <li key={x.id}><p><By who={{ name: x.name, kind: x.name.includes(' & ') ? 'couple' : 'person' }} by={x.by} /><span className="small">{x.room_name}, {when(x.at)}{x.held && ', paused'}</span></p><p className="c-words">{x.text}</p>
      <div className="acts">{(x.kind === 'message' || (x.starts ?? '') >= now) && <button className="link" onClick={() => go(x.kind === 'message' ? 'Chat' : 'Events', { id: x.id, room: x.room })}>Open</button>}{remove({ message: x.kind === 'message' ? x.id : null, event: x.kind === 'event' ? x.id : null }, x.name)}{pause(x.profile, x.name, x.held)}</div></li>)}</ul>
      : <p className="empty">{room || who || words ? 'Nothing matches.' : 'Nobody has posted yet.'}</p>}
    {more && <button className="ghost" disabled={busy} onClick={next}>{busy ? 'Loading…' : 'Show more'}</button>}

    <h2 id="mon-members">Members</h2>
    <p className="small lead">Friends, trips, units and private details never appear here. For a private profile you see the name and home only.</p>
    {all.members.length ? <ul className="c-feed c-roll">{all.members.map(m => <li key={m.id}><p><b>{m.name}</b><span className="small">{m.homes.join(', ') || 'No home listed'}</span></p><p className={`c-state ${m.state}`}>{STATE[m.state]}</p>
      <p className="small">{m.joined ? <>Joined {fmt(caboDay(m.joined), { month: 'short', day: 'numeric', year: 'numeric' })}<br />{m.last ? `Last post ${fmt(caboDay(m.last))}, ${m.posts} in 30 days` : 'No posts yet'}</> : ''}</p><div className="acts">{pause(m.id, m.name, m.state === 'paused')}</div></li>)}</ul> : <p className="empty">Nobody has made a profile yet.</p>}

    <h2 id="mon-log">What Superadmins did</h2>
    <p className="small lead">Kept for 90 days. Nobody can change it. What people delete themselves is not recorded.</p>
    {all.log.length ? <ul className="c-feed">{all.log.map(l => <li key={l.id}><p><b>{l.action}</b>{l.about && `: ${l.about}`}<span className="small">By {l.by}, {when(l.at)}</span></p>{l.copy && <blockquote>{l.copy}</blockquote>}</li>)}</ul> : <p className="empty">Nothing yet.</p>}
  </div>;
}
