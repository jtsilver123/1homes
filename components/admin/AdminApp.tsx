'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type FC } from 'react';
import { errorText } from '@/lib/format';
import { colours, propertyOf } from '@/lib/properties';
import { homeOf } from '@/lib/site';
import { store } from '@/lib/store';
import type { HomeRow, Me, Owner } from '@/lib/types';
import { Access } from './Access';
import { Waiting } from './Applications';
import { Assistant } from './Assistant';
import { Bookings } from './Bookings';
import { Calendar } from './Calendar';
import { Channels } from './Channels';
import { Community } from './community/Community';
import { Checklist, StayJobs } from './Checklist';
import { EditStay } from './EditStay';
import { Home } from './Home';
import { Homes } from './Homes';
import { Payouts } from './Payouts';
import { Rates } from './Rates';
import { Setup } from './Setup';
import { Invite } from './Invite';
import { NoHome, SignIn, signInProblem } from './SignIn';
import { Today } from './Today';
import { Welcome } from './Welcome';
import { HOME_STATUS, clashesOf, dueCount, payState, requestsOf, type Data, type Draft, type Say, type Tab, type Asked, type ViewProps } from './shared';

const TABS: Record<Tab, FC<ViewProps>> = { Today, Bookings, Calendar, Checklist, Payouts, Rates, Home, Welcome, Channels, People: Access, Setup, Invite, Assistant };
/** What the person sees along the top, and the pages inside each. */
const PLACES: [string, Tab[]][] = [['Today', ['Today']], ['Stays', ['Bookings', 'Calendar', 'Checklist']], ['Money', ['Payouts', 'Rates']], ['Home', ['Home', 'Welcome', 'Channels', 'People', 'Setup']], ['Invite', ['Invite']], ['Ask', ['Assistant']]];
const NAMES: Partial<Record<Tab, string>> = { Home: 'Details and photos', Welcome: 'Welcome guide' };
const ALL = 'all', KEY = 'admin-home';
const recall = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const remember = (id: string) => { try { localStorage.setItem(KEY, id); } catch {} };
interface Loaded extends Data { at: string; club: boolean; homes: HomeRow[]; owners: Owner[] }

