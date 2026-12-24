'use client';
import { OPEN } from '@/lib/phase';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { errorText } from '@/lib/format';
import { store } from '@/lib/store';
import type { Check } from '@/lib/types';
import { More, Sure, day, type ViewProps } from './shared';

const MOST = 8, KEPT = `Photos are private to the owners${OPEN ? ' and our team' : ''}. We delete them after 90 days, or once a problem has been dealt with if that takes longer.`;
interface Shot { file: File; src: string }

/** Photos and a note that show how the home is. `send` answers false when it did not work and has said so itself. */
export function SendCheck({ homes, send, intro, done }: { homes: { id: string; name: string }[]; send(f: () => Promise<void>): Promise<boolean>; intro: string; done?(): void }) {
  const [shots, setShots] = useState<Shot[]>([]), [home, setHome] = useState(homes[0].id), [note, setNote] = useState(''), [wrong, setWrong] = useState(false), [busy, setBusy] = useState(''), [error, setError] = useState('');
  const all = useRef<Shot[]>([]); all.current = shots;
  useEffect(() => () => { for (const s of all.current) URL.revokeObjectURL(s.src); }, []);
  const add = (files: File[]) => {
    const room = MOST - shots.length; setError(files.length > room ? `Up to ${MOST} photos at a time, so some were left out.` : '');
    setShots([...shots, ...files.slice(0, room).map(file => ({ file, src: URL.createObjectURL(file) }))]);
  };
  const drop = (s: Shot) => { URL.revokeObjectURL(s.src); setShots(l => l.filter(x => x !== s)); };
  const go = async (e: FormEvent) => {
    e.preventDefault(); setError('');
    if (wrong && !note.trim()) { setError('Please say what is wrong.'); return; }
    if (!shots.length && !note.trim()) { setError('Please add a photo or a note first.'); return; }
    const n = shots.length; setBusy(n ? `Sending photo 1 of ${n}…` : 'Sending…');
    try {
      if (await send(() => store.sendCheck(home, { files: shots.map(s => s.file), note, wrong }, sent => setBusy(sent < n ? `Sending photo ${sent + 1} of ${n}…` : 'Nearly done…')))) {
        for (const s of shots) URL.revokeObjectURL(s.src);
        setShots([]); setNote(''); setWrong(false); done?.();
      }
    } catch (x) { setError(`${errorText(x)} Nothing you added is lost.`); }
    setBusy('');
  };
  return <form className="stack check" onSubmit={go}>
    <p>{intro}</p>
    {homes.length > 1 && <label>Which home<select value={home} disabled={!!busy} onChange={e => setHome(e.target.value)}>{homes.map(h => <option key={h.id} value={h.id}>{h.name}</option>)}</select></label>}
    {shots.length > 0 && <ul className="snaps">{shots.map((s, i) => <li key={s.src}><img src={s.src} alt={`Photo ${i + 1}, not sent yet`} onError={() => { drop(s); setError('One photo could not be opened, so it was left out. Try taking it again.'); }} /><button type="button" className="link" disabled={!!busy} aria-label={`Remove photo ${i + 1}`} onClick={() => drop(s)}>Remove</button></li>)}</ul>}
    {shots.length < MOST && <label className={`btn file ${shots.length ? 'ghost' : ''} ${busy ? 'off' : ''}`}>{shots.length ? 'Add more photos' : 'Take or choose photos'}<input type="file" accept="image/*" multiple disabled={!!busy} onChange={e => { const l = [...e.target.files ?? []]; e.target.value = ''; if (l.length) add(l); }} /></label>}
    <label>Anything to add?<textarea rows={3} maxLength={1000} value={note} disabled={!!busy} placeholder="For example: all fine, plants watered" onChange={e => setNote(e.target.value)} /></label>
    <label className={`sw tick ${wrong ? 'warn' : ''}`}><input type="checkbox" checked={wrong} disabled={!!busy} onChange={e => setWrong(e.target.checked)} /><b>Something is wrong</b></label>
    <p className="err" role="alert">{error}</p>
    <div className="acts"><button disabled={!!busy}>{busy || 'Send'}</button></div><span className="vh" role="status">{busy}</span>
    <p className="small">{KEPT}</p>
  </form>;
}

/** One private photo, fetched as the signed-in person once it comes into view. */
function Photo({ id, alt, open }: { id: string; alt: string; open(src: string): void }) {
  const [src, setSrc] = useState(''), [bad, setBad] = useState(false), box = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    let url = '', gone = false;
    const free = () => { if (url.startsWith('blob:')) URL.revokeObjectURL(url); };
    const eye = new IntersectionObserver(l => { if (!l.some(x => x.isIntersecting)) return; eye.disconnect(); store.checkPhoto(id).then(u => { url = u; if (gone) free(); else setSrc(u); }, () => { if (!gone) setBad(true); }); }, { rootMargin: '200px' });
    eye.observe(box.current!);
    return () => { gone = true; eye.disconnect(); free(); };
  }, [id]);
  return <button ref={box} type="button" className="snap" disabled={!src} aria-label={`${alt}. Make it larger`} onClick={() => open(src)}>{src ? <img src={src} alt="" /> : <span className="small">{bad ? 'Did not open' : 'Loading…'}</span>}</button>;
}

