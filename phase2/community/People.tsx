import { useState, type FormEvent } from 'react';
import { firstOf, hereNow, shared, until, type Audience, type Visit } from '@/phase2/lib/community';
import { errorText, fmt } from '@/lib/format';
import { add, nights, today } from '@/lib/pricing';
import { store } from '@/lib/store';
import { community } from '@/phase2/store/community';
import type { HomeRow } from '@/lib/types';
import { Sure } from '@/components/admin/shared';
import { Avatar, Icon, Seen, type ViewProps } from './parts';

const TO = ['me', 'friends', 'owners'] as const;

export function People(p: ViewProps & { homes: HomeRow[] }) {
  const { club } = p, now = today(), me = club.profile?.id;
  const stays = club.visits.flatMap(v => v.who && v.shared ? [{ v, c: v.who }] : []);
  const here = stays.filter(s => hereNow(s.v, now)), coming = stays.filter(s => s.v.arrive > now), mine = club.visits.filter(v => !!me && v.profile === me);
  /** "Your stays overlap by 3 days." Only the reader is told, and their own dates may be private. */
  const both = (v: Visit) => me && v.profile === me ? 0 : Math.max(0, ...mine.map(m => shared({ ...m, arrive: m.arrive < now ? now : m.arrive }, v)));
  const overlap = (v: Visit) => { const n = both(v); return n > 0 && <span className="c-overlap">Your stays overlap by {n === 1 ? 'a day' : `${n} days`}</span>; };
  return <>
    <div className="c-cols">
      <div>
        <h2>In Cabo now</h2>
        {here.length ? <ul className="c-here">{here.map(({ v, c }) => <li key={v.id}><Avatar who={c} size={72} /><div><b>{me && c.id === me ? 'You' : c.name}</b><span className="small">{v.leave === now ? 'Leaving today' : `Here until ${fmt(v.leave)}`}</span>{overlap(v)}</div></li>)}</ul>
          : <p className="empty">Nobody has shared dates for today.</p>}
        <h2>Coming soon</h2>
        {coming.length ? <ul className="c-coming">{coming.map(({ v, c }) => <li key={v.id}><Avatar who={c} /><div><b>{me && c.id === me ? 'You' : c.name}</b><span className="small">{fmt(v.arrive)} to {fmt(v.leave)}</span>{overlap(v)}</div><span className="small when">{until(v.arrive, now)}</span></li>)}</ul>
          : <p className="empty">No shared dates ahead yet.</p>}
      </div>
      <Dates {...p} mine={mine} />
    </div>
  </>;
}

function Dates({ club, act, go, homes, mine, say }: ViewProps & { homes: HomeRow[]; mine: Visit[] }) {
  const now = today(), [arrive, setArrive] = useState(''), [leave, setLeave] = useState(''), [to, setTo] = useState<Audience>('me'), [busy, setBusy] = useState(false), [offer, setOffer] = useState<{ arrive: string; leave: string; done: string[] }>();
  const own = homes.filter(h => club.homes.some(x => x.id === h.id)), me = club.profile;
  const told = (t: Audience) => t === 'me' ? 'Only you can see these dates.' : me?.held ? 'Nobody sees these while your profile is paused.' : t === 'friends' ? 'Your friends can see these dates.' : me?.open ? 'Any owner here can see these dates.' : `Any owner here can see these dates, with only “${me ? firstOf(me) : ''}” unless you are friends.`;
  const save = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    if (await act(() => community.addVisit({ arrive, leave, to }), `Added. ${told(to)}`)) { if (own.length) setOffer({ arrive, leave, done: [] }); setArrive(''); setLeave(''); setTo('me'); }
    setBusy(false);
  };
  const block = async (h: HomeRow) => {
    if (!offer) return; setBusy(true);
    try { await store.insert({ home: h.id, status: 'blocked', checkin: offer.arrive < now ? now : offer.arrive, checkout: offer.leave, guests: null, name: 'Owner stay', email: '', phone: '', notes: '', total: 0, paid: 0, channel: null, fee_pct: 0 }); setOffer({ ...offer, done: [...offer.done, h.id] }); say('Done. Guests cannot book those nights.'); }
    catch (e) { say(`${errorText(e)} Nothing was closed.`, true); }
    setBusy(false);
  };
  return <section className="c-panel c-dates" aria-labelledby="my-dates"><h3 id="my-dates">Your dates</h3>
    {!club.profile ? <><p>Add your profile, then note when you will be here.</p><button className="ghost" onClick={() => go('My profile')}>Add my profile</button></> : <>
      <p className="small"><Icon name="lock" />Private unless you share them. If you do, people may also guess when your home elsewhere is empty.</p>
      {mine.map(v => <div className="c-stay" key={v.id}><p><b>{fmt(v.arrive)} to {fmt(v.leave)}</b><span className="small">{hereNow(v, now) ? 'Now' : until(v.arrive, now)}</span></p><Seen what={`your dates from ${fmt(v.arrive)}`} to={v.to ?? 'me'} options={TO} set={t => act(() => community.shareVisit(v.id, t), told(t))} /><Sure label="Remove" say={`Remove ${fmt(v.arrive)} to ${fmt(v.leave)}`} yes="Remove" go={() => act(() => community.removeVisit(v.id), own.length ? 'Removed. If you closed your home for this trip, you can open those dates under Stays.' : 'Removed')} /></div>)}
      {offer && <div className="c-offer"><p><b>Close your home to guests too?</b> They may still book {fmt(offer.arrive)} to {fmt(offer.leave)}.</p><div className="acts">{own.map(h => offer.done.includes(h.id) ? <span className="c-done" key={h.id}><Icon name="tick" />{h.data.home?.name ?? 'Home'} closed</span> : <button key={h.id} disabled={busy} onClick={() => block(h)}>Close {h.data.home?.name ?? 'this home'}</button>)}<button className="link" onClick={() => setOffer(undefined)}>{offer.done.length ? 'Close' : 'No thanks'}</button></div></div>}
      <form onSubmit={save}>
        <div className="c-pair"><label>Arriving<input type="date" required min={add(now, -90)} max={add(now, 700)} value={arrive} onChange={e => { setArrive(e.target.value); if (leave && leave <= e.target.value) setLeave(''); }} /></label><label>Leaving<input type="date" required min={arrive && arrive >= now ? add(arrive, 1) : now} max={add(now, 730)} value={leave} onChange={e => setLeave(e.target.value)} /></label></div>
        <Seen<Audience> what="these dates" to={to} options={TO} set={setTo} />{to !== 'me' && <p className="small">{told(to)}</p>}
        <button disabled={busy}>{busy ? 'One moment…' : arrive && leave > arrive ? `Add ${nights(arrive, leave) === 1 ? '1 night' : `${nights(arrive, leave)} nights`}` : 'Add dates'}</button>
      </form>
    </>}
  </section>;
}
