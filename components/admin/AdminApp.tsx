'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { errorText } from '@/lib/format';
import { SITE } from '@/lib/site';
import { store } from '@/lib/store';
import type { Booking, Channel, Settings } from '@/lib/types';
import { Bookings } from './Bookings';
import { Calendar } from './Calendar';
import { Channels } from './Channels';
import { EditStay } from './EditStay';
import { Rates } from './Rates';
import type { Draft, ViewProps } from './shared';

const TABS = { Bookings, Calendar, Channels, Rates };
interface Data { bookings: Booking[]; channels: Channel[]; settings: Settings }

export function AdminApp() {
  const [state, setState] = useState<'loading' | 'out' | 'in'>('loading'), [problem, setProblem] = useState('');
  const [data, setData] = useState<Data>(), [tab, setTab] = useState<keyof typeof TABS>('Bookings'), [draft, setDraft] = useState<Draft>();
  const [note, setNote] = useState<{ text: string; bad: boolean }>(), timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const say = useCallback((text: string, bad = false) => { setNote({ text, bad }); clearTimeout(timer.current); timer.current = setTimeout(() => setNote(undefined), 5000); }, []);
  const reload = useCallback(async () => {
    const [bookings, channels, site] = await Promise.all([store.list(), store.channels(), store.getSite()]);
    setData({ bookings: bookings.sort((a, b) => a.checkin < b.checkin ? -1 : 1), channels, settings: site.settings });
    setState('in');
  }, []);
  const act = useCallback<ViewProps['act']>(async (f, done) => {
    try { await f(); await reload(); if (done) say(done); return true; } catch (e) { say(errorText(e), true); return false; }
  }, [reload, say]);
  useEffect(() => { (async () => { try { if (await store.session()) await reload(); else setState('out'); } catch (e) { setProblem(errorText(e)); } })(); }, [reload]);

  if (problem) return <div className="in1"><p className="err" role="alert">{problem}</p><Link href="/">Back to the site</Link></div>;
  if (state === 'out') return <SignIn done={reload} />;
  if (state === 'loading' || !data) return <p style={{ padding: 40 }}>Loading…</p>;

  const View = TABS[tab], toast = note && <div id="msg" role="status" className={note.bad ? 'err' : ''}>{note.text}</div>;
  return <>
    <header className="ab"><b>{SITE.name}</b>{store.demo && <span>Demo with sample bookings</span>}<Link href="/">View site</Link>{!store.demo && <button className="q" onClick={async () => { await store.signOut(); setData(undefined); setState('out'); }}>Sign out</button>}</header>
    <nav className="tabs">{(Object.keys(TABS) as (keyof typeof TABS)[]).map(t => <button key={t} aria-current={t === tab} onClick={() => { setTab(t); scrollTo(0, 0); }}>{t}</button>)}</nav>
    <main className="am"><View {...data} edit={setDraft} say={say} act={act} /></main>
    {draft && <EditStay key={draft.id ?? 'new'} b={draft} channels={data.channels} toast={toast} say={say} saved={reload} close={() => setDraft(undefined)} />}
    {!draft && toast}
  </>;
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
