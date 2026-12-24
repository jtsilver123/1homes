import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { usd } from '@/lib/format';
import { mailto } from '@/lib/messages';
import { firstNames, fullNames, type Answer, type Asked } from '@/phase2/lib/joining';
import { propertyOf } from '@/lib/properties';
import { slugOf } from '@/lib/site';
import { store } from '@/lib/store';
import { homeName, joining } from '@/phase2/store/joining';
import type { Application } from '@/lib/types';
import { Pill, Sure, day, type Answered, type ViewProps } from '@/components/admin/shared';

const WANTS: Record<Application['wants'], string> = { rent: 'List a home', community: 'Join the community', both: 'List a home and join the community' };
type Act = Pick<ViewProps, 'act' | 'answered' | 'open'>;

/** Owners who applied, and short notes from the owners' page. For us only. Shows nothing until there is one. */
export function Applications({ act, answered, open: enter }: Act) {
  const [notes, setNotes] = useState<Application[]>([]), [asked, setAsked] = useState<Asked[]>([]), [old, setOld] = useState(false), [bad, setBad] = useState(false);
  const load = useCallback(async () => { try { const [n, a] = await Promise.all([store.applications(), joining.list()]); setNotes(n.filter(a => !a.status || a.status === 'note')); setAsked(a); setBad(false); } catch { setBad(true); } }, []);
  useEffect(() => { load(); }, [load]);
  const open = asked.filter(a => a.status === 'sent' || a.status === 'more'), done = asked.filter(a => a.status === 'approved' || a.status === 'declined');
  return <>
    {bad && <p className="err" role="alert">Applications did not load. <button className="link" onClick={load}>Try again</button></p>}
    {!!open.length && <><h2 id="applications">Owners who applied</h2>{open.map(a => <Ask key={a.id} a={a} {...{ act, load, answered }} open={enter} />)}</>}
    {!!notes.length && <><h2 id={open.length ? undefined : 'applications'}>Notes from owners</h2>{notes.map(a => <article className="card" key={a.id}>
      <h3>{a.name}</h3><p>{WANTS[a.wants]}{a.place && `, ${a.place}`}</p>{a.note && <p>“{a.note}”</p>}
      {a.invited_by && <p>Invited by {a.invited_by}</p>}
      <p className="small">Written on {day(a.created_at)}</p>
      <div className="acts" style={{ marginTop: 12 }}><a className="btn" href={mailto(a.email, 'Your home in Cabo', `Hi ${a.name.split(' ')[0]},\n\n`)}>Email them</a><Sure label="Remove" say={`Remove ${a.name}`} ask="Remove their details?" yes="Remove" go={async () => { await act(() => store.clearApplication(a.id), 'Removed'); await load(); }} /></div>
    </article>)}</>}
    {!!done.length && <><button className="link" aria-expanded={old} onClick={() => setOld(!old)}>{old ? 'Hide' : 'Show'} {done.length} answered {done.length === 1 ? 'application' : 'applications'}</button>
      {old && done.map(a => <article className="card" key={a.id}><h3>{fullNames(a)}</h3><p>{a.status === 'approved' ? 'Approved' : 'Declined'}{a.decided_at && ` on ${day(a.decided_at)}`}{a.decided_by && ` by ${a.decided_by}`}</p><p className="small">{propertyOf(a.property)?.full ?? a.property}, unit {a.unit}<br />{a.email}</p>{a.reply && <p>“{a.reply}”</p>}{a.seen_at && <p className="small">Documents seen by {a.seen_by} on {day(a.seen_at)}, then deleted.</p>}</article>)}</>}
  </>;
}

