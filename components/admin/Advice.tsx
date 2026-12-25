import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { beside, type Beside, matching, type RateRule, UNDER, openWeeks, owed, rateAdvice, toThank } from '@/lib/advice';
import { Tip } from '@/components/Tip';
import { errorText, fmt, usd } from '@/lib/format';
import { mailto, thanks } from '@/lib/messages';
import { add, today } from '@/lib/pricing';
import { officialPage, officialRooms, propertyOf } from '@/lib/properties';
import { homeOf } from '@/lib/site';
import { store } from '@/lib/store';
import type { Booking, Official } from '@/lib/types';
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

export interface OfficialRows { rows?: Official[]; load(): Promise<void> }
/** The building's prices for one home, shared by the form and the card below it. */
export function useOfficial({ home, say }: Pick<ViewProps, 'home' | 'say'>): OfficialRows {
  const [rows, setRows] = useState<Official[]>(), load = useCallback(() => store.official(home.id).then(setRows, e => say(errorText(e), true)), [home.id, say]);
  useEffect(() => { load(); }, [load]);
  return { rows, load };
}
/** The answer first: who costs a guest less, and by how much. */
export const gapText = (x: Pick<Beside, 'saves'>, place: string, mine = true) => x.saves > 0 ? `${mine ? 'You are' : 'This home is'} ${usd(x.saves)} a night cheaper than ${place}` : x.saves < 0 ? `${mine ? 'You are' : 'This home is'} ${usd(-x.saves)} a night more than ${place}` : `${mine ? 'You cost' : 'This home costs'} the same as ${place}`;

