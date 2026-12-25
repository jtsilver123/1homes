import { OPEN } from '@/lib/phase';
import { useEffect, useState, type FormEvent } from 'react';
import { pct } from '@/lib/format';
import { store } from '@/lib/store';
import type { HomeStatus, Link } from '@/lib/types';
import { Applications } from '@/phase2/admin/Applications';
import { AddHome } from '@/phase2/admin/Homes';
import { CreditTerms } from '@/phase2/admin/Credit';
import { missing, steps } from './Ready';
import { SlugField, HOME_STATUS, More, Sure, type ViewProps } from './shared';

const MEANS: Record<HomeStatus, string> = { draft: OPEN ? 'Only Superadmins and the owner see it, here in the admin.' : 'Only you see it, here in the admin.', live: 'Guests can see it and ask to book.', paused: 'Hidden from guests for now. Everything is kept.' };

/** For us only. The database refuses these changes from owners too. */
export function Setup(p: ViewProps) {
  const { home, homes, act, open } = p, solo = homes.length === 1;
  const [slug, setSlug] = useState(home.slug), [to, setTo] = useState<HomeStatus>(), [fees, setFees] = useState<{ direct_pct: number }>();
  const pick = to ?? home.status, left = steps(home, p.channels, p.owners).filter(s => !s.done), stops = missing(home, p.channels, p.owners);
  const put = (status: HomeStatus) => () => store.saveHome(home.id, { status });
  const saveStatus = async () => { if (await act(put(pick), pick === 'live' ? 'Live. Guests can see it now.' : 'Saved. Guests cannot see it.', put(home.status))) setTo(undefined); };
  const ask = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const d = new FormData(e.currentTarget); setFees({ direct_pct: +String(d.get('direct')) }); };
  return <>
    {OPEN && <p className="small">Only Superadmins see this section.</p>}
    {OPEN && solo && <Applications act={act} open={open} answered={p.answered} />}
    <h2>Who can see it</h2>
    <fieldset className="card opts"><legend className="vh">Status</legend>{(Object.keys(MEANS) as HomeStatus[]).map(k => <label key={k} className={pick === k ? 'on' : ''}><input type="radio" name="status" checked={pick === k} onChange={() => setTo(k)} /><span><b>{HOME_STATUS[k]}{k === home.status && pick !== k ? ', now' : ''}</b><span className="small">{solo && k === 'draft' ? 'Only you see it, here in the admin.' : MEANS[k]}</span></span></label>)}</fieldset>
    {pick !== home.status && <div className="card go-live" role="group" aria-label="Before you change it">
      {pick === 'live' ? <>
        <h3>{stops.length ? 'Not ready for guests yet' : 'Ready to go live'}</h3>
        {stops.length ? <p>{stops.length === 1 ? 'One thing is' : `${stops.length} things are`} needed first: {stops.map(s => s.name.toLowerCase()).join(', ')}.</p> : <p>{home.data.ours ? 'Everything guests need is there.' : <>Our fee is {pct(home.direct_pct)} when a guest finds the home here. Guests the owner brings, and stays from Airbnb, Vrbo and other platforms, are free. Each stay keeps the fee it is booked at.{!+home.direct_pct && <b> At 0% we keep nothing from its direct stays.</b>}</>}</p>}
        {left.length > 0 && <ul className="left">{left.map(s => <li key={s.name}><button type="button" className="link" onClick={() => s.tab === 'Setup' ? document.getElementById('fees')?.scrollIntoView({ behavior: 'smooth' }) : p.go(s.tab)}>{s.name}</button> <span className="small">{s.why}</span></li>)}</ul>}
      </> : <p>{home.status === 'live' ? 'Guests stop seeing it at once. Stays already booked are kept, and guests can still open their own pages.' : MEANS[pick]}</p>}
      <div className="acts"><button disabled={pick === 'live' && stops.length > 0} onClick={saveStatus}>{pick === 'live' ? 'Make it live' : pick === 'paused' ? 'Hide it' : 'Set to not live yet'}</button><button className="ghost" onClick={() => setTo(undefined)}>Keep it {HOME_STATUS[home.status].toLowerCase()}</button></div>
    </div>}
    {OPEN && homes.filter(h => h.status === 'live').length < 2 && <p className="small">While there is one live home, guests see it as the whole site. A page to browse homes appears once a second one is live.</p>}
    {!home.data.ours && <><h2 id="fees">Our fee</h2>
    <form className="card stack" onSubmit={ask} onChange={() => setFees(undefined)} key={home.direct_pct}>
      <div className="f"><label>Our fee on direct bookings, %<input name="direct" type="number" min="0" max="100" step="0.01" required defaultValue={home.direct_pct} /></label></div><p className="small">Charged when a guest finds the home here. Guests the owner brings, and stays from other platforms, are free.</p>
      {fees ? <div role="group" aria-label="Check the fee"><p>We keep {pct(fees.direct_pct)} of each direct stay, for stays booked from now on. {fees.direct_pct > 30 && <b>That is unusually high. Please check it.</b>}</p><div className="acts" style={{ marginTop: 12 }}><button type="button" autoFocus onClick={async () => { const was = { direct_pct: home.direct_pct }; if (await act(() => store.saveHome(home.id, fees), 'Our fee is saved', () => store.saveHome(home.id, was))) setFees(undefined); }}>Save our fee</button><button type="button" className="ghost" onClick={() => setFees(undefined)}>Change it</button></div></div>
        : <><p className="small">Stays already booked keep the fee they were booked at.</p><div className="acts"><button>Continue</button></div></>}
    </form></>}
    <Direct {...p} key={home.id} />
    <h2>Web address</h2>
    <div className="card stack"><SlugField value={slug} set={setSlug} />
      {slug !== home.slug && <Sure label="Change the address" look="ghost" ask="Links to the old address stop working." yes="Change it" go={() => { const was = home.slug; return act(() => store.saveHome(home.id, { slug }), 'The address is changed', () => store.saveHome(home.id, { slug: was }).then(() => setSlug(was))); }} />}
    </div>
    {OPEN && solo && <><h2>More homes</h2><AddHome label="Add another home" act={act} open={open} /><CreditTerms act={act} /></>}
  </>;
}

