'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ASKED, GUIDES, MONTHLY, anchor, type Guide } from '@/lib/guides';
import { propertyOf, type Property, type PropertyId } from '@/lib/properties';
import { store } from '@/lib/store';
import type { SiteData } from '@/lib/types';
import { Contents } from './Contents';
import { Page, softly } from './Frame';
import { Next } from './HomePage';
import { bookFor, caboOf, linksFor } from './pages';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const c = (f: number) => Math.round((f - 32) / 1.8);

/** Links to the guides: all of them, or the few that follow on from one. */
export function Guides({ place, sites, only, title = 'Plan your trip' }: { place: Property; sites: SiteData[]; only?: string[]; title?: string }) {
  const at = caboOf(place, sites), list = only ? only.map(s => GUIDES.find(g => g.slug === s)!) : GUIDES;
  return <section className="band guides"><div className="in"><h2>{title}</h2><ul>{list.map(g => <li key={g.slug}><Link href={`${at}/${g.slug}`}><b>{g.name}</b><span>{g.say}</span><i aria-hidden="true">→</i></Link></li>)}</ul></div></section>;
}

const Months = () => <table className="months">
  <thead><tr><th scope="col">Month</th><th scope="col">Day</th><th scope="col">Night</th><th scope="col">Rain</th></tr></thead>
  <tbody>{MONTHLY.map(([hi, lo, rain], i) => <tr key={MONTHS[i]}><th scope="row">{MONTHS[i]}</th><td>{hi}°F <small>{c(hi)}°C</small></td><td>{lo}°F <small>{c(lo)}°C</small></td><td>{rain ? <>{rain} in <small>{Math.round(rain * 25.4)} mm</small></> : 'Almost none'}</td></tr>)}</tbody>
</table>;

/** One question about Cabo, answered. It reads without the homes, so it still opens if they did not load. */
export function GuidePage({ guide: g, sites, at = 'one' }: { guide: Guide; sites?: SiteData[]; at?: PropertyId }) {
  const [list, setList] = useState(sites ?? []), place = propertyOf(at)!, p = g.photo;
  useEffect(() => { if (!sites) store.getSites().then(setList, () => {}); }, [sites]);
  return <Page place={place} sites={list} links={linksFor(place, list)} book={list.length ? bookFor(place, list) : undefined}>
    <article className="guide">
      <header className="g-title"><p className="where"><Link href={caboOf(place, list)}>Around Cabo</Link></p><h1>{g.h1}</h1><p className="answer">{g.answer}</p></header>
      {p && <figure><div className="frame"><img className="ph" src={p.src} width={p.w} height={p.h} alt={p.alt} fetchPriority="high" style={softly(p.src)} /></div>
        {p.credit && <figcaption>Photo: <a href={p.credit.page}>{p.credit.by}</a>, <a href={p.credit.licenceUrl} rel="license">{p.credit.licence}</a>, {p.credit.changes}</figcaption>}</figure>}
      <div className="g-read"><Contents list={[...g.parts.map(s => s.h), ASKED]} /><div className="say">
        {g.parts.map(s => <section key={s.h} id={anchor(s.h)} tabIndex={-1}><h2>{s.h}</h2>{s.p?.map(t => <p key={t}>{t}</p>)}{s.months && <Months />}
          {s.list && <dl>{s.list.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}</dl>}</section>)}
        <section id={anchor(ASKED)} tabIndex={-1}><h2>{ASKED}</h2>{g.ask.map(([q, a]) => <div className="ask" key={q}><h3>{q}</h3><p>{a}</p></div>)}</section>
        <footer><p>Checked <time dateTime={g.checked}>{new Date(g.checked + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}</time>. Conditions, prices and rules change, so check again before you travel.</p>
          {g.sources.length > 0 && <><p>Where this comes from:</p><ul>{g.sources.map(([n, u]) => <li key={u}><a href={u}>{n}</a></li>)}</ul></>}</footer>
      </div></div>
    </article>
    <Guides place={place} sites={list} only={g.next} title="Read next" />
    {list.length > 0 && <Next to={bookFor(place, list)} name="Dates and booking" />}
  </Page>;
}
