import { useState, type FormEvent } from 'react';
import { store } from '@/lib/store';
import type { HomeStatus } from '@/lib/types';
import { Applications } from './Applications';
import { AddHome, SlugField } from './Homes';
import { CreditTerms } from './Credit';
import { HOME_STATUS, type ViewProps } from './shared';

const MEANS: Record<HomeStatus, string> = { draft: 'Only Superadmins and the owner see it, here in the admin.', live: 'Guests can see it and ask to book.', paused: 'Hidden from guests for now. Everything is kept.' };

/** For us only. The database refuses these changes from owners too. */
export function Setup(p: ViewProps) {
  const { home, homes, act, open } = p, solo = homes.length === 1;
  const [slug, setSlug] = useState(home.slug);
  const saveStatus = (status: HomeStatus) => act(() => store.saveHome(home.id, { status }), status === 'live' ? 'Live. Guests can see it now.' : 'Saved. Guests cannot see it.');
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const d = new FormData(e.currentTarget);
    act(() => store.saveHome(home.id, { slug, direct_pct: +String(d.get('direct')), channel_pct: +String(d.get('channel')) }), 'Saved');
  };
  return <>
    <p className="small">Only Superadmins see this section.</p>
    <h2>Who can see it</h2>
    <fieldset className="card opts"><legend className="vh">Status</legend>{(Object.keys(MEANS) as HomeStatus[]).map(k => <label key={k} className={home.status === k ? 'on' : ''}><input type="radio" name="status" checked={home.status === k} onChange={() => saveStatus(k)} /><span><b>{HOME_STATUS[k]}</b><span className="small">{solo && k === 'draft' ? 'Only you see it, here in the admin.' : MEANS[k]}</span></span></label>)}</fieldset>
    {homes.filter(h => h.status === 'live').length < 2 && <p className="small">While there is one live home, guests see it as the whole site. A page to browse homes appears once a second one is live.</p>}
    <h2>Address and fees</h2>
    <form className="card stack" onSubmit={save}>
      <SlugField value={slug} set={setSlug} />
      {slug !== home.slug && <p className="err">Links to the old address will stop working once you save.</p>}
      <div className="f"><label>Our fee on direct bookings, %<input name="direct" type="number" min="0" max="100" step="0.01" required defaultValue={home.direct_pct} /></label><label>Our fee on platform bookings, %<input name="channel" type="number" min="0" max="100" step="0.01" required defaultValue={home.channel_pct} /></label></div>
      <p className="small">Our rates are not decided yet, so check these before going live. A change applies to new stays only. Stays already booked keep the rate they were booked at.</p>
      <div className="acts"><button>Save</button></div>
    </form>
    {solo && <><Applications act={act} /><h2>More homes</h2><AddHome label="Add another home" act={act} open={open} /><CreditTerms act={act} /></>}
  </>;
}
