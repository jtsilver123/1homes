'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { advising } from '@/lib/invite';
import { homeOf } from '@/lib/site';
import type { Advisor, SiteData } from '@/lib/types';
import Link from 'next/link';
import { Demo, Footer, Header } from './Frame';
import { useSites } from './SiteData';

/** A travel advisor says who they are, then books like any guest. Their name stays in this browser until they send dates. */
export function Advisors({ sites: given }: { sites?: SiteData[] | null }) {
  const sites = useSites(given), [me, setMe] = useState<Advisor>(), pays = sites.map(s => Number(s.settings.advisorPct ?? 0)), one = new Set(pays).size === 1 && pays[0] > 0;
  useEffect(() => setMe(advising.get()), []);
  const save = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const d = new FormData(e.currentTarget), a = { name: String(d.get('name')).trim(), agency: String(d.get('agency')).trim() }; if (a.name && a.agency) { advising.set(a); setMe(a); } };
  const rows: [string, string][] = [
    ['Direct with the owners', 'The people who own the home answer you themselves.'],
    ['Your client stays yours', 'We write to you, not to them. Their private page has everything for the stay, and you pass it on.'],
    ['Commission', one ? `${pays[0]}% of the nightly rate, not counting cleaning or taxes. The owners pay it after your client has stayed.` : 'Each home sets its own, and you see it before you send dates. The owners pay it after your client has stayed.'],
  ];
  return <>
    <Demo /><Header links={[['/', 'Homes'], ['/cabo', 'Cabo']]} />
    <main className="owners">
      <section className="band g-open"><div className="in"><p className="where">For travel advisors</p><h1>For your clients</h1><p>Private homes in Cabo, each one looked at by us before guests see it.</p><a className="btn" href="#start">Book for a client</a></div></section>
      <section className="band rent g-adv"><div className="in"><h2>How it works</h2><dl>{rows.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl></div></section>
      <section className="band g-write" id="start"><div className="in"><div><h2>{me ? `Welcome, ${me.name.split(' ')[0]}` : 'Who is booking?'}</h2><p>{me ? 'Choose a home and dates. Your name and agency go with the request.' : 'Tell us once, then choose dates as usual.'}</p></div>
        <div className="sum">{me ? <>{sites.map((s, i) => <Link className="onward" key={s.id} href={`/homes/${s.slug}/book`}><span>{homeOf(s.settings).name}{!one && pays[i] > 0 && `, ${pays[i]}% commission`}</span><i aria-hidden="true">→</i></Link>)}{!sites.length && <p>No homes are open for booking yet.</p>}<button className="g-link" onClick={() => { advising.set(); setMe(undefined); }}>Not you?</button></>
          : <form onSubmit={save}><label>Your name<input name="name" autoComplete="name" required maxLength={120} /></label><label>Agency<input name="agency" autoComplete="organization" required maxLength={120} /></label><button>Continue</button></form>}</div></div></section>
    </main>
    <Footer />
  </>;
}
