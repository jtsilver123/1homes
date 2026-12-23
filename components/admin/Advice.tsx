import { useCallback, useEffect, useState } from 'react';
import { matching, openWeeks, owed, rateAdvice, toThank } from '@/lib/advice';
import { errorText, fmt, usd } from '@/lib/format';
import { mailto, thanks } from '@/lib/messages';
import { add, today } from '@/lib/pricing';
import { homeOf } from '@/lib/site';
import { store } from '@/lib/store';
import type { Booking } from '@/lib/types';
import { OWNER_STAY } from './Today';
import { More, saveData, type ViewProps } from './shared';

/** What this home's owners already took or put aside. */
function useHushed({ home, say }: Pick<ViewProps, 'home' | 'say'>) {
  const [list, setList] = useState<string[]>();
  useEffect(() => { store.hushed(home.id).then(setList, e => { setList([]); say(errorText(e), true); }); }, [home.id, say]);
  const hush = useCallback(async (key: string, until: string) => { try { await store.hush(home.id, key, until); setList(l => [...l ?? [], key]); } catch (e) { say(errorText(e), true); } }, [home.id, say]);
  return [list, hush] as const;
}

const span = (a: string, b: string) => a.slice(0, 7) === b.slice(0, 7) ? `${fmt(a, { month: 'long', day: 'numeric' })} to ${Number(b.slice(8))}` : `${fmt(a, { month: 'long', day: 'numeric' })} to ${fmt(b, { month: 'long', day: 'numeric' })}`;

/** Nothing urgent: a guest to thank, commission to pay, and the next free dates. A line each. The rest of the free dates are on the calendar. */
export function Moment(p: ViewProps) {
  const [hushed, hush] = useHushed(p), now = today(), { name } = homeOf(p.home.data), thank = p.tasks.filter(t => /^thank/i.test(t.name)), did = (b: Booking) => p.done.some(d => d.booking === b.id && thank.some(t => t.id === d.task));
  const people = hushed ? toThank(p.bookings, hushed, now).filter(b => !did(b)) : [], due = owed(p.bookings, now), open = hushed && p.home.status === 'live' ? openWeeks(p.settings, p.bookings, hushed, now) : [], o = open.find(x => !x.short) ?? open[0];
  if (!people.length && !due.length && !o) return null;
  const done = async (b: Booking) => { await hush(`back:${b.id}`, add(b.checkout, 30)); await p.act(() => Promise.all(thank.map(t => store.tick(b.id, t.id, true))), 'Done'); };
  const paid = (b: Booking) => p.act(() => store.update(b.id, { advisor_paid: now }), 'Marked as paid', () => store.update(b.id, { advisor_paid: null }));
  const list = [...people.map(b => `Thank ${b.name.split(' ')[0]}`), ...due.map(b => `pay ${b.advisor?.name || 'the travel advisor'}`), ...o ? ['fill an open week'] : []], hint = list.length > 2 ? `${list[0]}, and ${list.length - 1} more` : list.join(', and ');
  return <More title="When you have a moment" hint={hint[0].toUpperCase() + hint.slice(1)}><div className="moment">
    {people.map(b => <div key={b.id}><p><b>Thank {b.name.split(' ')[0]}</b><span className="small">Left on {fmt(b.checkout, { month: 'long', day: 'numeric' })}. Their page lets them ask to come back.</span></p>
      <div className="acts"><a className="btn ghost" href={mailto(b.email, `Thank you from ${name}`, thanks(b, name, `${location.origin}/stay/${b.guest_key}`))}>Write to them</a><button className="link" onClick={() => done(b)}>I have thanked them</button></div></div>)}
    {due.map(b => <div key={b.id}><p><b>{usd(Number(b.advisor_fee))} to {b.advisor?.name || 'the travel advisor'}</b><span className="small">Commission for {b.name}’s stay. You pay it yourself, then mark it here.</span></p>
      <div className="acts"><button className="ghost" onClick={() => paid(b)}>Mark as paid</button><button className="link" onClick={() => p.edit(b)}>Open the stay</button></div></div>)}
    {o && <div><p><b>{span(o.from, o.to)} is open</b><span className="small">{o.short ? 'Too short for your minimum stay.' : `${o.nights} nights at ${usd(o.rate)}${o.top > o.rate ? ` to ${usd(o.top)}` : ''}${o.why ? `, ${o.nights > 14 ? 'including' : 'and it’s'} ${o.why}` : ''}.`}</span></p>
      <div className="acts">{o.short ? <button className="ghost" onClick={() => p.go('Calendar')}>See open dates</button> : <button className="ghost" onClick={() => p.invite({ in: o.from, out: o.nights > 7 ? add(o.from, 7) : o.to })}>Invite someone</button>}{open.length > 1 && !o.short && <button className="link" onClick={() => p.go('Calendar')}>See all {open.length} open dates</button>}</div></div>}
  </div></More>;
}