export function AdminApp() {
  const [state, setState] = useState<'loading' | 'out' | 'in'>('loading'), [problem, setProblem] = useState(''), [me, setMe] = useState<Me>();
  const [data, setData] = useState<Loaded>(), [at, setAt] = useState(''), here = useRef(''), turn = useRef(0);
  const [tab, setTab] = useState<Tab>('Today'), [social, setSocial] = useState(false), [met, setMet] = useState(false), [seen, setSeen] = useState<Tab[]>(['Today']), [draft, setDraft] = useState<Draft>();
  const [note, setNote] = useState<{ id: number; text: string; bad: boolean; undo?: () => void }>(), timer = useRef<ReturnType<typeof setTimeout>>(undefined), bar = useRef<HTMLElement>(null);

  const say = useCallback<Say>((text, bad = false, undo) => { setNote({ id: Date.now(), text, bad, undo }); clearTimeout(timer.current); timer.current = setTimeout(() => setNote(undefined), undo || bad ? 9000 : 4500); }, []);
  // Only the newest load counts, so a slow answer for one home never lands on another.
  const reload = useCallback(async () => {
    const mine = ++turn.current, place = here.current, id = place === ALL ? undefined : place;
    const [club, homes, owners, bookings, channels, tasks, done, payouts] = await Promise.all([store.communityOpen(), store.homes(), store.owners(), store.list(id), store.channels(id), store.tasks(id), store.done(id), store.payouts(id)]);
    if (mine === turn.current) setData({ at: place, club, homes, owners, bookings: bookings.sort((a, b) => a.checkin < b.checkin ? -1 : 1), channels, tasks, done, payouts });
  }, []);
  const act = useCallback<ViewProps['act']>(async (f, done, undo) => {
    try { await f(); await reload(); if (done) say(done, false, undo && (() => { act(undo, 'Undone'); })); return true; } catch (e) { say(errorText(e), true); return false; }
  }, [reload, say]);
  const [asked, setAsked] = useState<ViewProps['asked']>();
  const go = useCallback((t: Tab) => { setSocial(false); setTab(t); setSeen(l => l.includes(t) ? l : [...l, t]); scrollTo(0, 0); }, []);
  const open = useCallback(async (id: string, t: Tab = 'Today') => {
    if (here.current !== id) { here.current = id; setAt(id); setSeen([]); setDraft(undefined); remember(id); }
    go(t);
    try { await reload(); } catch (e) { say(errorText(e), true); }
  }, [go, reload, say]);

  const start = useCallback(async () => {
    setProblem(''); setState('loading');
    try {
      const who = await store.me();
      if (!who) { setState('out'); return; }
      setMe(who);
      const homes = await store.homes(), last = recall();
      here.current = homes.length === 1 ? homes[0].id : homes.some(h => h.id === last) ? last! : who.team ? ALL : homes[0]?.id ?? '';
      setAt(here.current);
      if (here.current) await reload();
      // A new member may arrive straight at the community.
      if (location.hash === '#community') { history.replaceState(null, '', location.pathname); setMet(true); setSocial(true); }
      setState('in');
    } catch (e) { setProblem(errorText(e)); }
  }, [reload]);
  const [failed, setFailed] = useState('');
  useEffect(() => { setFailed(signInProblem()); start(); }, [start]);
  useEffect(() => { bar.current?.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [tab, at]);
  const out = async () => { try { await store.signOut(); } catch (e) { say(errorText(e), true); return; } turn.current++; here.current = ''; setData(undefined); setMe(undefined); setSocial(false); setMet(false); setAt(''); setState('out'); };

  const toast = <div id="msg" role="status">{note && <div key={note.id} className={note.bad ? 'bad' : ''}>{note.text}{note.undo && <button onClick={note.undo}>Undo</button>}<button aria-label="Close this message" onClick={() => setNote(undefined)}>×</button></div>}</div>;
  if (problem) return <main className="in1"><h2>That did not load</h2><p className="err" role="alert">{problem}</p><div className="acts"><button onClick={start}>Try again</button></div><Link href="/">Back to the site</Link></main>;
  if (state === 'out') return <SignIn problem={failed} />;
  if (state === 'loading' || !me) return <Loading />;
  if (!at) return <><NoHome email={me.email} out={out} />{toast}</>;

  const ready = data?.at === at, homes = data?.homes ?? [], home = homes.find(h => h.id === at), all = at === ALL;
  const list = (tabs: Tab[]) => tabs.filter(t => t !== 'Setup' || me.team), inside = PLACES.find(([, tabs]) => tabs.includes(tab))!, shown = seen.includes(tab) ? seen : [...seen, tab];
  const counts: Partial<Record<Tab, [number, string]>> = ready && home ? {
    Bookings: [requestsOf(data.bookings).length + clashesOf(data.bookings).length, 'waiting'], Checklist: [dueCount(data), 'due'],
    Payouts: [me.team ? data.bookings.filter(b => b.card_paid > 0 && payState(b, home, data.payouts) === 'ready').length : 0, 'to pay'],
  } : {};
  const own = home && data?.owners.find(o => o.home === home.id && o.email === me.email.toLowerCase());
  const props = ready && home && { ...data, me, home, mine: !me.team || homes.length === 1 || !!own, main: me.team || !!own?.main, social: () => { setMet(true); setSocial(true); scrollTo(0, 0); }, open, settings: home.data, edit: setDraft, say, act, go, reload, asked, invite: (a: Asked) => { setAsked({ ...a, n: Date.now() }); go('Invite'); } };
  const place = homes.length && !all ? propertyOf(home?.data.home?.property) : undefined;
  return <div className="look" style={colours(place?.owner)}>
    <header className="ab">
      <h1 className="vh">{all ? 'All homes' : home ? homeOf(home.data).name : 'Admin'}</h1>
      {homes.length > 1 || (all && ready) ? <label className="pick"><span className="vh">Home</span><select value={at} onChange={e => open(e.target.value, e.target.value === ALL || all ? 'Today' : tab)}>{me.team && <option value={ALL}>All homes</option>}{homes.map(h => <option key={h.id} value={h.id}>{homeOf(h.data).name}{h.status === 'live' ? '' : ` (${HOME_STATUS[h.status].toLowerCase()})`}</option>)}</select></label>
        : <b>{home ? homeOf(home.data).name : ''}</b>}
      {place && <span className="at wide">{place.name}</span>}
      {me.team && <span className="demo wide" title={me.email}>Superadmin</span>}
      {store.demo && <span className="demo wide">Demo with sample bookings</span>}
      {data?.club && <button className="q" aria-pressed={social} aria-label={social ? 'Close community' : undefined} onClick={() => { setMet(true); setSocial(!social); scrollTo(0, 0); }}>{social ? 'Close' : 'Community'}</button>}
      {!home ? <Link href="/">View site</Link> : home.status === 'live' ? <Link href={`/homes/${home.slug}`}>View page</Link> : null}
      {!store.demo && <button className="q" onClick={out}>Sign out</button>}
    </header>
    {!all && !social && <nav className="tabs" ref={bar} aria-label="Sections">{PLACES.map(([name, tabs]) => { const n = list(tabs).reduce((n, t) => n + (counts[t]?.[0] ?? 0), 0); return <button key={name} aria-current={name === inside[0]} onClick={() => go(tabs[0])}>{name}{n > 0 && <span className="count" aria-label={`${n} waiting`}>{n}</span>}</button>; })}</nav>}
    {!all && !social && list(inside[1]).length > 1 && <nav className="subs" aria-label={inside[0]}>{list(inside[1]).map(t => <button key={t} aria-current={t === tab} onClick={() => go(t)}>{NAMES[t] ?? t}{!!counts[t]?.[0] && <span className="count" aria-label={counts[t].join(' ')}>{counts[t][0]}</span>}</button>)}</nav>}
    {met && data?.club && <main className="am" hidden={!social}><Community homes={homes} me={me} say={say} /></main>}
    <main className="am" hidden={social}>
      {me.team && ready && !all && tab === 'Today' && <Waiting go={() => homes.length > 1 ? open(ALL).then(() => document.getElementById('applications')?.scrollIntoView()) : go('Setup')} />}
      {!ready ? <Skeleton /> : all ? <Homes {...data} me={me} act={act} open={open} />
        // Opened sections stay in place while hidden, so half-typed text is still there on return.
        : props ? shown.map(t => { const View = TABS[t]; return <section key={at + t} className="view" hidden={t !== tab} aria-label={t}><View {...props} /></section>; }) : <p className="empty">This home was not found. Choose another above.</p>}
    </main>
    {draft && props && <EditStay key={draft.id ?? 'new'} b={draft} jobs={<StayJobsFor id={draft.id} {...props} />} toast={toast} close={() => setDraft(undefined)} {...props} />}
    {!draft && toast}
  </div>;
}

function StayJobsFor({ id, ...p }: { id?: string } & ViewProps) {
  const booking = p.bookings.find(b => b.id === id);
  return booking ? <StayJobs booking={booking} {...p} /> : null;
}

const Loading = () => <><div className="ab" /><main className="am"><Skeleton /></main></>;
const Skeleton = () => <div className="skel" role="status"><span className="vh">Loading</span><i /><i /><i /><i /></div>;
