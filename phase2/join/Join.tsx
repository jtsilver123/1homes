'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { SignInForm, signInProblem } from '@/components/admin/SignIn';
import { Demo, Look } from '@/components/guest/Frame';
import { errorText } from '@/lib/format';
import { MAX_PROOFS, firstNames, fullNames, type JoinInput, type Joined, type Joining, type Wants } from '@/phase2/lib/joining';
import { PROPERTIES, propertyOf } from '@/lib/properties';
import { RULE } from '@/lib/rules';
import { BRAND } from '@/lib/site';
import { invitation, joining } from '@/phase2/store/joining';
import type { OpenInvite } from '@/lib/types';
import { Door } from './Door';

const STEPS = ['you', 'home', 'wants', 'proof'] as const;
type Step = typeof STEPS[number];
type View = 'welcome' | 'signin' | Step | 'more' | 'sent' | 'declined' | 'approved';
/** How far the door stands open. */
const OPEN: Record<View, number> = { welcome: .05, signin: .1, you: .16, home: .24, wants: .32, proof: .4, more: .4, sent: .48, declined: .05, approved: 1 };
const WANTS: [Wants, string, string][] = [
  ['both', 'List my home and join the community', 'Guests book it here when you are away, and you meet the other owners.'],
  ['rent', 'List my home', 'Guests book it here when you are away.'],
  ['community', 'Join the community', 'Keep your home to yourself. It is never shown to guests.'],
];
const DOCS = ['The first page of your title deed, or of your bank trust (fideicomiso)', 'A property tax bill (predial)', 'A statement of building or HOA fees', 'A closing statement'];
const EMPTY: JoinInput = { name: '', partner: '', property: '', unit: '', wants: '', note: '' };
const inputOf = ({ name, partner, property, unit, wants, note }: JoinInput): JoinInput => ({ name, partner, property, unit, wants, note });
const size = (n: number) => n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} KB` : `${(n / 1e6).toFixed(1)} MB`;
/** `/join?wants=community` (or rent, or both) chooses that answer for them. Kept in this browser, because signing in leaves the page. */
const hinted = (): Wants | '' => {
  const ok = (x: string | null) => WANTS.find(w => w[0] === x)?.[0] ?? '', now = ok(new URLSearchParams(location.search).get('wants'));
  try { if (now) localStorage.setItem('join-wants', now); return now || ok(localStorage.getItem('join-wants')); } catch { return now; }
};
/** Where to pick up again: the first thing still missing. */
const viewOf = (a: Joining | null): View => !a ? 'you' : a.status !== 'draft' ? a.status : !a.property || !a.unit ? 'home' : !a.wants ? 'wants' : 'proof';

/** How an owner joins. The database decides what they may see and change; this only asks. */
export function Join() {
  const [me, setMe] = useState<Joined | null>(), [view, setView] = useState<View>('welcome'), [f, setF] = useState(EMPTY), [two, setTwo] = useState(false), [answer, setAnswer] = useState(''), [guest, setGuest] = useState<OpenInvite | null>(null);
  const [problem, setProblem] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(''), [back, setBack] = useState(false), [agreed, setAgreed] = useState(false), [tick, setTick] = useState(false), top = useRef<HTMLDivElement>(null), moved = useRef(false);
  const a = me?.application ?? null;

  const load = useCallback(async () => {
    const x = await joining.load();
    if (x?.owner && (x.application?.status !== 'approved' || x.application.greeted)) { location.replace('/admin'); return; }
    setMe(x); if (x) joining.agreed().then(setAgreed, () => {});
    if (x?.application) { setF({ ...inputOf(x.application), wants: x.application.wants || hinted() }); setTwo(!!x.application.partner); }
    return x;
  }, []);
  const start = useCallback(async () => {
    setProblem('');
    try {
      const x = await load(); if (x === undefined) return;
      setBack(x?.application?.status === 'draft');
      setView(x ? viewOf(x.application) : 'welcome');
    } catch (e) { setProblem(errorText(e)); }
  }, [load]);
  useEffect(() => { hinted(); const p = signInProblem(); invitation().then(setGuest, () => {}); start().then(() => { if (p) { setError(p); setView('signin'); } }); }, [start]);
  // While they wait, an answer appears when they return to this tab.
  useEffect(() => {
    if (view !== 'sent') return;
    const again = () => { if (!document.hidden) load().then(x => { if (x) setView(viewOf(x.application)); }, () => {}); };
    document.addEventListener('visibilitychange', again);
    return () => document.removeEventListener('visibilitychange', again);
  }, [view, load]);
  const go = (v: View) => { moved.current = true; setError(''); setBack(false); setView(v); if (v !== view) history.pushState({ join: v }, ''); };
  // The browser's Back button goes back one step, not out of the page.
  useEffect(() => {
    const pop = (e: PopStateEvent) => { const v = e.state?.join as View | undefined; moved.current = true; setError(''); if (v && (STEPS as readonly string[]).includes(v) && (!a || a.status === 'draft' || a.status === 'more')) setView(v); else setView(me ? viewOf(a) : v === 'signin' ? v : 'welcome'); };
    addEventListener('popstate', pop); return () => removeEventListener('popstate', pop);
  }, [me, a]);
  useEffect(() => { if (moved.current) { scrollTo(0, 0); top.current?.querySelector<HTMLElement>('h1, h2')?.focus({ preventScroll: true }); } }, [view]);

  /** Runs one change, reloads what is stored, and says what went wrong if it did. */
  const run = async (what: string, work: () => Promise<unknown>, next?: View | ((x: Joined | null) => View)) => {
    setBusy(what); setError('');
    try { await work(); const x = await load(); if (what === 'file') setTimeout(() => document.querySelector('.j-foot')?.scrollIntoView({ block: 'nearest' }), 50); if (next && x !== undefined) go(typeof next === 'function' ? next(x) : next); } catch (e) { setError(errorText(e)); if (what === 'file') await load().catch(() => {}); } // some of several files may be in
    setBusy('');
  };
  const save = (next: View) => (e: FormEvent) => { e.preventDefault(); run('save', () => joining.save({ ...f, partner: two ? f.partner : '' }), next); };
  const signedIn = () => run('in', async () => {}, x => x ? viewOf(x.application) : 'signin');
  const field = (k: keyof JoinInput) => ({ value: f[k], onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }) });

  if (problem) return <Shell open={.05}><H1>That did not load</H1><p className="err" role="alert">{problem}</p><button onClick={start}>Try again</button></Shell>;
  if (me === undefined) return <Shell open={.05}><p className="g-vh" role="status">Loading</p></Shell>;

  const step = STEPS.indexOf(view as Step), names = fullNames({ name: f.name, partner: two ? f.partner : '' }), place = propertyOf(f.property), first = a ? firstNames(a) : '';
  const foot = (label: string, prev?: View, ok = true) => <div className="j-foot">{prev && <button type="button" className="ghost" onClick={() => go(prev)}>Back</button>}<button disabled={!!busy || !ok}>{busy === 'save' ? 'Saving…' : label}</button></div>;
  const withdraw = <Withdraw busy={!!busy} go={() => run('withdraw', async () => { await joining.withdraw(); setF(EMPTY); setTwo(false); }, 'welcome')} />;
  const files = <Files list={a?.proofs ?? []} busy={busy} error={error} add={list => run('file', async () => { for (const x of list) await joining.upload(x); })} drop={id => run('drop', () => joining.drop(id))} />;
  const rule = !agreed && <details className="j-rule" open><summary>One rule about guests</summary><p>{RULE}</p><label><input type="checkbox" checked={tick} onChange={e => setTick(e.target.checked)} />I have read this and I agree</label></details>;
  const ask = async () => { if (!agreed) { if (!tick) throw new Error('Please read the rule about guests and tick the box.'); await joining.agree(); } await joining.send(); };
  const said = a?.reply && <blockquote>{a.reply}</blockquote>;
  const enter = async (to: string) => { setBusy('enter'); await joining.greet().catch(() => {}); if (a?.home) try { localStorage.setItem('admin-home', a.home); } catch {} location.assign(to); };

  const body: Record<View, () => ReactNode> = {
    welcome: () => <>
      <p className="where">{guest ? 'By invitation' : 'For owners in Cabo'}</p>
      <H1>{guest ? `${guest.name}, you are invited` : 'A private place for owners'}</H1>
      {guest?.note && <blockquote>{guest.note}</blockquote>}
      <p className="j-lead">{guest ? `${guest.sender} would like you to join the owners here. ` : ''}Members own a home at {PROPERTIES.map(p => p.name).join(' or ')}. We check each owner before they join.</p>
      <ol className="j-what"><li>Tell us who you are, and which home is yours.</li><li>Show us one document with your name on it.</li><li>We read it ourselves, and write to you.</li></ol>
      <div className="j-foot"><button onClick={() => go(me ? viewOf(a) : 'signin')}>Begin</button></div>
      <p className="small">There is nothing to pay to join. Once you do, you can run your home here and meet the other owners. Guests can book your home if you want them to. Already a member? <Link href="/admin">Sign in</Link></p>
      <p className="small">{PROPERTIES.map(p => p.note).join(' ')}</p>
    </>,
    signin: () => <div className="j-in"><SignInForm problem={error} title="First, your email" hint="New here? This makes your account. No password needed. Your answers are saved to your account, so you can stop and come back." google={async () => { await joining.google(); if (joining.demo) await signedIn(); }} send={async e => { await joining.emailLink(e); if (joining.demo) await signedIn(); }} /></div>,
    you: () => <form onSubmit={save('home')}>
      <H1>Who are you?</H1>
      <Choice legend="Who owns the home" name="two" value={two ? '2' : '1'} set={v => setTwo(v === '2')} list={[['1', 'One person'], ['2', 'A couple']]} pair />
      <label>{two ? 'Your full name' : 'Full name'}<input autoComplete="name" maxLength={120} required pattern=".*\S.*" title="Your name" {...field('name')} /></label>
      {two && <label className="j-new">Your partner’s full name<input autoComplete="off" maxLength={120} required pattern=".*\S.*" title="Your partner’s name" {...field('partner')} /></label>}
      <p className="small">Use the name on the document you will show us. {two && 'Once you are in, you can give your partner their own sign-in.'}</p>
      {foot('Continue')}
    </form>,
    home: () => <form onSubmit={save('wants')}>
      <H1>Which home is yours?</H1>
      <Choice legend="Property" name="property" value={f.property} set={v => setF({ ...f, property: v })} list={PROPERTIES.map(p => [p.id, p.full])} />
      <label>Unit<input autoComplete="off" maxLength={20} required pattern=".*\S.*" title="Your unit" {...field('unit')} /></label>
      <p className="small">Your unit is private. We use it to match your document, and guests never see it.</p>
      {foot('Continue', 'you')}
    </form>,
    wants: () => <form onSubmit={save('proof')}>
      <H1>What would you like?</H1>
      <Choice legend="What would you like" name="wants" value={f.wants} set={v => setF({ ...f, wants: v as Wants })} list={WANTS} />
      <label>Anything you would like us to know? (optional)<textarea rows={3} maxLength={2000} {...field('note')} /></label>
      <p className="small">You can change your mind later. We look at each home with you before guests see it.</p>
      {foot('Continue', 'home')}
    </form>,
    proof: () => <>
      <H1>Show us it is yours</H1>
      <p className="j-lead">One document is enough. It should show {two ? 'at least one of your names' : 'your name'} and unit {f.unit}.</p>
      <Papers />{files}
      <dl className="j-sum">{([['Name', fullNames(a ?? f), 'you'], ['Home', `${place?.full ?? ''}, unit ${f.unit}`, 'home'], ['You would like to', WANTS.find(w => w[0] === f.wants)?.[1].replace(/^./, c => c.toLowerCase()).replace(' my ', ' your '), 'wants']] as [string, string, View][]).map(([k, v, at]) => <div key={k}><dt>{k}</dt><dd>{v}</dd><button className="g-link" aria-label={`Change: ${k}`} onClick={() => go(at)}>Change</button></div>)}</dl>{rule}
      <div className="j-foot"><button className="ghost" onClick={() => go('wants')}>Back</button><Send busy={busy} ready={!!a?.proofs.length && (agreed || tick)} go={() => run('send', ask, 'sent')} /></div>
    </>,
    more: () => <>
      <p className="where">Your application</p><H1>{first}, one more thing</H1>
      <p className="j-lead">We have read your application and need a little more:</p>{said}
      <label>Your answer<textarea rows={4} maxLength={1000} value={answer} onChange={e => setAnswer(e.target.value)} /></label>
      <p>If we asked for another document, add it here.</p>{files}{rule}
      <div className="j-foot"><button className="ghost" onClick={() => go('you')}>Change my details</button><Send busy={busy} ready={!!a?.proofs.length} go={() => run('send', async () => { if (answer.trim()) { await joining.save({ ...f, partner: two ? f.partner : '', note: `${f.note.slice(0, 900)}\n\nAnswer: ${answer.trim()}`.trim() }); setAnswer(''); } await ask(); }, 'sent')} /></div>
      {withdraw}
    </>,
    sent: () => <>
      <p className="where">Your application</p><H1>It is with us, {first}</H1>
      <p className="j-lead">We read each one ourselves. We will write to {me?.email} when we have an answer, and this page will show it too.</p>
      <ol className="j-track"><li className="on">Sent</li><li className={a?.seen ? 'on' : 'now'}>{a?.seen ? 'We have opened your document' : 'We have not opened your document yet'}</li><li className={a?.seen ? 'now' : ''}>Our answer</li></ol>
      {joining.demo && <p className="small">In this preview you can answer it yourself: <Link href="/admin">open the owner side</Link>, choose All homes, and find it under Owners who applied.</p>}
      <p className="small">Need to add or change something? <Link href="/owners#write">Write to us</Link></p>
      {withdraw}
    </>,
    declined: () => <>
      <p className="where">Your application</p><H1>Thank you, {first}</H1>
      <p className="j-lead">Thank you for telling us about your home. We are not able to welcome it at the moment.</p>{said}
      <p>We do not keep your documents. If something changes, <Link href="/owners#write">write to us</Link>.</p>
    </>,
    approved: () => <>
      <p className="where">{place?.full}</p><H1>Welcome, {first}</H1>
      <p className="j-lead">The door is open. You are one of the owners here now.</p>{said}
      <p>{a?.wants === 'community' ? 'Your home is yours alone. Guests do not see it.' : 'Your home is a private draft. We get it ready together, and guests see it only when you are happy with it.'}</p>
      <div className="j-foot">{(a?.wants === 'community' ? [['/admin#community', 'Meet the other owners'], ['/admin', 'Open your home']] : [['/admin', 'Set up your home'], ['/admin#community', 'Meet the other owners']]).map(([to, label], i) => <button key={to} className={i ? 'ghost' : ''} disabled={!!busy} onClick={() => enter(to)}>{label}</button>)}</div>
    </>,
  };

  return <Look at={place?.id}><Shell open={OPEN[view]} names={names} place={place?.name} email={me?.email} out={me ? () => run('out', async () => { await joining.out(); setF(EMPTY); setTwo(false); }, 'welcome') : undefined}>
    <div ref={top} className={`j-view j-${view}`} key={view}>
      {step >= 0 && <p className="where" aria-live="polite">{back && a ? `Welcome back, ${first}. ` : ''}Step {step + 1} of {STEPS.length}</p>}
      {body[view]()}
      {!['signin', 'proof', 'more'].includes(view) && <p className="err" role="alert">{error}</p>}
    </div>
  </Shell></Look>;
}

function Shell({ open, names, place, email, out, children }: { open: number; names?: string; place?: string; email?: string; out?(): void; children: ReactNode }) {
  return <><Demo /><div className="j-page">
    <header className="j-top"><Link href="/">{BRAND}</Link>{out && <span><span className="j-mail">{email}</span><button className="g-link" onClick={out}>Sign out</button></span>}</header>
    <div className="j-side"><Door open={open} /><p className={`j-plate ${names ? '' : 'none'}`} aria-hidden="true"><b>{names || '\u00a0'}</b><span>{place ?? '\u00a0'}</span></p></div>
    <main className="j-main">{children}</main>
  </div></>;
}
const H1 = ({ children }: { children: ReactNode }) => <h1 tabIndex={-1}>{children}</h1>;

function Choice({ legend, name, value, set, list, pair }: { legend: string; name: string; value: string; set(v: string): void; list: (readonly [string, string, string?])[]; pair?: boolean }) {
  return <fieldset className={`j-choice ${pair ? 'pair' : ''}`}><legend className="g-vh">{legend}</legend>{list.map(([id, label, about]) => <label key={id}><input type="radio" name={name} value={id} required checked={value === id} onChange={() => set(id)} /><span><b>{label}</b>{about && <small>{about}</small>}</span></label>)}</fieldset>;
}

const Papers = () => <div className="j-papers"><p>Any one of these works:</p><ul>{DOCS.map(d => <li key={d}>{d}</li>)}</ul>
  <p>Please cover account numbers and amounts first; we do not need them. Only you and our small team can open it. We delete it when we decide, or after 60 days if you do not finish, and keep only a note of who looked and when.</p></div>;

function Files({ list, busy, error, add, drop }: { error: string; list: Joining['proofs']; busy: string; add(f: File[]): void; drop(id: string): void }) {
  const [over, setOver] = useState(false), full = list.length >= MAX_PROOFS;
  return <div className="j-files">
    {!!list.length && <ul aria-label="Your documents">{list.map(p => <li key={p.id}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l4 4v14H6zM14 3v4h4M9 13l2 2 4-4" /></svg><span><b>{p.name}</b><small>{size(p.size)}</small></span><button className="g-link" aria-label={`Remove ${p.name}`} disabled={!!busy} onClick={() => drop(p.id)}>Remove</button></li>)}</ul>}
    {!full && <label className={`j-drop ${over ? 'over' : ''}`} onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); if (!busy) add([...e.dataTransfer.files]); }}>
      <input type="file" accept="application/pdf,image/jpeg,image/png" multiple disabled={!!busy} onChange={e => { const l = [...e.target.files ?? []]; e.target.value = ''; if (l.length) add(l); }} />
      <b role="status">{busy === 'file' ? 'Adding…' : list.length ? 'Add another' : 'Choose a file, or drop it here'}</b><small>PDF, JPEG or PNG, up to 10 MB each</small></label>}
    {error && <p className="err" role="alert">{error}</p>}
  </div>;
}
const Send = ({ busy, ready, go }: { busy: string; ready: boolean; go(): void }) => <button disabled={!!busy || !ready} onClick={go}>{busy === 'send' ? 'Sending…' : 'Send to us'}</button>;

function Withdraw({ busy, go }: { busy: boolean; go(): void }) {
  const [sure, setSure] = useState(false);
  return <p className="j-undo small">{sure ? <>This deletes your application and your documents. <button className="g-link" autoFocus disabled={busy} onClick={go}>Delete it</button> <button className="g-link" onClick={() => setSure(false)}>Keep it</button></> : <button className="g-link" onClick={() => setSure(true)}>Delete my application</button>}</p>;
}
