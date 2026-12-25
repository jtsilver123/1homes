'use client';
import { OPEN } from '@/lib/phase';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type FC } from 'react';
import { later, owner } from '@/lib/back';
import { errorText } from '@/lib/format';
import { colours, propertyOf } from '@/lib/properties';
import { homeOf } from '@/lib/site';
import { unanswered } from '@/lib/talk';
import { store } from '@/lib/store';
import { community } from '@/phase2/store/community';
import type { HomeRow, Me, Owner } from '@/lib/types';
import { Access } from './Access';
import { Messages, wroteTo } from './Messages';
import { Next, Waiting } from '@/phase2/admin/Applications';
import { Assistant } from './Assistant';
import { Bookings } from './Bookings';
import { Calendar } from './Calendar';
import { Channels } from './Channels';
import { Community } from '@/phase2/community/Community';
import { Checklist, StayJobs } from './Checklist';
import { EditStay } from './EditStay';
import { Home } from './Home';
import { Homes } from '@/phase2/admin/Homes';
import { Payouts } from './Payouts';
import { Rates } from './Rates';
import { Rules } from './Rules';
import { Settings } from './Settings';
import { Setup } from './Setup';
import { Invite } from './Invite';
import { NoHome, SignIn, signInProblem } from './SignIn';
import { Today } from './Today';
import { Welcome } from './Welcome';
import { VIEWS, type View } from '@/phase2/community/parts';
import { HOME_STATUS, clashesOf, dueCount, payState, requestsOf, type Data, type Draft, type Answered, type Say, type Tab, type Asked, type ViewProps } from './shared';

const TABS: Record<Tab, FC<ViewProps>> = { Today, Bookings, Messages, Calendar, Checklist, Payouts, Rates, Home, Welcome, Channels, People: Access, Setup, Rules, Settings, Invite, Assistant };
/** What the person sees along the top, and the pages inside each. Ask has its own button in the header. */
const PLACES: [string, Tab[]][] = [['Today', ['Today']], ['Bookings', ['Bookings', 'Messages', 'Payouts', 'Checklist', 'Invite']], ['Dates & prices', ['Calendar', 'Rates']], ['Set up', ['Home', 'Welcome', 'Settings', 'Rules', 'Channels', 'People', 'Setup']], ['Ask', ['Assistant']]];
/** Set once and rarely opened, so these wait behind Settings. */
const DEEP: Tab[] = ['Rules', 'Channels', 'People', 'Setup'];
const NAMES: Partial<Record<Tab, string>> = { Home: 'Your page', Welcome: 'For your guests', Bookings: 'All bookings', Checklist: 'To do', Invite: 'Invite a guest', Calendar: 'Availability', Rates: 'Prices', Payouts: 'Payments' };
const ALL = 'all', KEY = 'admin-home';
const recall = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const remember = (id: string) => { try { localStorage.setItem(KEY, id); } catch {} };
/** Each page has its own address, such as /admin#/rates or #/community/chat, so Back, refresh and links work. */
const word = (s: string) => s.toLowerCase().replace(/’/g, '').replace(/ /g, '-');
const read = (): { tab: Tab; view?: View } | undefined => {
  const [, a, b] = /^#\/?([a-z-]+)(?:\/([a-z-]+))?$/.exec(location.hash) ?? [], tab = (Object.keys(TABS) as Tab[]).find(t => word(t) === a);
  return a === 'community' ? !OPEN ? { tab: 'Today' } : { tab: 'Today', view: VIEWS.find(v => word(v) === b) ?? VIEWS[0] } : tab && { tab };
};
const write = (path: string, home: string, how: 'pushState' | 'replaceState' = 'pushState') => { if (location.hash !== '#/' + path || history.state?.home !== home) history[how]({ home }, '', '#/' + path); };
interface Loaded extends Data { at: string; club: boolean; homes: HomeRow[]; owners: Owner[] }

