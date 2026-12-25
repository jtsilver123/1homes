'use client';
import { useCallback, useEffect, useState } from 'react';
import { dueNow, jobs, type Job } from '@/lib/checklist';
import { errorText, fmt, people } from '@/lib/format';
import { add } from '@/lib/pricing';
import { BRAND } from '@/lib/site';
import { store } from '@/lib/store';
import { look } from '@/lib/store/demo';
import type { Board, Booking } from '@/lib/types';
import { HelperCheck } from './HomeCheck';
import { SignInForm, signInProblem } from './SignIn';
import { Empty, More } from './shared';

const day = (d: string) => fmt(d, { weekday: 'short', month: 'short', day: 'numeric' });

/** The whole site for a cleaner or local manager: what to do, and who comes and goes when. */
export function Jobs() {
  const [state, setState] = useState<'loading' | 'out' | 'in'>('loading'), [board, setBoard] = useState<Board>(), [email, setEmail] = useState(''), [problem, setProblem] = useState(''), [error, setError] = useState(''), [early, setEarly] = useState<Record<string, boolean>>({});
  const load = useCallback(async () => setBoard(await store.board()), []);
  const start = useCallback(async () => {
    setError('');
    try { const me = await store.me(); if (!me) { setState('out'); return; } setEmail(me.email); await load(); setState('in'); } catch (e) { setError(errorText(e)); }
  }, [load]);
  useEffect(() => { setProblem(signInProblem()); start(); }, [start]);
  // Left open on a phone all week, so it reads again whenever it is looked at.
  useEffect(() => { const f = () => { if (document.visibilityState === 'visible' && state === 'in') load().catch(() => {}); }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, [state, load]);
  const out = async () => { try { await store.signOut(); setBoard(undefined); setState('out'); } catch (e) { setError(errorText(e)); } };

  if (state === 'out') return <main className="in1"><p className="small brand">{BRAND}</p>
    <SignInForm problem={problem} title="Sign in to see your jobs" hint="No password needed. Use the email the owner added." google={async () => { await store.signInWithGoogle('/jobs'); if (store.demo) { look('helper'); start(); } }} send={async e => { await store.emailLink(e, '/jobs'); if (store.demo) { look('helper'); start(); } }} /></main>;
  if (state === 'loading' || !board) return error ? <main className="in1"><h2>That did not load</h2><p className="err" role="alert">{error}</p><button onClick={start}>Try again</button></main> : <main className="am"><div className="skel" role="status"><span className="vh">Loading</span><i /><i /><i /></div></main>;
  if (!board.homes.length) return <main className="in1"><p className="small brand">{BRAND}</p><h2>No jobs here yet</h2><p>You are signed in as <b>{email}</b>, and no owner has added this email. Ask them to add it, or sign out and use another.</p><button className="ghost" onClick={out}>Sign out</button></main>;

  const now = board.today, stays = board.stays.map(s => ({ ...s, status: s.owners ? 'blocked' : 'confirmed' }) as unknown as Booking), done = (j: Job) => early[j.booking.id + j.task.id] ?? j.done;
  const all = jobs(stays, board.tasks, board.done), due = dueNow(all.map(j => ({ ...j, done: j.done && !(j.booking.id + j.task.id in early) })), now), soon = all.filter(j => !j.done && j.due > now && j.due <= add(now, 14)), did = all.filter(j => j.done && j.due <= add(now, 14) && !due.some(d => d.booking.id === j.booking.id && d.task.id === j.task.id)).reverse();
  const flip = async (j: Job) => {
    const k = j.booking.id + j.task.id, to = !done(j); setEarly(x => ({ ...x, [k]: to })); setError('');
    try { await store.helperTick(j.booking.id, j.task.id, to); await load(); if (to) await new Promise(r => setTimeout(r, 500)); } catch (e) { setError(errorText(e)); load().catch(() => {}); }
    setEarly(({ [k]: _, ...rest }) => rest);
  };
  const place = (id: string) => board.homes.length > 1 ? `${board.homes.find(h => h.id === id)?.name}, ` : '';
  const list = (l: Job[]) => <section className="todo by">{l.map(j => <div className={`job ${done(j) ? 'done' : ''}`} key={j.booking.id + j.task.id}>
    <label className={`sw tick ${done(j) ? 'on' : ''}`}><input type="checkbox" checked={done(j)} disabled={j.booking.id + j.task.id in early} onChange={() => flip(j)} /><span>{j.task.name}{j.nextArrival && <span className="small"> The next guests arrive the same day.</span>}<br /><span className="small">{place(j.booking.home)}{fmt(j.booking.checkin)} to {fmt(j.booking.checkout)}</span></span></label>
    <span className="small">{j.due === now ? 'Today' : day(j.due)}</span></div>)}</section>;
  const ahead = board.stays.filter(s => s.checkout >= now);
  return <>
    <header className="ab"><h1 className="vh">Your jobs</h1><b>{board.homes.length === 1 ? board.homes[0].name : 'Your jobs'}</b><button className="q" style={{ marginLeft: 'auto' }} onClick={out}>Sign out</button></header>
    <main className="am">
      <p className="err" role="alert">{error}</p>
      <h2>To do now</h2>{due.length ? list(due) : <Empty>Nothing to do today.{soon[0] && ` Next: ${soon[0].task.name.toLowerCase()}, ${day(soon[0].due)}.`}</Empty>}
      <h2>Who is coming</h2>{ahead.length ? <div className="card">{ahead.map(s => <div className="line" key={s.id}><span><b>{day(s.checkin)} to {day(s.checkout)}</b><br /><span className="small">{place(s.home)}{s.owners ? 'The owners are staying' : s.guests ? people(s.guests) : 'Guests'}</span></span>{s.checkin <= now && <span className="pill good">{s.checkin === now ? 'Arrives today' : s.checkout === now ? 'Leaves today' : 'Here now'}</span>}</div>)}</div> : <Empty>Nobody is booked in the next three months.</Empty>}
      <HelperCheck homes={board.homes} />
      {soon.length > 0 && <More title="Next two weeks" hint={`${soon.length} ${soon.length === 1 ? 'job' : 'jobs'} coming up`}>{list(soon)}</More>}
      {did.length > 0 && <More title="Done lately" hint={`${did.length} ${did.length === 1 ? 'job' : 'jobs'}`}>{list(did)}</More>}
      <p className="small" style={{ marginTop: 24 }}>Dates can change, so look here before you go. If anything is wrong at the home, tick “Something is wrong” above and send it to the owner. For how to get in, ask the owner who added you.</p>
    </main></>;
}