const SITES = ['Airbnb', 'Vrbo', 'Booking.com'];
/** The paid, direct way to connect booking sites. Calendar links stay the free way. */
function Direct({ home, act, say }: ViewProps) {
  const [link, setLink] = useState<Link>(), load = () => store.link(home.id).then(setLink, () => {});
  useEffect(() => { load(); }, [home.id]);
  const save = async (d: FormData, live: boolean) => {
    if (!(await act(() => store.setLink({ home: home.id, property: +String(d.get('property')), room: +String(d.get('room')), sites: SITES.filter(s => d.has(s)), live })))) return;
    if (live) try { const r = (await store.sync(home.id)).filter(x => x.ok === false); say(r.length ? r[0].error ?? 'It did not work yet.' : 'Connected. Prices and dates are sent.', r.length > 0); } catch (e) { say((e as Error).message, true); }
    else say('Saved. Nothing is sent.');
    await load();
  };
  return <><h2>Direct connection</h2><More title="Airbnb, Vrbo and Booking.com" hint={link?.live ? link.last_error ? 'Needs a look' : 'On' : 'Off. Uses Beds24, a paid service'}>
    <p>Calendar links are free and only close dates. This also sends prices and minimum stays, and brings in guest names and amounts. It needs a Beds24 account, about €20 a month for one home and three sites.</p>
    <ol className="how"><li>In Beds24, add the home as a property with one room, priced in US dollars. Add its cleaning fee and photos there.</li><li>Copy its two numbers below, choose the sites and turn it on. Prices and taken dates are sent first, so nothing is sold twice.</li><li>{home.data.ours ? 'Straight after, connect your Airbnb, Vrbo or Booking.com in Beds24.' : 'Straight after, with the owner beside you, connect their Airbnb, Vrbo or Booking.com in Beds24. Only the listing’s owner can do it.'}</li><li>Remove our calendar link from those sites.</li></ol>
    <form className="stack" key={JSON.stringify(link)} onSubmit={e => { e.preventDefault(); save(new FormData(e.currentTarget), true); }}>
      <div className="f"><label>Property number<input name="property" type="number" min="1" step="1" required defaultValue={link?.property} /></label><label>Room number<input name="room" type="number" min="1" step="1" required defaultValue={link?.room} /></label></div>
      <fieldset className="opts"><legend>Sites to connect</legend>{SITES.map(s => <label key={s}><input type="checkbox" name={s} defaultChecked={link?.sites.includes(s)} /><span>{s}</span></label>)}</fieldset>
      {link?.last_error && <p className="err" role="alert">{link.last_error}</p>}
      <div className="acts"><button>{link?.live ? 'Save and send again' : 'Turn it on'}</button>{link?.live && <button type="button" className="ghost" onClick={e => save(new FormData(e.currentTarget.form!), false)}>Turn it off</button>}</div>
      {link?.live && <p className="small">Turning it off here leaves the sites as they are. Disconnect them in Beds24 too, or close their dates there.</p>}
    </form></More></>;
}