/** Free dates coming up, with something to do about each. Under the calendar. */
export function OpenWeeks(p: ViewProps) {
  const [hushed, hush] = useHushed(p), [all, setAll] = useState(false), { mine } = p, list = hushed && p.home.status === 'live' ? openWeeks(p.settings, p.bookings, hushed, today()) : [];
  if (!list.length) return null;
  return <><h2>Still open</h2><p className="lead">Free dates over the next three months.</p>{(all ? list : list.slice(0, 2)).map(o => <article className="card open" key={o.key}>
    <div><h3>{span(o.from, o.to)}</h3><p>{o.short ? `${o.nights} nights, fewer than your minimum stay, so guests cannot book them.` : `${o.nights} nights at ${usd(o.rate)}${o.top > o.rate ? ` to ${usd(o.top)}` : ''}${o.why ? o.nights > 14 ? `, including ${o.why}` : `, and it’s ${o.why}` : ''}.`}</p></div>
    <div className="acts">{!o.short && <button className="ghost" onClick={() => p.invite({ in: o.from, out: o.nights > 7 ? add(o.from, 7) : o.to })}>Invite or gift</button>}
      {mine && <button className="ghost" onClick={() => p.edit({ status: 'blocked', name: OWNER_STAY, checkin: o.from, checkout: o.nights > 7 ? add(o.from, 7) : o.to })}>Go ourselves</button>}
      <button className="link" aria-label={`Leave ${span(o.from, o.to)} open`} onClick={() => hush(o.key, o.to)}>Leave it</button></div>
  </article>)}{list.length > 2 && !all && <button className="link" onClick={() => setAll(true)}>See all {list.length}</button>}</>;
}

/** Suggested rates, and what to list elsewhere. Nothing changes until the owner says so. */
export function RateHelp({ dirty, ...p }: ViewProps & { dirty: boolean }) {
  const { settings: S, home, channels, bookings, act, mine } = p, [hushed, hush] = useHushed(p), now = today(), list = hushed ? rateAdvice(S, bookings, hushed, now) : [];
  const [at, setAt] = useState(-1), rate = at < 0 ? S.baseRate : S.seasons[at]?.rate ?? S.baseRate, { keep, list: sites } = matching(rate, home, channels);
  const use = async (a: typeof list[number]) => {
    if (dirty) { p.say('Save your changes above first, then use this rate.', true); return; }
    // Worked out again on what is saved now, so only this one rate changes.
    const ok = await act(() => saveData(home.id, x => { const n = rateAdvice(x, bookings, [], now).find(y => y.key === a.key && y.to === a.to); if (!n) throw new Error('Your rates changed since this was suggested. Please look again.'); return { ...x, baseRate: n.settings.baseRate, seasons: n.settings.seasons }; }),
      `${a.name} is now ${usd(a.to)} a night`, () => saveData(home.id, x => ({ ...x, baseRate: S.baseRate, seasons: S.seasons })));
    if (ok) hush(a.key, add(now, 60)); // so one good month does not raise it again and again
  };
  return <>{list.length > 0 && <More title="Suggested rates" hint={list.length === 1 ? 'One idea, for you to accept or not' : `${list.length} ideas, for you to accept or not`}>
    {list.map(a => <article className="card open" key={a.key}><div><h3>{a.name}{a.when && <span className="small"> {span(...a.when)}</span>}</h3><p>{a.why}</p></div>
      <div className="acts"><span className="was"><s>{usd(a.from)}</s> <b>{usd(a.to)}</b> a night</span><button onClick={() => use(a)}>Use {usd(a.to)}</button><button className="link" aria-label={`Keep ${usd(a.from)} for ${a.name}`} onClick={() => hush(a.key, add(now, 60))}>Keep {usd(a.from)}</button></div></article>)}
    <p className="small">These come from this home’s own calendar. We do not know what other homes charge. Nothing changes unless you choose it.</p></More>}
    {sites.length > 0 && <More title="What to charge on other sites" hint="So you keep the same amount">
      <div className="f"><label>Rate<select value={at} onChange={e => setAt(+e.target.value)}><option value={-1}>Standard, {usd(S.baseRate)}</option>{S.seasons.map((s, i) => <option key={i} value={i}>{s.name}, {usd(s.rate)}</option>)}</select></label></div>
      <p style={{ margin: '14px 0' }}>{usd(rate)} booked direct leaves {mine ? 'you' : 'the owner'} {usd(keep)} a night. To keep the same elsewhere, list the night at:</p>
      {sites.map(c => <div className="line" key={c.name}><span>{c.name} <span className="small">keeps {c.fee}%</span></span><b>{usd(c.rate)}</b></div>)}
      <p className="small" style={{ marginTop: 12 }}>You change these yourself on each site. Card charges and tax are not included.</p></More>}
  </>;
}