/** How the owner prices: one number below the building, what that makes each season, and one button. Their prices are looked up once a week where we can, or typed in. */
export function Below({ home, settings: S, act, say, mine, dirty, official: { rows, load } }: ViewProps & { dirty: boolean; official: OfficialRows }) {
  const h = homeOf(home.data), place = propertyOf(h.property)?.name ?? 'the building', like = officialRooms(h), can = !!like, now = today();
  const [open, setOpen] = useState(false), [from, setFrom] = useState(''), [busy, setBusy] = useState(false), [rule, setRule] = useState<RateRule>(), [under, setUnder] = useState(UNDER), [auto, setAuto] = useState(false);
  const read = useCallback(() => store.rateRule(home.id).then(r => { setRule(r ?? { under: UNDER, keep: false, floor: null }); setUnder(r?.under ?? UNDER); }, () => setRule({ under: UNDER, keep: false, floor: null })), [home.id]);
  useEffect(() => { read(); }, [read]);
  if (!rows || !rule) return null;
  const list = beside(S, rows, now, under), good = list.filter(x => !x.old), rates = [...good, ...[null, ...S.seasons.map(s => s.name)].filter(n => !good.some(x => x.season === n)).map(season => ({ season, rate: season === null ? S.baseRate : S.seasons.find(s => s.name === season)!.rate }))] as (Partial<Beside> & Pick<Beside, 'season' | 'rate'>)[];
  const change = good.filter(x => x.target !== x.rate), form = open || !can, low = Math.floor(Math.min(...good.map(x => x.target), S.baseRate) * .85 / 25) * 25;
  const check = async () => {
    setBusy(true); let n: number | null = null;
    if (await act(async () => { n = await store.checkOfficial(home.id); })) { await load(); say(n === null ? 'We looked within the last hour, so these are up to date.' : n ? 'Here are their prices today.' : 'They have no home of this size free on the dates we tried. Please try again another day.'); }
    setBusy(false);
  };
  const add1 = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const d = new FormData(e.currentTarget);
    if (await act(() => store.addOfficial({ home: home.id, checkin: String(d.get('in')), checkout: String(d.get('out')), nightly: Number(d.get('nightly')) }), 'Saved. Here is how it compares.')) { setOpen(false); setFrom(''); await load(); }
  };
  const put = (l: { season: string | null; was: number; now: number }[]) => saveData(home.id, s => {
    const at = (n: string | null) => l.find(x => x.season === n);
    if (l.some(x => (x.season === null ? s.baseRate : s.seasons.find(y => y.name === x.season)?.rate) !== x.was)) throw new Error('Your prices changed since this was worked out. Please look again.');
    return { ...s, baseRate: at(null)?.now ?? s.baseRate, seasons: s.seasons.map(y => ({ ...y, rate: at(y.name)?.now ?? y.rate })) };
  });
  const free = () => { if (dirty) say('Save your changes below first, then use these prices.', true); return !dirty; };
  const use = async () => {
    if (!free()) return;
    const l = change.map(x => ({ season: x.season, was: x.rate, now: x.target }));
    await act(async () => { await put(l); await store.saveRateRule(home.id, { ...rule, under }); }, `Your prices are now ${under}% below ${place}`, () => put(l.map(x => ({ ...x, was: x.now, now: x.was })))); await read();
  };
  const keep = async (r: RateRule, done: string) => { if (await act(() => store.saveRateRule(home.id, r), done)) { setAuto(false); await read(); } };
  return <section className="card below"><h2>Your prices and {place}</h2>
    {!list.length ? <p>{can ? `We can look up what ${place} asks for a home of this size, and work out prices just below it for you.` : 'Add a price the building quoted, and we work out one just below it for you.'}</p> : <>
      <div className="steps"><span>Stay</span><button type="button" className="ghost" aria-label="Less" disabled={under <= 0} onClick={() => setUnder(under - 1)}>−</button><b aria-live="polite">{under}%</b><button type="button" className="ghost" aria-label="More" disabled={under >= 30} onClick={() => setUnder(under + 1)}>+</button><span>below {place}</span></div>
      <table><thead><tr><th scope="col">A night, before tax</th><th scope="col">{place} asks<Tip about={`what ${place} asks`}>Their price a night with the service charge, before tax, for the home most like yours. High, Medium or Low says how sure we are: how many dates we could read, whether they were for that home, and how recent they are.</Tip></th><th scope="col">{mine ? 'You' : 'Owner'}</th></tr></thead><tbody>{rates.map(x => <tr key={x.season ?? ''}><th scope="row">{x.season ?? 'Usual price'}</th><td>{x.theirs ? <>{usd(Math.round(x.theirs))}<span className={`conf ${x.sure}`}>{x.sure}<span className="vh"> confidence</span></span></> : <span className="small">No price yet</span>}</td><td>{x.target && x.target !== x.rate ? <><s>{usd(x.rate)}</s> <b>{usd(x.target)}</b></> : <b>{usd(x.rate)}</b>}</td></tr>)}</tbody></table>
      {change.length ? <div className="acts"><button onClick={use}>Use the new prices</button><span className="small">Guests see them at once. Stays already booked keep their price.</span></div> : good.length > 0 && <p><b>All set.</b> Every price we could compare is {under}% below {place}.</p>}
      {can && (rule.keep ? <p className="small">We keep your prices {rule.under}% below each week, never under {usd(rule.floor!)} a night, and email you when they move. <button className="link" onClick={() => keep({ ...rule, keep: false }, 'Your prices now stay as they are')}>Stop</button></p>
        : auto ? <form className="stack" onSubmit={e => { e.preventDefault(); if (free()) keep({ under, keep: true, floor: Math.round(Number(new FormData(e.currentTarget).get('floor'))) }, `On. We look every week and keep you ${under}% below`); }}><label>Never go below, $ a night<span className="hint">Your prices move each week when theirs do, and we email you. This is the lowest they can go.</span><input name="floor" type="number" min="1" max="100000" step="1" required defaultValue={low > 0 ? low : ''} /></label><div className="acts"><button>Turn it on</button><button type="button" className="ghost" onClick={() => setAuto(false)}>Not now</button></div></form>
        : <button className="link" onClick={() => setAuto(true)}>Do this for me every week</button>)}
    </>}
    {can && !list.length && <div className="acts"><button disabled={busy} onClick={check}>{busy ? 'Looking, about half a minute…' : 'Look up their prices'}</button></div>}
    {<More title="Where their prices come from" hint={!list.length ? can ? 'Or type in a price yourself' : 'Type in a price you were quoted' : list.some(x => x.old) ? 'Some are over a month old' : 'The dates, and a link to see each one on their site'}>
      {list.map(x => <div className="from" key={x.id}><p><b>{x.season ?? 'Usual price'}</b>, {span(x.from, x.to)}. {x.service ? `${usd(Math.round(x.price))} and ${usd(Math.round(x.service))} service charge` : `${usd(Math.round(x.price))}, ${x.auto ? 'their price' : 'typed in by you'}`}{x.prepaid ? `, for a guest who can still cancel. Paid in advance with no refund: ${usd(Math.round(x.prepaid))}` : ''}.{x.full ? ` With tax, their guest pays about ${usd(Math.round(x.full))}.` : ''}{x.cleaning ? ` ${mine ? 'Yours' : 'The owner’s'} counts ${usd(Math.round(x.cleaning))} a night for cleaning.` : ''} <span className="small"><span className={`conf ${x.sure}`}>{x.sure} confidence</span> {x.why[0].toUpperCase() + x.why.slice(1)}.{x.dates > 1 && ` We read ${x.dates} dates, from ${usd(Math.round(x.least))} to ${usd(Math.round(x.most))} in all, and use the ${x.dates > 2 ? 'middle' : 'lower'} one.`} </span>{x.room && like?.called[x.room] && <span className="small">This is their {like.called[x.room]}. </span>}<span className="small">Seen on {fmt(x.seen, { month: 'long', day: 'numeric' })}{x.old && ', over a month ago, so we leave it out'}.</span></p>
        <div className="acts">{x.from > now && officialPage(h, x.from, x.to) && <a className="link" href={officialPage(h, x.from, x.to, x.room)} target="_blank" rel="noreferrer" aria-label={`See ${place}’s price for ${span(x.from, x.to)} on their site`}>See it on their site ↗</a>}<button className="link" aria-label={`Remove their price for ${x.season ?? 'the usual price'}`} onClick={async () => { if (await act(async () => { for (const i of x.ids) await store.removeOfficial(i); }, 'Removed')) load(); }}>Remove</button></div></div>)}
      {can && list.length > 0 && <><p className="small">We compare with “{like!.called[like!.rooms[0]]}”. When it is not free, we use the next home most like yours. We look once a week, for two guests.</p><div className="acts"><button className="ghost" disabled={busy} onClick={check}>{busy ? 'Looking, about half a minute…' : 'Look again now'}</button></div></>}
      {form ? <form className="stack" onSubmit={add1}><p>Ask the building’s rental office what it charges for a home of your size, or use a price you were quoted.</p>
        <div className="f"><label>Arriving<input name="in" type="date" required value={from} onChange={e => setFrom(e.target.value)} /></label><label>Leaving<input name="out" type="date" required min={from ? add(from, 1) : undefined} max={from ? add(from, 60) : undefined} /></label><label>Their price a night, $<span className="hint">US dollars, before tax</span><input name="nightly" type="number" min="1" max="100000" step="0.01" required /></label></div>
        <div className="acts"><button>Compare</button><button type="button" className="ghost" onClick={() => setOpen(false)}>Not now</button></div></form> : <button className="link" onClick={() => setOpen(true)}>Type in a price yourself</button>}
    </More>}
  </section>;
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
