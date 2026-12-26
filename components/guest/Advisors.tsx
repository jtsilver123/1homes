'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { advising } from '@/lib/invite';
import { OPEN } from '@/lib/phase';
import { homeOf } from '@/lib/site';
import type { Advisor, SiteData } from '@/lib/types';
import Link from 'next/link';
import { we } from '@/lib/voice';
import { Demo, Footer, Header } from './Frame';
import { useSites } from './SiteData';

/** A travel advisor says who they are, then books like any guest. Their name stays in this browser until they send dates. */
export function Advisors({ sites: given }: { sites?: SiteData[] | null }) {
  const sites = useSites(given), [me, setMe] = useState<Advisor>(), pays = sites.map(s => Number(s.settings.advisorPct ?? 0)), one = new Set(pays).size === 1 && pays[0] > 0, only = !OPEN, email = sites.length === 1 ? sites[0].settings.contactEmail : ''; // phase 1 is one home, so nothing here speaks of several
  useEffect(() => setMe(advising.get()), []);
  const save = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const d = new FormData(e.currentTarget), a = { name: String(d.get('name')).trim(), agency: String(d.get('agency')).trim() }; if (a.name && a.agency) { advising.set(a); setMe(a); } };
  const rows: [string, string][] = [
    ['Direct with the owners', 'The people who own the home answer you themselves.'],
    ['We write only to you', 'We do not contact your client. You get a private page for their stay, and you send it to them.'],
    ['Commission', one ? `${pays[0]}% of the price of the nights. ${we('The owners')} pay it after your client has stayed.` : only ? we('Ask the owners before you send dates. It is paid after your client has stayed.') : 'Each home sets its own, and you see it before you send dates. The owners pay it after your client has stayed.'],
  ];
  const h = sites.length === 1 ? homeOf(sites[0].settings) : undefined, most = h && sites[0].settings.maxGuests;
  const suits: [string, string][] = [
    ['A wedding family', `The couple’s parents, or a few close friends, in one place with a kitchen and a shared table.${most ? ` Up to ${most} guests.` : ''} It is for staying in, not for holding the wedding or a party.`],
    ['Several generations', `${h?.beds ? `${h.beds} ` : ''}Ask about steps and access for your client before you book, and we will tell you exactly how it is.`],
    ['A few friends or couples', only ? 'Close enough to walk to the beach, the marina and dinner.' : 'Choose a home close to what they came for.'],
    ['Do you send guests often?', we('Ask the owners for a partner link. It has a commission set beforehand, and a page that shows each stay you send.')],
  ];
  return <>
    <Demo /><Header links={[['/', only ? 'The home' : 'Homes'], ['/cabo', 'Cabo']]} />
    <main className="owners">
      <section className="band g-open"><div className="in"><p className="where">For travel advisors and wedding planners</p><h1>{only ? 'Book for your client' : 'Book a home for your client'}</h1><p>{only ? 'A private condo above Médano Beach in Cabo San Lucas, booked direct with the people who own it.' : 'Private homes in Cabo, each one looked at by us before guests see it.'}</p><a className="btn" href="#start">Book for a client</a></div></section>
      <section className="band rent g-adv"><div className="in"><h2>How it works</h2><dl>{rows.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}{t === 'Commission' && !one && only && email && <> <a href={`mailto:${email}?subject=${encodeURIComponent('Commission for a travel advisor')}`}>{we('Write to the owners')}</a></>}</dd></div>)}</dl></div></section>
      <section className="band know"><div className="in"><h2>Who it suits</h2><dl>{suits.map(([t, d], i) => <div key={t}><dt>{t}</dt><dd>{d}{i === suits.length - 1 && email && <> <a href={`mailto:${email}?subject=${encodeURIComponent('A partner link')}`}>{we('Write to the owners')}</a></>}</dd></div>)}</dl><p className="g-next"><Link href="/cabo/cabo-wedding-weekend">Staying for a Cabo wedding</Link><Link href="/cabo/cabo-with-grandparents">Several families, or grandparents</Link></p></div></section>
      <section className="band g-write" id="start"><div className="in"><div><h2>{me ? `Welcome, ${me.name.split(' ')[0]}` : 'Who is booking?'}</h2><p>{`${me ? '' : 'Give your name and agency. Then '}${me ? 'C' : 'c'}hoose ${only ? 'your dates' : 'a home and dates'}.${me ? ' Your name and agency go with the request.' : ''}`}</p></div>
        <div className="sum">{me ? <>{sites.map((s, i) => <Link className="onward" key={s.id} href={`/homes/${s.slug}/book`}><span>{homeOf(s.settings).name}{!one && pays[i] > 0 && `, ${pays[i]}% commission`}</span><i aria-hidden="true">→</i></Link>)}{!sites.length && <p>No homes are open for booking yet.</p>}<button className="g-link" onClick={() => { advising.set(); setMe(undefined); }}>Use a different name</button></>
          : <form onSubmit={save}><label>Your name<input name="name" autoComplete="name" required maxLength={120} /></label><label>Agency<input name="agency" autoComplete="organization" required maxLength={120} /></label><button>Continue</button></form>}</div></div></section>
    </main>
    <Footer email={email} />
  </>;
}
