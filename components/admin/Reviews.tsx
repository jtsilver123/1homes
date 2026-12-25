import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { fmt } from '@/lib/format';
import { store } from '@/lib/store';
import type { Review } from '@/lib/types';
import { More, Pill, Sure, day, type ViewProps } from './shared';

type Props = Pick<ViewProps, 'home' | 'me' | 'act' | 'bookings'>;

/** What guests said about this home. Owners answer; only we can take one down. */
export function Reviews({ home, me, act, bookings }: Props) {
  const [list, setList] = useState<Review[]>([]), load = useCallback(() => store.reviews(home.id).then(setList, () => {}), [home.id]);
  useEffect(() => { load(); }, [load, bookings]);
  const go = async (f: () => Promise<unknown>, done: string) => { const ok = await act(f, done); await load(); return ok; };
  if (!list.length) return null;
  const up = list.filter(r => !r.removed_at), flagged = me.team ? up.filter(r => r.reported_at) : [];
  return <>
    {flagged.length > 0 && <><h2>Reported reviews</h2>{flagged.map(r => <div className="card rv" key={r.id}><One r={r} /><p><b>The owner says:</b> {r.reported_why}</p><Judge r={r} go={go} /></div>)}</>}
    <More title="What guests said" hint={up.length ? `${up.length} ${up.length === 1 ? 'review is' : 'reviews are'} on your page` : 'Nothing is on your page now'}>
      <p className="small">Only guests who booked here and stayed can write one. Guests trust reviews because owners cannot change or remove them. {me.team ? 'You can answer each one. Take one down only if it breaks the rules.' : 'You can answer each one, and report one that breaks the rules.'}</p>
      {list.map(r => <div className="rv" key={r.id}><One r={r} />{r.removed_at ? <p className="small">Our team took this down: {r.removed_why}</p> : <Answer r={r} go={go} team={me.team} />}</div>)}
    </More></>;
}

type Go = (f: () => Promise<unknown>, done: string) => Promise<boolean>;
const One = ({ r }: { r: Review }) => <><p className="said">{r.words}</p><p className="small">{r.first}, {fmt(r.stayed, { month: 'long', year: 'numeric' })}. Written {day(r.created_at)}.</p></>;

function Answer({ r, go, team }: { r: Review; go: Go; team: boolean }) {
  const [open, setOpen] = useState<'reply' | 'report' | 'down'>(), [busy, setBusy] = useState(false);
  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const text = String(new FormData(e.currentTarget).get('text')).trim(); setBusy(true);
    if (await go(() => open === 'reply' ? store.replyReview(r.id, text) : store.reportReview(r.id, text), open === 'reply' ? text ? 'Your answer is on your page' : 'Your answer is gone' : 'Reported. Our team will look at it.')) setOpen(undefined);
    setBusy(false);
  };
  return <>
    {r.reply && open !== 'reply' && <p className="mine"><b>Your answer</b><br />{r.reply}</p>}
    {r.reported_at && !team && <p className="small"><Pill kind="warm">Reported</Pill> Our team will look at it. It stays on your page until then.</p>}
    {open === 'down' ? <Judge r={r} go={go} close={() => setOpen(undefined)} />
      : open ? <form onSubmit={send}>
        <label>{open === 'reply' ? 'Your answer. Everyone can read it.' : 'What is wrong with it?'}<textarea name="text" rows={3} autoFocus required={open === 'report' || !r.reply} maxLength={open === 'reply' ? 1000 : 300} defaultValue={open === 'reply' ? r.reply : ''} /></label>
        {open === 'report' && <p className="small">We take one down only if it is false, abusive or shares private details. An unkind opinion stays.</p>}
        <div className="acts"><button disabled={busy}>{busy ? 'One moment…' : open === 'reply' ? 'Save answer' : 'Report it'}</button><button type="button" className="ghost" onClick={() => setOpen(undefined)}>Cancel</button></div>
      </form>
      : <div className="acts"><button className="ghost" onClick={() => setOpen('reply')}>{r.reply ? 'Change your answer' : 'Answer'}</button>{team ? !r.reported_at && <button className="link" onClick={() => setOpen('down')}>Take down</button> : !r.reported_at && <button className="link" onClick={() => setOpen('report')}>Report to our team</button>}</div>}
  </>;
}

/** Ours: keep it, or take it down and say which rule it breaks. */
function Judge({ r, go, close }: { r: Review; go: Go; close?(): void }) {
  const [why, setWhy] = useState('');
  return <div className="judge"><label>If you take it down, say which rule it breaks. The owner and the guest will read this.<textarea rows={2} maxLength={300} value={why} onChange={e => setWhy(e.target.value)} /></label>
    <div className="acts">{r.reported_at ? <button className="ghost" onClick={() => go(() => store.judgeReview(r.id, false), 'Kept. The report is closed.')}>Keep it</button> : <button className="ghost" onClick={close}>Cancel</button>}
      {why.trim() ? <Sure label="Take it down" look="" ask="Take this review down?" yes="Yes, take it down" no="Not yet" go={() => go(() => store.judgeReview(r.id, true, why), 'Taken down')} /> : <button disabled>Take it down</button>}</div></div>;
}