function Ask({ a, act, load, answered }: Act & { a: Asked; load(): Promise<void> }) {
  const [what, setWhat] = useState<Answer['what']>(), [note, setNote] = useState(''), [name, setName] = useState(homeName(a)), [busy, setBusy] = useState(false), [told, setTold] = useState(''), start = useRef<HTMLButtonElement>(null), cancel = () => { setWhat(undefined); requestAnimationFrame(() => start.current?.focus()); };
  const place = propertyOf(a.property), waiting = a.status === 'more';
  const send = async (e: FormEvent) => {
    e.preventDefault(); if (!what) return; setBusy(true);
    let out: Awaited<ReturnType<typeof joining.decide>> | undefined;
    const ok = await act(async () => { out = await joining.decide(a.id, { what, note: note.trim(), name: name.trim(), slug: slugOf(name) || 'home' }); });
    setBusy(false);
    if (ok && out) { answered({ what, names: firstNames(a), email: a.email, stays: a.wants === 'community', ...out }); setWhat(undefined); setNote(''); await load(); }
  };
  return <article className="card">
    <div className="hd"><h3>{fullNames(a)}</h3><Pill kind={waiting ? '' : 'warm'}>{waiting ? 'Waiting for them' : 'Waiting for you'}</Pill></div>
    <p>{place?.full ?? a.property}, unit {a.unit}</p><p>{a.wants && WANTS[a.wants]}</p>{a.note && <p>“{a.note}”</p>}{a.invited_by && <p>Invited by {a.invited_by}</p>}
    <p className="small">{a.email}{a.sent_at && `. Sent on ${day(a.sent_at)}`}</p>
    {waiting && <p className="small">You asked: “{a.reply}”</p>}{told && <p className="small" role="status">{told}</p>}
    <div className="acts" style={{ margin: '12px 0' }}>{a.proofs.map(p => <button key={p.id} className="ghost" onClick={async () => { let m: string | void; await act(async () => { m = await joining.open(p); if (m) setTold(m); }); await load(); }}>Open {p.name}</button>)}</div>
    <p className="small">{a.seen_at ? `Opened by ${a.seen_by} on ${day(a.seen_at)}. ` : 'Not opened yet. Check the name and unit before you approve. '}The documents are deleted when you approve or decline.</p>
    {!what ? <div className="acts" style={{ marginTop: 12 }}><button disabled={waiting || !a.seen_at} onClick={() => setWhat('approve')}>Approve</button><button ref={start} className="ghost" onClick={() => setWhat('more')}>Ask for something more</button><button className="link" onClick={() => setWhat('decline')}>Decline</button></div>
      : <form className="stack" style={{ marginTop: 14 }} onSubmit={send}>
        {what === 'approve' && <><p>{firstNames(a)} will become the main owner of a private draft home. This opens the admin and the community to them. Guests see nothing until you make the home live.</p>{!!a.credit && <p><b>Approving promises {a.credit_name ? `${usd(Number(a.credit))} in credit for bringing in ${a.credit_name}` : `${usd(Number(a.credit))} in credit`}</b>{a.invited_by && `, to ${a.invited_by}`}. They earn it when this home’s first stay is paid out.</p>}
          <label>Name for the home<input required maxLength={60} pattern=".*\S.*" value={name} onChange={e => setName(e.target.value)} /></label></>}
        <label>{what === 'more' ? 'What do you need? They will read this.' : 'A note to them (optional)'}<textarea autoFocus rows={3} maxLength={1000} required={what === 'more'} value={note} onChange={e => setNote(e.target.value)} /></label>
        {what === 'decline' && <p className="small">They will read: “Thank you for telling us about your home. We are not able to welcome it at the moment.” Your note follows it. This cannot be undone.</p>}
        <div className="acts"><button disabled={busy}>{busy ? 'One moment…' : { approve: 'Approve and welcome them', more: 'Ask them', decline: 'Decline' }[what]}</button><button type="button" className="ghost" onClick={cancel}>Cancel</button></div>
      </form>}
  </article>;
}

/** What just happened to an application, kept on screen until it is closed. */
export function Next({ x, open, close }: { x: Answered; close(): void } & Pick<ViewProps, 'open'>) {
  const say = { approve: ['are in', x.stays ? 'They came for the community, so there is nothing to set up. If they decide to rent later, they can say so on Today.' : 'Next, set our fee, look over their photos and rates with them, and make the home live when it is ready.'], more: ['have your question', 'They can add to their application now. It comes back here when they send it.'], decline: ['have your answer', 'Their documents are deleted.'] }[x.what];
  const top = useRef<HTMLElement>(null);
  useEffect(() => { top.current?.focus({ preventScroll: true }); top.current?.scrollIntoView({ block: 'center' }); }, []);
  return <article className="card open" role="status" ref={top} tabIndex={-1}><div><h3>{x.names} {/ (and|&) /.test(x.names) ? say[0] : say[0].replace('are', 'is').replace('have', 'has')}</h3><p>{say[1]}</p>{!x.told && <p><b>No email was sent.</b> Their page shows your answer, but they will not know to look, so write to them yourself.</p>}</div>
    <div className="acts">{x.home && <button onClick={() => { close(); open(x.home!, 'Setup'); }}>Open their home</button>}{!x.told && <a className="btn ghost" href={mailto(x.email, 'Your application', `Hi ${x.names},\n\n${{ approve: 'Welcome. Your home is confirmed, and you can come in here:', more: 'Thank you for your application. We need one more thing from you:', decline: 'Thank you for telling us about your home. There is an answer for you here:' }[x.what]}\n${location.origin}/join\n\n`)}>Email them</a>}<button className="link" onClick={close}>Close</button></div></article>;
}

/** Says that an owner is waiting for an answer, wherever a Superadmin is in the admin. */
export function Waiting({ go }: { go(): void }) {
  const [n, setN] = useState(0), [notes, setNotes] = useState(0);
  useEffect(() => { joining.list().then(l => setN(l.filter(a => a.status === 'sent').length), () => {}); store.applications().then(l => setNotes(l.filter(a => !a.status || a.status === 'note').length), () => {}); }, []);
  if (!n && !notes) return null;
  return <div className="todo" style={{ marginTop: 20 }}>
    {n > 0 && <button className="need" onClick={go}><Pill kind="warm">New owner</Pill><span>{n === 1 ? 'An owner has applied to join' : `${n} owners have applied to join`}</span><span className="small">Read and answer</span></button>}
    {notes > 0 && <button className="need" onClick={go}><Pill kind="warm">Note</Pill><span>{notes === 1 ? 'An owner wrote to us' : `${notes} owners wrote to us`}</span><span className="small">Read and answer</span></button>}
  </div>;
}
