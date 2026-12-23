import { useState, type FormEvent } from 'react';
import { pct } from '@/lib/format';
import { store } from '@/lib/store';
import type { HomeStatus } from '@/lib/types';
import { Applications } from './Applications';
import { AddHome, SlugField } from './Homes';
import { CreditTerms } from './Credit';
import { missing, steps } from './Ready';
import { HOME_STATUS, Sure, type ViewProps } from './shared';

const MEANS: Record<HomeStatus, string> = { draft: 'Only Superadmins and the owner see it, here in the admin.', live: 'Guests can see it and ask to book.', paused: 'Hidden from guests for now. Everything is kept.' };

/** For us only. The database refuses these changes from owners too. */
export function Setup(p: ViewProps) {
  const { home, homes, act, open } = p, solo = homes.length === 1;
  const [slug, setSlug] = useState(home.slug), [to, setTo] = useState<HomeStatus>(), [fees, setFees] = useState<{ direct_pct: number; channel_pct: number }>();
  const pick = to ?? home.status, left = steps(home, p.channels, p.owners).filter(s => !s.done), stops = missing(home, p.channels, p.owners);
  const put = (status: HomeStatus) => () => store.saveHome(home.id, { status });
  const saveStatus = async () => { if (await act(put(pick), pick === 'live' ? 'Live. Guests can see it now.' : 'Saved. Guests cannot see it.', put(home.status))) setTo(undefined); };
  const ask = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const d = new FormData(e.currentTarget); setFees({ direct_pct: +String(d.get('direct')), channel_pct: +String(d.get('channel')) }); };
  return <>
    <p className="small">Only Superadmins see this section.</p>
    {solo && <Applications act={act} open={open} answered={p.answered} />}
    <h2>Who can see it</h2>
    <fieldset className="card opts"><legend className="vh">Status</legend>{(Object.keys(MEANS) as HomeStatus[]).map(k => <label key={k} className={pick === k ? 'on' : ''}><input type="radio" name="status" checked={pick === k} onChange={() => setTo(k)} /><span><b>{HOME_STATUS[k]}{k === home.status && pick !== k ? ', now' : ''}</b><span className="small">{solo && k === 'draft' ? 'Only you see it, here in the admin.' : MEANS[k]}</span></span></label>)}</fieldset>
    {pick !== home.status && <div className="card go-live" role="group" aria-label="Before you change it">
      {pick === 'live' ? <>
        <h3>{stops.length ? 'Not ready for guests yet' : 'Ready to go live'}</h3>
        {stops.length ? <p>{stops.length === 1 ? 'One thing is' : `${stops.length} things are`} needed first: {stops.map(s => s.name.toLowerCase()).join(', ')}.</p> : <p>Our fee is {pct(home.direct_pct)} on direct stays and {pct(home.channel_pct)} on platform stays. Each stay keeps the fee it is booked at.{!+home.direct_pct && <b> At 0% we keep nothing from its direct stays.</b>}</p>}
        {left.length > 0 && <ul className="left">{left.map(s => <li key={s.name}><button type="button" className="link" onClick={() => s.tab === 'Setup' ? document.getElementById('fees')?.scrollIntoView({ behavior: 'smooth' }) : p.go(s.tab)}>{s.name}</button> <span className="small">{s.why}</span></li>)}</ul>}
      </> : <p>{home.status === 'live' ? 'Guests stop seeing it at once. Stays already booked are kept, and guests can still open their own pages.' : MEANS[pick]}</p>}
      <div className="acts"><button disabled={pick === 'live' && stops.length > 0} onClick={saveStatus}>{pick === 'live' ? 'Make it live' : pick === 'paused' ? 'Pause it' : 'Make it a draft'}</button><button className="ghost" onClick={() => setTo(undefined)}>Keep it {HOME_STATUS[home.status].toLowerCase()}</button></div>
    </div>}
    {homes.filter(h => h.status === 'live').length < 2 && <p className="small">While there is one live home, guests see it as the whole site. A page to browse homes appears once a second one is live.</p>}
    <h2 id="fees">Our fee</h2>
    <form className="card stack" onSubmit={ask} onChange={() => setFees(undefined)} key={`${home.direct_pct} ${home.channel_pct}`}>
      <div className="f"><label>Our fee on direct bookings, %<input name="direct" type="number" min="0" max="100" step="0.01" required defaultValue={home.direct_pct} /></label><label>Our fee on platform bookings, %<input name="channel" type="number" min="0" max="100" step="0.01" required defaultValue={home.channel_pct} /></label></div>
      {fees ? <div role="group" aria-label="Check the fee"><p>We keep {pct(fees.direct_pct)} of each direct stay and {pct(fees.channel_pct)} of each platform stay, for stays booked from now on. {Math.max(fees.direct_pct, fees.channel_pct) > 30 && <b>That is unusually high. Please check it.</b>}</p><div className="acts" style={{ marginTop: 12 }}><button type="button" autoFocus onClick={async () => { const was = { direct_pct: home.direct_pct, channel_pct: home.channel_pct }; if (await act(() => store.saveHome(home.id, fees), 'Our fee is saved', () => store.saveHome(home.id, was))) setFees(undefined); }}>Save our fee</button><button type="button" className="ghost" onClick={() => setFees(undefined)}>Change it</button></div></div>
        : <><p className="small">Stays already booked keep the fee they were booked at.</p><div className="acts"><button>Continue</button></div></>}
    </form>
    <h2>Web address</h2>
    <div className="card stack"><SlugField value={slug} set={setSlug} />
      {slug !== home.slug && <Sure label="Change the address" look="ghost" ask="Links to the old address stop working." yes="Change it" go={() => { const was = home.slug; return act(() => store.saveHome(home.id, { slug }), 'The address is changed', () => store.saveHome(home.id, { slug: was }).then(() => setSlug(was))); }} />}
    </div>
    {solo && <><h2>More homes</h2><AddHome label="Add another home" act={act} open={open} /><CreditTerms act={act} /></>}
  </>;
}