function Photos({ c }: { c: Check }) {
  const [big, setBig] = useState<{ src: string; alt: string }>(), box = useRef<HTMLDialogElement>(null), n = c.photos.length;
  useEffect(() => { if (big) box.current?.showModal(); }, [big]);
  if (!n) return null;
  return <><ul className="snaps">{c.photos.map((id, i) => { const alt = `Photo ${i + 1} of ${n} from ${day(c.at)}`; return <li key={id}><Photo id={id} alt={alt} open={src => setBig({ src, alt })} /></li>; })}</ul>
    {big && <dialog ref={box} className="big" aria-label={big.alt} onClose={() => setBig(undefined)} onClick={() => box.current?.close()}><img src={big.src} alt={big.alt} /><button type="button" autoFocus>Close</button></dialog>}</>;
}

/** What one person sent, in their words. */
const Seen = ({ c, name }: { c: Check; name?: string }) => <div className="stack"><p>{c.note && <>“{c.note}”<br /></>}<span className="small">{name && `${name}, `}{c.me ? 'you' : c.by}, {day(c.at)}{c.wrong && c.settled ? '. Dealt with' : ''}</span></p><Photos c={c} /></div>;

/** On a helper's own page. */
export function HelperCheck({ homes }: { homes: { id: string; name: string }[] }) {
  const [list, setList] = useState<Check[]>([]), [sent, setSent] = useState(false), load = useCallback(() => store.myChecks().then(setList, () => {}), []);
  useEffect(() => { load(); }, [load]);
  return <><h2>Show the owner how it looks</h2>
    <div className="card">{sent ? <div className="stack" role="status"><p><b>Sent. Thank you.</b> The owner can see it now.</p><div className="acts"><button className="ghost" onClick={() => setSent(false)}>Send something else</button></div></div>
      : <SendCheck homes={homes} intro="A few photos after a stay, or any time you visit. It helps owners who are far away." send={async f => { await f(); return true; }} done={() => { setSent(true); load(); }} />}</div>
    {list.length > 0 && <More title="What you sent lately" hint={`${list.length} in the last 30 days`}>{list.map(c => <div className="sentc" key={c.id}><Seen c={c} name={homes.length > 1 ? homes.find(h => h.id === c.home)?.name : undefined} />{c.wrong && !c.settled && <p className="small">You said something is wrong. The owner has not marked it as dealt with yet.</p>}<Sure label="Take it back" ask="The owner will no longer see it." yes="Take it back" go={async () => { try { await store.dropCheck(c.id); } finally { await load(); } }} /></div>)}</More>}</>;
}

/** Everything sent about one home, and whether anyone helps there. Read again whenever the page reloads. */
export function useChecks({ home, bookings }: Pick<ViewProps, 'home' | 'bookings'>) {
  const [list, setList] = useState<Check[]>([]), [helped, setHelped] = useState(false);
  useEffect(() => { let on = true; store.checks(home.id).then(l => on && setList(l), () => {}); store.helpers(home.id).then(l => on && setHelped(l.length > 0), () => {}); return () => { on = false; }; }, [home.id, bookings]);
  const open = list.filter(c => c.wrong && !c.settled);
  return { open, rest: list.filter(c => !open.includes(c)), helped };
}
type Checks = ReturnType<typeof useChecks>;

/** Something is wrong at the home, so it stays in sight until an owner has dealt with it. */
export const Wrong = ({ checks, act }: { checks: Checks } & ViewProps) => <>{checks.open.map(c => <article className="card stack" key={c.id}><b>Something at the home needs a look</b><Seen c={c} />
  <div className="acts"><button onClick={() => act(() => store.settleCheck(c.id, true), 'Marked as dealt with', () => store.settleCheck(c.id, false))}>Dealt with</button></div></article>)}</>;

/** The last look at the home, and a way to add one. Quiet until someone helps here or something was sent. */
export function LastCheck({ checks, act, home, mine }: { checks: Checks } & ViewProps) {
  const [adding, setAdding] = useState(false), [last, ...older] = checks.rest;
  if (!last && !checks.helped && !checks.open.length) return null;
  const drop = (c: Check) => <Sure label="Delete" say={`Delete what was sent on ${day(c.at)}`} ask="Delete these for good?" yes="Delete" go={() => act(() => store.dropCheck(c.id), 'Deleted')} />;
  return <More title="How the home looks" hint={last ? `Last checked ${day(last.at)}` : `No photos yet. ${mine ? 'Your' : 'The'} cleaner can send some from their page`}>
    {last && <div className="sentc"><Seen c={last} />{drop(last)}</div>}
    {older.length > 0 && <details className="fold"><summary>Earlier ones ({older.length})</summary>{older.map(c => <div className="sentc" key={c.id}><Seen c={c} />{drop(c)}</div>)}</details>}
    {adding ? <SendCheck homes={[{ id: home.id, name: '' }]} intro="Add photos or a note, so you can look back at them." send={f => act(f, 'Saved')} done={() => setAdding(false)} /> : <><p className="small">{KEPT}</p><div className="acts"><button className="ghost" onClick={() => setAdding(true)}>Add photos myself</button></div></>}
  </More>;
}
