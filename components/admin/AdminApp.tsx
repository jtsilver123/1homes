'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { dueNow, jobs } from '@/lib/checklist';
import { errorText } from '@/lib/format';
import { today } from '@/lib/pricing';
import { homeOf } from '@/lib/site';
import { store } from '@/lib/store';
import type { Booking, Channel, Done, Settings, Task } from '@/lib/types';
import { Assistant } from './Assistant';
import { Bookings } from './Bookings';
import { Calendar } from './Calendar';
import { Channels } from './Channels';
import { Checklist, StayJobs } from './Checklist';
import { EditStay } from './EditStay';
import { Home } from './Home';
import { Rates } from './Rates';
import type { Draft, Say, ViewProps } from './shared';

const TABS = { Bookings, Calendar, Checklist, Channels, Rates, Home, Assistant };
interface Data { bookings: Booking[]; channels: Channel[]; settings: Settings; tasks: Task[]; done: Done[] }

export function AdminApp() {
  const [state, setState] = useState<'loading' | 'out' | 'in'>('loading'), [problem, setProblem] = useState('');
  const [data, setData] = useState<Data>(), [tab, setTab] = useState<keyof typeof TABS>('Bookings'), [draft, setDraft] = useState<Draft>();
  const [note, setNote] = useState<{ text: string; bad: boolean; undo?: () => void }>(), timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const say = useCallback<Say>((text, bad = false, undo) => { setNote({ text, bad, undo }); clearTimeout(timer.current); timer.current = setTimeout(() => setNote(undefined), undo ? 9000 : 5000); }, []);
  const reload = useCallback(async () => {
    const [bookings, channels, site, tasks, done] = await Promise.all([store.list(), store.channels(), store.getSite(), store.tasks(), store.done()]);
    setData({ bookings: bookings.sort((a, b) => a.checkin < b.checkin ? -1 : 1), channels, settings: site.settings, tasks, done });
    setState('in');
  }, []);
  const act = useCallback<ViewProps['act']>(async (f, done, undo) => {
    try { await f(); await reload(); if (done) say(done, false, undo && (() => { act(undo, 'Undone'); })); return true; } catch (e) { say(errorText(e), true); return false; }
  }, [reload, say]);
  useEffect(() => { (async () => { try { if (await store.session()) await reload(); else setState('out'); } catch (e) { setProblem(errorText(e)); } })(); }, [reload]);

  if (problem) return <div className="in1"><p className="err" role="alert">{problem}</p><Link href="/">Back to the site</Link></div>;
  if (state === 'out') return <SignIn done={reload} />;
  if (state === 'loading' || !data) return <p style={{ padding: 40 }}>Loading…</p>;

  const View = TABS[tab], toast = note && <div id="msg" role="status" className={note.bad ? 'err' : ''}>{note.text}{note.undo && <button onClick={note.undo}>Undo</button>}</div>;
  const now = today(), waiting = data.bookings.filter(b => b.status === 'conflict' || (b.status === 'request' && b.checkin >= now)).length;
  const due = dueNow(jobs(data.bookings, data.tasks, data.done), now).length, counts: Partial<Record<keyof typeof TABS, [number, string]>> = { Bookings: [waiting, 'waiting'], Checklist: [due, 'due'] };
  return <>
    <header className="ab"><b>{homeOf(data.settings).name}</b>{store.demo && <span>Demo with sample bookings</span>}<Link href="/">View site</Link>{!store.demo && <button className="q" onClick={async () => { await store.signOut(); setData(undefined); setState('out'); }}>Sign out</button>}</header>
    <nav className="tabs">{(Object.keys(TABS) as (keyof typeof TABS)[]).map(t => <button key={t} aria-current={t === tab} onClick={() => { setTab(t); scrollTo(0, 0); }}>{t}{!!counts[t]?.[0] && <span className="count" aria-label={counts[t].join(' ')}>{counts[t][0]}</span>}</button>)}</nav>
    <main className="am"><View {...data} edit={setDraft} say={say} act={act} /></main>
    {draft && <EditStay key={draft.id ?? 'new'} b={draft} channels={data.channels} jobs={<StayJobsFor id={draft.id} {...data} act={act} />} home={homeOf(data.settings).name} toast={toast} say={say} saved={reload} close={() => setDraft(undefined)} />}
    {!draft && toast}
  </>;
}

function StayJobsFor({ id, ...p }: { id?: string } & Data & Pick<ViewProps, 'act'>) {
  const booking = p.bookings.find(b => b.id === id);
  return booking ? <StayJobs booking={booking} {...p} /> : null;
}

function SignIn({ done }: { done(): Promise<void> }) {
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const d = new FormData(e.currentTarget);
    setBusy(true); setError('');
    try { await store.signIn(String(d.get('email')), String(d.get('password'))); await done(); } catch (x) { setError(errorText(x)); setBusy(false); }
  };
  return <form className="in1" onSubmit={submit}><h2 style={{ margin: 0 }}>Owner sign-in</h2>
    <label>Email<input name="email" type="email" autoComplete="username" required /></label><label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
    <button disabled={busy}>Sign in</button><p className="err" role="alert">{error}</p><Link href="/">Back to the site</Link></form>;
}
