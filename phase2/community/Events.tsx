import { useEffect, useRef, useState, type FormEvent } from 'react';
import { clock, roomFor, type CaboEvent, type EventInput } from '@/phase2/lib/community';
import { fmt } from '@/lib/format';
import { add, today } from '@/lib/pricing';
import { community } from '@/phase2/store/community';
import { Sure } from '@/components/admin/shared';
import { Avatar, By, Icon, NeedsProfile, ReportForm, SeenAs, type ViewProps } from './parts';

export function Events(p: ViewProps) {
  const { club, go } = p, [adding, setAdding] = useState(false), may = !!club.profile && !club.profile.held;
  return <>
    <div className="mh"><h2>Coming up</h2>{may && !adding && <button className="ghost" onClick={() => setAdding(true)}>Plan something</button>}</div>
    {!may && <NeedsProfile club={club} go={go} to="host or join" />}
    {may && !club.profile?.open && <p className="small c-under"><SeenAs club={club} />That is also how you appear when you host or say you are going.</p>}
    {adding && <Edit act={p.act} close={() => setAdding(false)} />}
    {club.events.length ? <div className="c-evs">{club.events.map(e => <Event key={e.id} e={e} may={may} {...p} />)}</div> : !adding && <p className="empty">Nothing planned yet. A supper, a sail, a slow walk: anything counts.</p>}
  </>;
}

const list = (n: string[]) => n.length < 2 ? n.join('') : `${n.slice(0, -1).join(', ')} and ${n.at(-1)}`;

function Event({ e, may, team, act, club, target }: ViewProps & { e: CaboEvent; may: boolean }) {
  const [mode, setMode] = useState<'' | 'edit' | 'report'>(''), [busy, setBusy] = useState(false), card = useRef<HTMLElement>(null), hit = target?.id === e.id, day = e.starts.slice(0, 10), left = roomFor(e), full = left === 0;
  useEffect(() => { if (hit) card.current?.scrollIntoView({ block: 'center' }); }, [hit, target]);
  const answer = async (n: number, done?: string) => { setBusy(true); await act(() => community.rsvp(e.id, n), done); setBusy(false); };
  if (mode === 'edit') return <Edit e={e} act={act} close={() => setMode('')} />;
  const mine = club.profile?.id, names = [...e.coming ? ['You'] : [], ...e.going.filter(g => g.id !== mine).map(g => g.name)];
  return <article ref={card} className={`c-ev ${e.cancelled ? 'off' : ''} ${hit ? 'c-hit' : ''}`}>
    <time className="c-cal" dateTime={e.starts}><span>{fmt(day, { weekday: 'short' })}</span><b>{+day.slice(8)}</b><span>{fmt(day, { month: 'short' })}</span></time>
    <div>
      <h3>{e.title}</h3>
      <p className="c-meta">{day === today() ? 'Today' : fmt(day, { weekday: 'long', month: 'long', day: 'numeric' })}, {clock(e.starts)}{e.place && <><br />{e.place}</>}</p>
      {e.details && <p className="c-words">{e.details}</p>}
      <div className="c-host"><Avatar who={e.host} size={32} /><span>{e.me ? 'You are hosting' : e.mine ? <><b>{e.by || 'Your partner'}</b> is hosting for you both</> : <>Hosted by <By who={e.host ?? { name: 'a member', kind: 'person' }} by={e.by} /></>}</span></div>
      {e.cancelled ? <p className="c-gone-t">Cancelled</p> : <>
        <p className="small">{names.length ? `${list(names)} ${names.length === 1 && !e.coming && e.going[0].kind === 'person' ? 'is' : 'are'} going. ` : e.count ? '' : 'No answers yet. '}{e.most !== null && (full && !e.coming ? 'It is full.' : `${e.most - e.count} of ${e.most} places left.`)}</p>
        {!e.mine && may && <div className="acts c-rsvp">{e.coming ? <>
          <span className="c-done"><Icon name="tick" />You are going</span>
          <span className="c-step" role="group" aria-label="How many of you"><button className="ghost" aria-label="One fewer" disabled={busy || e.coming < 2} onClick={() => answer(e.coming - 1)}>−</button><span aria-live="polite">{e.coming === 1 ? '1 person' : `${e.coming} people`}</span><button className="ghost" aria-label="One more" disabled={busy || e.coming >= Math.min(10, left ?? 10)} onClick={() => answer(e.coming + 1)}>+</button></span>
          <button className="link" disabled={busy} onClick={() => answer(0, 'Thanks for letting them know.')}>I can’t make it</button>
        </> : <button disabled={busy || full} onClick={() => answer(club.profile?.kind === 'couple' && (left ?? 2) > 1 ? 2 : 1, 'Lovely. They know you are coming.')}>{full ? 'Full' : 'I’ll be there'}</button>}</div>}
      </>}
      {mode === 'report' ? <ReportForm what={{ event: e.id }} act={act} close={() => setMode('')} /> : <div className="acts c-minor">
        {(e.mine || team) && !e.cancelled && <><button className="link" onClick={() => setMode('edit')}>Change</button><Sure label="Cancel event" ask="People going will see it is off." yes="Cancel it" go={() => act(() => community.cancelEvent(e.id), 'Cancelled')} /></>}
        {team && <Sure label="Remove" ask="Take it off the page?" yes="Remove" go={() => act(() => community.removeEvent(e.id), 'Removed')} />}
        {!e.mine && <button className="link" onClick={() => setMode('report')}>Report</button>}
      </div>}
    </div>
  </article>;
}

function Edit({ e, act, close }: { e?: CaboEvent; close(): void } & Pick<ViewProps, 'act'>) {
  const [busy, setBusy] = useState(false), now = today();
  const save = async (x: FormEvent<HTMLFormElement>) => {
    x.preventDefault(); const d = new FormData(x.currentTarget), g = (k: string) => String(d.get(k) ?? '').trim();
    const n: EventInput = { title: g('title'), starts: `${g('date')}T${g('time')}`, place: g('place'), details: g('details'), most: g('most') ? +g('most') : null };
    setBusy(true); if (await act(() => community.saveEvent(e?.id ?? null, n), e ? 'Saved' : 'Added. Any owner here can see it now.')) close(); else setBusy(false);
  };
  return <form className="c-panel c-ev-edit" onSubmit={save}><h3>{e ? 'Change event' : 'Plan something'}</h3>
    <label>What<input name="title" required maxLength={100} pattern=".*\S.*" placeholder="Sunset supper" defaultValue={e?.title} autoFocus /></label>
    <div className="c-pair"><label>Day<input name="date" type="date" required min={now} max={add(now, 364)} defaultValue={e?.starts.slice(0, 10)} /></label><label>Time in Cabo<input name="time" type="time" required defaultValue={e?.starts.slice(11, 16) ?? '18:00'} /></label></div>
    <label>Where<input name="place" maxLength={120} defaultValue={e?.place} /></label>
    <label>Details<textarea name="details" rows={3} maxLength={1000} defaultValue={e?.details} /></label>
    <label className="c-short">Most guests, if there is a limit<input name="most" type="number" inputMode="numeric" min={1} max={500} defaultValue={e?.most ?? ''} /></label>
    <p className="small"><Icon name="eye" />Any owner here can see this, and who is going. Guests do not.</p>
    <div className="acts"><button disabled={busy}>{busy ? 'Saving…' : e ? 'Save' : 'Add event'}</button><button type="button" className="ghost" onClick={close}>Close</button></div>
  </form>;
}
