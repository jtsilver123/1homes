import { useEffect, useState } from 'react';
import { homeOf } from '@/lib/site';
import { store } from '@/lib/store';
import type { Channel, HomeRow, Owner } from '@/lib/types';
import { saveData, type Tab, type ViewProps } from './shared';

/** What a home needs before guests can book it well. */
export function steps(home: HomeRow, channels: Channel[], owners: Owner[], /** How guests pay, once it is known. */ how?: string): { name: string; why: string; tab: Tab; done: boolean; /** Guests cannot see the home without it. */ must?: boolean }[] {
  const h = homeOf(home.data), { ours } = home.data;
  return [
    { name: 'Describe the home', why: 'Which property it is in, an introduction and the bedrooms', tab: 'Home', must: true, done: !!(h.property && h.intro && h.bedrooms) },
    { name: 'Add photos', why: 'Five or more, best one first', tab: 'Home', must: true, done: h.photos.length >= 5 },
    { name: 'Set your nightly price', why: 'And your own cancellation terms, then switch on “Let guests book”', tab: 'Rules', must: true, done: !home.data.sample },
    { name: 'Add a contact email', why: 'So guests can write to you', tab: 'Rules', must: true, done: !!home.data.contactEmail },
    { name: 'Link your Airbnb or Vrbo, if you use them', why: 'A stay booked there then closes those dates here', tab: 'Channels', done: channels.some(c => c.live && c.last_sync && !c.last_error) },
    { name: ours ? 'Add your own email' : 'Add the owner', why: ours ? 'So you can say how your guests pay you' : 'They sign in with that email', tab: 'People', done: owners.some(o => o.home === home.id) },
    ...(ours && !home.data.payOnline && how !== undefined ? [{ name: 'Say how guests pay you', why: 'Zelle, Venmo or bank transfer. They see it once you say yes', tab: 'Payouts' as Tab, done: !!how }] : []),
    { name: 'Add your bank, so we can pay you', why: 'For stays booked here', tab: 'Payouts', done: home.payouts_on },
    { name: 'Set our fee', why: 'It is 0% now, and each stay keeps the fee it was booked at', tab: 'Setup', done: +home.direct_pct > 0 },
  ].filter(s => !ours || s.name === 'Say how guests pay you' || (s.tab !== 'Payouts' && s.tab !== 'Setup')) as ReturnType<typeof steps>;
}

/** What stands between a home and guests: without these, it cannot go live. */
export const missing = (home: HomeRow, channels: Channel[], owners: Owner[]) => steps(home, channels, owners).filter(s => s.must && !s.done);

export function Ready({ home, channels, owners, me, mine, go, act }: Pick<ViewProps, 'act' | 'home' | 'channels' | 'owners' | 'me' | 'mine' | 'go'>) {
  const [how, setHow] = useState<string>();
  useEffect(() => { store.guide(home.id).then(g => setHow(g.pay), () => {}); }, [home.id]);
  const theirs = me.team && !mine, list = steps(home, channels, owners, how).map(s => theirs && s.tab === 'Payouts' ? { ...s, name: 'The owner connects their bank', why: 'They do this themselves, so we can pay them' } : s).filter(s => s.tab === 'Setup' ? me.team && !mine : (me.team && !mine) || s.tab !== 'People' || (me.team && home.data.ours)), done = list.filter(s => s.done).length;
  if (home.data.stayOnly && home.status === 'draft') return <section className="card"><p>Want guests to stay when you are away? We can help you get it ready.</p><div className="acts"><button className="ghost" onClick={() => act(() => saveData(home.id, ({ stayOnly: _, ...x }) => x), 'Good. Here is what to do first.')}>I’d like to rent it</button></div></section>;
  if (done === list.length) return null;
  const left = list.length - done;
  const next = list.find(s => !s.done)!;
  const part = (list: ReturnType<typeof steps>) => <ul>{list.map(s => <li key={s.name} className={s.done ? 'ok' : ''}><button type="button" onClick={() => go(s.tab)}><i className="dot" aria-hidden="true" /><span><b>{s.name}</b>{!s.done && <span className="small">{s.why}</span>}</span><span className={s === next ? 'btn' : 'small'}>{s.done ? 'Done' : s === next ? 'Start' : 'Open'}</span></button></li>)}</ul>;
  const must = list.filter(s => s.must), body = home.status === 'live' ? part(list) : <><h4>Needed before guests can see it</h4>{part(must)}<h4>Good to finish soon</h4>{part(list.filter(s => !s.must))}</>;
  // Once guests can see it, this is one quiet line.
  if (home.status === 'live') return <details className="card ready"><summary>{left === 1 ? 'One step' : `${left} steps`} left to finish this home</summary>{body}</details>;
  return <section className="card ready" aria-label="Get this home ready">
    <div className="hd"><h3>Get this home ready</h3><span className="small">{done} of {list.length} done</span></div>
    <div className="meter" aria-hidden="true"><i style={{ width: `${done / list.length * 100}%` }} /></div>
    {body}
  </section>;
}