export function AdminApp() {
  const [state, setState] = useState<'loading' | 'out' | 'in'>('loading'), [problem, setProblem] = useState(''), [me, setMe] = useState<Me>();
  const [data, setData] = useState<Loaded>(), [at, setAt] = useState(''), here = useRef(''), turn = useRef(0);
  const [tab, setTab] = useState<Tab>('Today'), [social, setSocial] = useState<View | false>(false), [met, setMet] = useState(false), [seen, setSeen] = useState<Tab[]>(['Today']), [draft, setDraft] = useState<Draft>();
  const [note, setNote] = useState<{ id: number; text: string; bad: boolean; undo?: () => void }>(), timer = useRef<ReturnType<typeof setTimeout>>(undefined), bar = useRef<HTMLElement>(null);

  const say = useCallback<Say>((text, bad = false, undo) => { setNote({ id: Date.now(), text, bad, undo }); clearTimeout(timer.current); timer.current = setTimeout(() => setNote(undefined), undo || bad ? 9000 : 4500); }, []);
  // Only the newest load counts, so a slow answer for one home never lands on another.
  const reload = useCallback(async () => {
    const mine = ++turn.current, place = here.current, id = place === ALL ? undefined : place;
    const [club, homes, owners, bookings, channels, tasks, done, payouts, letters] = await Promise.all([store.communityOpen(), store.homes(), store.owners(), store.list(id), store.channels(id), store.tasks(id), store.done(id), store.payouts(id), store.talk(id)]);
    if (mine === turn.current) setData({ at: place, club: club && OPEN, homes, owners, bookings: bookings.sort((a, b) => a.checkin < b.checkin ? -1 : 1), channels, tasks, done, payouts, letters });
  }, []);
  const act = useCallback<ViewProps['act']>(async (f, done, undo) => {
    try { await f(); } catch (e) { say(errorText(e), true); reload().catch(() => {}); return false; } // show how things stand now
    typed.current = false;
    try { await reload(); } catch { say('Saved. Refresh the page to see it.'); return true; }
    if (done) say(done, false, undo && (() => { act(undo, 'Undone'); }));
    return true;
  }, [reload, say]);
  const shutAt = useRef(0); // a double tap on Close should not open what is under it
  const [failed, setFailed] = useState(''), typed = useRef(false);
  const [asked, setAsked] = useState<ViewProps['asked']>();
  const [reply, setReply] = useState<Answered>(), [reports, setReports] = useState(0);
  // An email about a message opens that stay.
  const link = useRef<string | null>(null);
  useEffect(() => { if (state !== 'in' || !data || !link.current) return; const b = data.bookings.find(x => x.id === link.current); link.current = null; if (b) setDraft({ ...b, talk: unanswered(data.letters, b.id).length > 0 }); }, [state, data]);
  const show = useCallback((t: Tab, view?: View) => { if (view) { setMet(true); setSocial(view); return; } setSocial(false); setTab(t); setSeen(l => l.includes(t) ? l : [...l, t]); }, []);
  const go = useCallback((t: Tab) => { show(t); write(word(t), here.current); scrollTo(0, 0); }, [show]);
  const circle = useCallback((v: View = VIEWS[0]) => { show('Today', v); write(v === VIEWS[0] ? 'community' : `community/${word(v)}`, here.current); scrollTo(0, 0); }, [show]);
  const team = !!me?.team;
  // Back also returns to the home, or the list of homes, that page belonged to.
  useEffect(() => {
    const back = (e: PopStateEvent) => {
      const at = read(), home = (e.state as { home?: string } | null)?.home;
      if (home && home !== here.current && (home !== ALL || team)) { here.current = home; setAt(home); setSeen([]); remember(home); reload().catch(x => say(errorText(x), true)); }
      show(at?.tab === 'Setup' && !team ? 'Today' : at?.tab ?? 'Today', at?.view); setDraft(undefined);
    };
    addEventListener('popstate', back); return () => removeEventListener('popstate', back);
  }, [show, team, reload, say]);
  useEffect(() => { if (team && data?.club) community.load().then(c => setReports(c?.reports ?? 0), () => {}); }, [team, data, social]);
  const open = useCallback(async (id: string, t: Tab = 'Today') => {
    if (here.current !== id && typed.current && !confirm('Leave without saving? What you typed here will be lost.')) return;
    if (here.current !== id) { typed.current = false; here.current = id; setAt(id); setSeen([]); setDraft(undefined); remember(id); }
    go(t);
    try { await reload(); } catch (e) { say(errorText(e), true); }
  }, [go, reload, say]);

  const start = useCallback(async () => {
    setProblem(''); setState('loading');
    try {
      const who = await store.me();
      owner.set(!!who);
      const asked = new URLSearchParams(location.search); if (!who) { if (asked.get('stay')) later.set(location.search); setState('out'); return; }
      setMe(who);
      const homes = await store.homes(), q = asked.get('stay') ? asked : new URLSearchParams(later.take() || location.search), last = q.get('home') ?? recall();
      link.current = q.get('stay');
      if (!homes.length && (await store.board().catch(() => null))?.homes.length) { owner.set(false); location.replace('/jobs'); return; } // a cleaner or local manager
      here.current = homes.length === 1 ? homes[0].id : homes.some(h => h.id === last) ? last! : who.team ? ALL : homes[0]?.id ?? '';
      setAt(here.current); history.replaceState({ home: here.current }, '', location.pathname + location.hash);
      if (here.current) await reload();
      // A new member may arrive straight at the community.
      const at = read(); if (at) show(at.tab === 'Setup' && !who.team ? 'Today' : at.tab, at.view);
      setState('in');
    } catch (e) { setProblem(errorText(e)); }
  }, [reload, show]);
  useEffect(() => { setFailed(signInProblem()); start(); }, [start]);
  // Coming back to this tab shows what happened meanwhile, unless something half typed is waiting.
  useEffect(() => { let at = Date.now(); const f = () => { if (document.hidden) { at = Date.now(); return; } if (state === 'in' && here.current && !typed.current && Date.now() - at > 15e3) reload().catch(() => {}); }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, [state, reload]);
  useEffect(() => { for (const e of document.querySelectorAll('.tabs [aria-current=true], .subs [aria-current=true]')) e.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [tab, at]);
  const out = async () => { try { await store.signOut(); } catch (e) { say(errorText(e), true); return; } owner.set(false); turn.current++; here.current = ''; setData(undefined); setMe(undefined); setSocial(false); setMet(false); setAt(''); setState('out'); };

  const toast = <div id="msg" role="status">{note && <div key={note.id} className={note.bad ? 'bad' : ''}>{note.text}{note.undo && <button onClick={note.undo}>Undo</button>}<button aria-label="Close this message" onClick={() => setNote(undefined)}>×</button></div>}</div>;
  if (problem) return <main className="in1"><h2>That did not load</h2><p className="err" role="alert">{problem}</p><div className="acts"><button onClick={start}>Try again</button></div><Link href="/">Back to the site</Link></main>;
  if (state === 'out') return <SignIn problem={failed} done={start} />;
  if (state === 'loading' || !me) return <Loading />;
  if (!at) return <><NoHome email={me.email} out={out} />{toast}</>;

  const ready = data?.at === at, homes = data?.homes ?? [], home = homes.find(h => h.id === at), all = at === ALL;
  const list = (tabs: Tab[]) => tabs.filter(t => t !== 'Setup' || me.team), inside = PLACES.find(([, tabs]) => tabs.includes(tab))!, subs = inside[1].filter(t => !DEEP.includes(t)), shown = list(seen.includes(tab) ? seen : [...seen, tab]);
  const wrote = ready && home ? wroteTo(data, requestsOf(data.bookings).map(b => b.id)).length : 0;
  const counts: Partial<Record<Tab, [number, string]>> = ready && home ? {
    Messages: [new Set(unanswered(data.letters).map(l => l.booking)).size, 'new'],
    Bookings: [requestsOf(data.bookings).length + clashesOf(data.bookings).length, 'waiting'], Checklist: [dueCount(data), 'due'],
    Payouts: [me.team ? data.bookings.filter(b => b.card_paid > 0 && payState(b, home, data.payouts) === 'ready').length : 0, 'to pay'],
  } : {};
  const own = home && data?.owners.find(o => o.home === home.id && o.email === me.email.toLowerCase());
  const props = ready && home && { ...data, me, home, mine: !me.team || homes.length === 1 || !!own, main: me.team || !!own?.main, social: circle, answered: setReply, open, settings: home.data, edit: (b: Draft) => { if (Date.now() - shutAt.current > 400) setDraft(b); }, say, act, go, reload, asked, invite: (a: Asked) => { setAsked({ ...a, n: Date.now() }); go('Invite'); } };
  const place = homes.length && !all ? propertyOf(home?.data.home?.property) : undefined;
  return <div className="look" style={colours(place?.owner)}>
    <header className="ab">
      <h1 className="vh">{all ? 'All homes' : home ? homeOf(home.data).name : 'Admin'}</h1>
      {homes.length > 1 || (all && ready) ? <label className="pick"><span className="vh">Home</span><select value={at} onChange={e => open(e.target.value, e.target.value === ALL || all ? 'Today' : tab)}>{me.team && <option value={ALL}>All homes</option>}{homes.map(h => <option key={h.id} value={h.id}>{homeOf(h.data).name}{h.status === 'live' ? '' : ` (${HOME_STATUS[h.status].toLowerCase()})`}</option>)}</select></label>
        : <b>{home ? homeOf(home.data).name : ''}</b>}
      {place && <span className="at wide">{place.name}</span>}
      {OPEN && me.team && <span className="demo wide" title={me.email}>Superadmin</span>}
      {store.demo && <span className="demo wide">Demo with sample bookings</span>}
      {data?.club && <button className="q" aria-pressed={!!social} aria-label={social ? 'Back from the community' : undefined} onClick={() => social ? go(tab) : circle()}>{social ? 'Back' : 'Community'}{team && !social && reports > 0 && <span className="count" aria-label={`${reports} reported`}>{reports}</span>}</button>}
      {home && !all && <button className="q askme" aria-pressed={!social && tab === 'Assistant'} onClick={() => go('Assistant')}>Ask</button>}
      {!home ? <Link href="/">View site</Link> : home.status === 'live' ? <Link href={`/homes/${home.slug}`}>View page</Link> : null}
      {<button className="q" onClick={out}>Sign out</button>}
    </header>
    {!all && !social && <nav className="tabs" ref={bar} aria-label="Sections">{PLACES.slice(0, -1).map(([name, tabs]) => { const n = list(tabs).reduce((n, t) => n + (t === 'Checklist' ? 0 : t === 'Messages' ? wrote : counts[t]?.[0] ?? 0), 0); // jobs are counted inside, and a guest who asked and wrote counts once, so this number means someone is waiting
      return <button key={name} aria-current={name === inside[0]} onClick={() => go(tabs[0])}>{name}{n > 0 && <span className="count" aria-label={`${n} waiting`}>{n}</span>}</button>; })}</nav>}
    {!all && !social && subs.length > 1 && <nav className="subs" aria-label={inside[0]}>{subs.map(t => <button key={t} aria-current={t === tab || (t === 'Settings' && DEEP.includes(tab))} onClick={() => go(t)}>{NAMES[t] ?? t}{!!counts[t]?.[0] && <span className="count" aria-label={counts[t].join(' ')}>{counts[t][0]}</span>}</button>)}</nav>}
    {met && data?.club && <main className="am" hidden={!social}><Community homes={homes} me={me} say={say} view={social || VIEWS[0]} show={circle} /></main>}
    <main className="am" hidden={!!social} onInput={e => { if ((e.target as Element).closest('form')) typed.current = true; }}>
      {me.team && !all && homes.length > 1 && <p className="crumb"><button className="link" onClick={() => open(ALL)}>All homes</button> <span aria-hidden="true">/</span> {home && homeOf(home.data).name}</p>}
      {reply && <Next key={reply.email + reply.what} x={reply} open={open} close={() => setReply(undefined)} />}
      {OPEN && me.team && ready && !all && tab === 'Today' && <Waiting go={() => homes.length > 1 ? open(ALL).then(() => find('applications')) : (go('Setup'), find('applications'))} />}
      {!ready ? <Skeleton /> : all ? <Homes {...data} me={me} act={act} open={open} reports={reports} monitor={() => circle('Monitor')} answered={setReply} />
        // Opened sections stay in place while hidden, so half-typed text is still there on return.
        : props ? shown.map(t => { const View = TABS[t]; return <section key={at + t} className="view" hidden={t !== tab} aria-label={NAMES[t] ?? t}>{DEEP.includes(t) && <p className="crumb"><button className="link" onClick={() => go('Settings')}>‹ Settings</button></p>}<View {...props} /></section>; }) : <p className="empty">This home was not found. Choose another above.</p>}
    </main>
    {draft && props && <EditStay key={draft.id ?? 'new'} b={draft} jobs={<StayJobsFor id={draft.id} {...props} />} toast={toast} {...props} close={() => { shutAt.current = Date.now(); setDraft(undefined); }} />}
    {!draft && toast}
  </div>;
}

function StayJobsFor({ id, ...p }: { id?: string } & ViewProps) {
  const booking = p.bookings.find(b => b.id === id);
  return booking ? <StayJobs booking={booking} {...p} /> : null;
}

/** The list may still be loading, so this looks for a moment. */
const find = (id: string, tries = 20) => { const e = document.getElementById(id); if (e) e.scrollIntoView(); else if (tries) setTimeout(find, 100, id, tries - 1); };
const Loading = () => <><div className="ab" /><main className="am"><Skeleton /></main></>;
const Skeleton = () => <div className="skel" role="status"><span className="vh">Loading</span><i /><i /><i /><i /></div>;
